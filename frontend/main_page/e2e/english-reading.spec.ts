import type { Locator, Page } from "@playwright/test";
import { readFileSync } from "node:fs";
import type { EnglishReadingCourseUnit } from "../config/english-reading-writing/course";
import { hasEnglishReadingLessonContent } from "../config/english-reading-writing/course";
import { getEnglishReadingActivities, getReadingQuestionNumbers } from "../lib/englishReadingQuestions";
import en from "../language/en.json";
import zh from "../language/zh.json";
import { test, expect } from "./fixtures";
import type { ReadingRecord } from "../services/readingProgress";

const units: EnglishReadingCourseUnit[] = JSON.parse(readFileSync("../../backend/api/config/english_reading_course.json", "utf8"));

const skipPages = new WeakSet<Page>();

const endpoint = "**/api/user/learning/english-reading-writing/course";
const path = "/learning/english-reading-writing";
const t = en.learning.home;
const studyEndpoint = "**/api/user/learning/study-time/session";

test("every lesson follows the same activity sequence and numbering as 1.1", () => {
  const lessons = units.flatMap(unit => unit.lessons);
  const template = lessons[0];
  if (!hasEnglishReadingLessonContent(template)) throw new Error("Missing lesson 1.1");
  for (const path of ["A", "B"] as const) {
    const expected = getEnglishReadingActivities(template, path);
    expect(expected).toHaveLength(path === "A" ? 31 : 46);
    const sequence = (items: typeof expected) => items.map(({ step, index, id, kind }) => [step, index, id, kind]);
    for (const lesson of lessons) {
      if (!hasEnglishReadingLessonContent(lesson)) throw new Error(lesson.number);
      const items = getEnglishReadingActivities(lesson, path);
      expect(sequence(items), lesson.number).toEqual(sequence(expected));
      expect(getReadingQuestionNumbers(items)).toEqual(getReadingQuestionNumbers(expected));
      expect(lesson.evidenceFollowUp?.instructions).toEqual(template.evidenceFollowUp?.instructions);
      expect(lesson.reflectionActivity?.goals).toHaveLength(lesson.number === "2.5" ? 5 : 6);
      expect(lesson.pathB?.authorPosition?.excerpt?.quote).toBeTruthy();
      expect(lesson.pathB?.compareRelationship?.sentenceStarter).toBeTruthy();
      expect(lesson.pathB?.initialEssayIntro?.paragraphs.length ?? 3).toBe(3);
    }
  }
});

async function expectActivityHeading(heading: Locator) {
  await expect(heading).toBeVisible();
  await expect(heading).toHaveCSS("font-size", "20px");
  await expect(heading).toHaveCSS("line-height", "25px");
  await expect(heading).toHaveCSS("font-weight", "700");
  await expect(heading).toHaveCSS("color", "rgb(4, 94, 150)");
}

async function startSection(page: Page, step: number, copy = t) {
  const start = page.getByRole("button", { name: copy.lessonCoverStart, exact: true });
  await expect(start).toBeVisible();
  await expect(page.locator("footer").getByRole("button", { name: copy.lessonSaveExit })).toBeVisible();
  await expect(page.locator("footer button")).toHaveCount(1);
  await expect(page.locator("section").filter({ has: start }).getByText(String(step), { exact: true })).toBeVisible();
  if (step === 0) {
    await expect(page.getByRole("heading", { name: copy.chooseLearningPathHeading })).toBeVisible();
    await expect(page.getByText(copy.lessonCoverMinutes.replace("{minutes}", "2"))).toBeVisible();
    await page.mouse.click(12, 12);
  } else {
    await start.press("Enter");
  }
}

async function completedLessons(page: Page, ...numbers: string[]) {
  const rows = numbers.reverse().map(lesson => ({
    lesson, active: null, preferred: "B", completed: ["B"], revision: 2,
  }));
  await page.route("**/english-reading-writing/progress", route =>
    route.request().method() === "GET" ? route.fulfill({ json: rows }) : route.fallback());
}

test.beforeEach(async ({ page }) => {
  const records = new Map<string, ReadingRecord>();
  await page.route("**/english-reading-writing/progress**", route => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204 });
    const lesson = new URL(request.url()).pathname.split("/").pop()!;
    if (lesson === "progress") return route.fulfill({ json: [...records.values()].reverse() });
    const previous = records.get(lesson);
    if (request.method() === "GET") return route.fulfill({ body: JSON.stringify(previous ?? null), contentType: "application/json" });
    const { action, path, revision, snapshot } = request.postDataJSON();
    if (revision !== (previous?.revision ?? 0) || (previous?.active && previous.active !== path)) {
      return route.fulfill({ status: 409, json: {} });
    }
    const record: ReadingRecord = previous ?? { lesson, revision: 0, preferred: path, active: null, completed: [], sessions: {}, grades: {} };
    record.learningSkip = skipPages.has(page);
    record.revision++;
    record.preferred = path;
    if (action === "start" && !record.completed.includes(path)) record.active = path;
    if (snapshot) record.sessions = { ...record.sessions, [path]: snapshot };
    if (action === "complete") {
      record.active = null;
      record.completed.push(path);
    }
    records.delete(lesson);
    records.set(lesson, record);
    return route.fulfill({ json: record });
  });
  await page.route(studyEndpoint, route => route.fulfill({ json: { data: { total_seconds: 1 } } }));
});
const lockedCourse = units.map(unit => unit.number === 1
  ? { ...unit, locked: false }
  : { ...unit, locked: true, lessons: unit.lessons.map(({ number, titleKey, durationA }) => ({ number, titleKey, durationA })) });

test("Learning Hub counts lessons once across paths without showing flash cards", async ({ page }) => {
  const rows = units[0].lessons.map(({ number }) => ({
    lesson: number, completed: [] as string[], active: "A", preferred: "A", revision: 1,
  }));
  await page.route("**/english-reading-writing/progress", route => route.fulfill({ json: rows }));
  const progress = page.getByRole("progressbar", { name: new RegExp(t.englishReadingWritingCourseTitle) });
  await page.goto("/en/learning");
  await expect(progress).toHaveAttribute("aria-valuenow", "0");
  await expect(page.getByText(t.flashCards.empty)).toHaveCount(0);
  rows[0].completed.push("A", "B");
  rows[1].completed.push("B");
  await page.reload();
  await expect(progress).toHaveAttribute("aria-valuenow", "20");
  await expect(page.getByRole("heading", { name: t.flashCards.title })).toHaveCount(0);
  await expect(page.getByRole("button", { name: t.flashCards.start })).toHaveCount(0);
});

test("Chinese Study Tools only shows the tutor after completing every reading lesson", async ({ page }) => {
  const home = zh.learning.home;
  await completedLessons(page, ...units.flatMap(unit => unit.lessons.map(lesson => lesson.number)));
  await page.goto("/zh/learning");
  await expect(page.getByRole("progressbar", { name: new RegExp(home.englishReadingWritingCourseTitle) })).toHaveAttribute("aria-valuenow", "100");
  const tools = page.getByRole("region", { name: home.studyToolsHeading });
  await expect(tools.getByRole("article")).toHaveCount(1);
  await expect(tools.getByRole("button", { name: home.studyTools.ai.open })).toBeEnabled();
  await expect(tools.getByText(home.flashCards.title)).toHaveCount(0);
  await page.setViewportSize({ width: 768, height: 1024 });
  expect(await tools.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
});

test("Save & Exit before starting remembers a preference without locking the lesson", async ({ page }) => {
  await page.route(endpoint, route => route.fulfill({ json: lockedCourse }));
  await page.goto("/en" + path);
  await page.getByRole("button", { name: t.startLearning, exact: true }).click();
  await startSection(page, 0);
  await expect(page.getByRole("radio", { name: t.learningPathAButton })).toBeChecked();
  await page.getByText(t.learningPathBButton, { exact: true }).click();
  await page.getByRole("button", { name: t.lessonSaveExit }).click();
  await expect(page.getByRole("button", { name: t.continueLearning })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: t.continueLearning }).click();
  await startSection(page, 0);
  await expect(page.getByRole("radio", { name: t.learningPathBButton })).toBeChecked();
  await page.getByRole("radio", { name: t.learningPathAButton }).check({ force: true });
  await expect(page.getByRole("radio", { name: t.learningPathAButton })).toBeChecked();
});

test("completing A reopens the path chooser and starting B locks only B", async ({ page }) => {
  await page.route(endpoint, route => route.fulfill({ json: lockedCourse }));
  const completed: ReadingRecord = {
    lesson: "1.1", preferred: "A", revision: 3, completed: ["A"], active: null, sessions: {}, grades: {},
  };
  await page.route("**/english-reading-writing/progress", route => route.fulfill({ json: [completed] }));
  await page.route("**/english-reading-writing/progress/1.1", route => {
    const req = route.request();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204 });
    if (req.method() === "PUT") {
      const body = req.postDataJSON();
      expect(body.path).toBe("B");
      expect(body.revision).toBe(completed.revision);
      completed.active = "B";
      completed.preferred = "B";
      completed.revision++;
      if (body.snapshot) completed.sessions.B = body.snapshot;
    }
    return route.fulfill({ json: completed });
  });
  await page.goto("/en" + path);
  await page.getByRole("button", { name: /What Makes a Theory Scientific/ }).first().click();
  await startSection(page, 0);
  await expect(page.getByRole("radio", { name: t.learningPathAButton })).toBeChecked();
  await page.getByText(t.learningPathBButton, { exact: true }).click();
  const next = page.getByRole("button", { name: t.lessonNextStep, exact: true });
  await next.click();
  await next.click();
  await startSection(page, 1);
  await page.getByRole("button", { name: t.lessonSaveExit }).click();
  await page.getByRole("button", { name: t.continueLearning, exact: true }).click();
  await expect(page.getByText(t.initialEssay.prompt, { exact: true })).toBeVisible();
  await expect(page.getByRole("radio", { name: t.learningPathAButton })).toHaveCount(0);
  expect(completed.completed).toEqual(["A"]);
});

test("a failed save keeps the locked lesson open and allows retry", async ({ page }) => {
  await page.route(endpoint, route => route.fulfill({ json: lockedCourse }));
  await page.goto("/en" + path);
  await page.getByRole("button", { name: t.startLearning, exact: true }).click();
  await startSection(page, 0);
  const next = page.getByRole("button", { name: t.lessonNextStep, exact: true });
  await next.click();
  await next.click();
  let offline = true;
  await page.route("**/english-reading-writing/progress/1.1", route => {
    if (offline && route.request().method() === "PUT") return route.fulfill({ status: 503, json: {} });
    return route.fallback();
  });
  await startSection(page, 1);
  const exit = page.getByRole("button", { name: t.lessonSaveExit });
  await exit.click();
  await expect(page.getByText(t.readingSaveFailed)).toBeVisible();
  await expect(page.getByRole("heading", { name: t.lessonThinkAboutIt })).toBeVisible();
  offline = false;
  await exit.click();
  await page.getByRole("button", { name: t.continueLearning }).click();
  await expect(page.getByRole("heading", { name: t.lessonThinkAboutIt })).toBeVisible();
});

async function mockResumedPathA(page: Page, activity: string, answers: Record<string, string> = {}) {
  const record: ReadingRecord = {
    lesson: "1.1", preferred: "A", active: "A", revision: 1, completed: [], grades: {},
    sessions: { A: {
      version: 1, activity, furthest: activity, screen: "third", cover: false, intro: 0,
      annotations: [], essayAnnotations: [], formatting: "", answers, revising: false,
    } },
  };
  await page.route(endpoint, route => route.fulfill({ json: lockedCourse }));
  await page.route("**/english-reading-writing/progress", route => route.fulfill({ json: [record] }));
  await page.route("**/english-reading-writing/progress/1.1", route => route.fulfill({ json: record }));
}

for (const [choice, last] of [[t.learningPathAButton, 31], [t.learningPathBButton, 44]] as const) {
  test(`server skip lets ${choice} finish without answers and unlocks the next lesson`, async ({ page }) => {
    skipPages.add(page);
    await page.route(endpoint, route => route.fulfill({ json: lockedCourse }));
    await page.goto("/en" + path);
    await page.getByRole("button", { name: t.startLearning, exact: true }).click();
    await startSection(page, 0);
    await page.getByText(choice, { exact: true }).click();
    const next = page.getByRole("button", { name: t.lessonNextStep, exact: true });
    await next.click();
    await next.click();
    await startSection(page, 1);
    await page.locator("footer button[aria-expanded]").click();
    await page.getByRole("button", { name: `Question ${last}`, exact: true }).click();
    await page.getByRole("button", { name: t.lessonFinish, exact: true }).click();
    await page.getByRole("button", { name: t.lessonReturnHome, exact: true }).click();
    await expect(page.getByRole("button", { name: /Making of a Scientist/ })).toBeEnabled();
  });
}

test("without server skip the final self assessment is required", async ({ page }) => {
  await mockResumedPathA(page, "selfAssessment");
  await page.goto("/en" + path);
  await page.getByRole("button", { name: t.continueLearning, exact: true }).click();
  await expect(page.getByRole("button", { name: t.lessonFinish, exact: true })).toBeDisabled();
});

test("reflection keeps the first answer and the student's explanation separate", async ({ page }) => {
  const first = "Predictions must be testable.";
  const draft = "I still think a prediction needs a fair test.";
  await mockResumedPathA(page, "reflection", { "A.firstIdea": first, "A.reflection": draft });
  await page.goto("/en" + path);
  await page.getByRole("button", { name: t.continueLearning, exact: true }).click();
  await expect(page.getByText(first, { exact: true })).toHaveCSS("min-height", "136px");
  const guidance = page.getByText(t.lessonReflectionActivity.keepGuidance, { exact: true });
  await expect(guidance).toBeHidden();
  await page.getByText(t.lessonReflectionActivity.keepAnswer, { exact: true }).click();
  await expect(guidance).toBeVisible();
  await expect(page.getByRole("textbox")).toHaveValue(draft);
  await page.getByRole("button", { name: t.lessonNextStep, exact: true }).click();
  const heading = page.getByRole("heading", { name: /Activity 8\.2:/ });
  await expectActivityHeading(heading);
});

test("matching lines stay centered when definitions wrap and the panel resizes", async ({ page, isMobile }) => {
  const lesson = units[0].lessons[0];
  if (!hasEnglishReadingLessonContent(lesson)) throw new Error("Missing lesson 1.1");
  await mockResumedPathA(page, "vocabularyMatch");
  if (!isMobile) await page.setViewportSize({ width: 1920, height: 1157 });
  await page.goto("/en" + path);
  await page.getByRole("button", { name: t.continueLearning, exact: true }).click();
  const questions = page.getByRole("region", { name: t.lessonQuestionPanel });
  const choice = (text: string) => questions.getByRole("button").filter({ has: page.getByText(text, { exact: true }) });
  const term = choice(lesson.vocabularyMatching.terms[0]);
  const definition = choice(lesson.vocabularyMatching.definitions[1]);
  await term.click();
  await definition.click();
  const line = questions.locator("svg line");
  const offset = async (item: Locator, endpoint: "y1" | "y2") => {
    const center = await item.locator("span[aria-hidden]").evaluate(el => {
      const box = el.getBoundingClientRect();
      return box.top + box.height / 2;
    });
    return Math.abs(center - await line.evaluate((el, key) =>
      el.closest("svg")!.getBoundingClientRect().top + Number(el.getAttribute(key)), endpoint));
  };
  for (const width of isMobile ? [390, 360] : [1920, 1152, 820]) {
    await page.setViewportSize({ width, height: 1157 });
    await expect.poll(() => offset(term, "y1")).toBeLessThan(1);
    await expect.poll(() => offset(definition, "y2")).toBeLessThan(1);
    expect(await questions.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
  }
});

test("Path A Step 7 restores the formatted interpretation without showing the Step 1 answer", async ({ page, isMobile }) => {
  if (!isMobile) await page.setViewportSize({ width: 820, height: 1180 });
  const copy = zh.learning.home;
  const first = "An idea should be testable.";
  const draft = "Evidence can change a theory.";
  await mockResumedPathA(page, "interpretationWriting", {
    "A.firstIdea": first, "A.interpretationWriting": draft,
    "A.interpretationWriting.formatting": JSON.stringify([{ tag: "B", children: [draft] }]),
  });
  await page.goto("/zh" + path);
  await page.getByRole("button", { name: copy.continueLearning, exact: true }).click();
  await expect(page.getByRole("group", { name: copy.initialEssay.toolbar.label })).toBeVisible();
  await expect(page.getByText(first, { exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: copy.lessonInterpretationWriting.heading, exact: true })).toBeVisible();
  await expect(page.getByText(copy.lessonInterpretationWriting.authorStates, { exact: true })).toBeVisible();
  await expect(page.getByText(/120–180 个单词/)).toBeVisible();
  const editor = page.getByRole("textbox");
  await expect(editor.locator("b")).toHaveText(draft);
  await expect(editor).toHaveText(draft);
  await expect(editor).toHaveAccessibleName(/.+/);
});

test("Path B shows the localized activity heading and exits from the question footer", async ({ page, isMobile }) => {
  if (!isMobile) await page.setViewportSize({ width: 820, height: 1180 });
  const copy = zh.learning.home;
  await page.route(endpoint, route => route.fulfill({ json: lockedCourse }));
  await page.goto("/zh" + path);
  await page.getByRole("button", { name: copy.startLearning, exact: true }).click();
  await startSection(page, 0, zh.learning.home);
  await page.getByText(copy.learningPathBButton, { exact: true }).click();
  await page.getByRole("button", { name: copy.lessonNextStep, exact: true }).click();
  await expect(page.getByRole("heading", { name: copy.lessonLearningTarget })).toBeFocused();
  const lesson = units[0].lessons[0];
  if (!("target" in lesson)) throw new Error("Missing learning target");
  await expect(page.getByText(lesson.target, { exact: true })).toBeVisible();
  await expect(page.locator("footer button[aria-expanded]")).toHaveCount(0);
  await page.getByRole("button", { name: copy.lessonNextStep, exact: true }).click();
  await startSection(page, 1, zh.learning.home);
  const review = page.getByRole("button", { name: copy.lessonMarkForReview });
  await expect(review).toHaveAttribute("aria-pressed", "false");
  await review.click();
  await expect(review).toHaveAttribute("aria-pressed", "true");
  await expectActivityHeading(page.getByRole("heading", { name: "活动 1.1：展开论证", exact: true }));
  const essay = page.getByRole("textbox", { name: copy.lessonEssayResponseLabel });
  await essay.fill("An unfinished argument.");
  await expect(page.locator("footer button[aria-expanded]")).toBeVisible();
  await page.getByRole("button", { name: copy.lessonSaveExit }).click();
  await expect(page.getByRole("button", { name: copy.continueLearning })).toBeVisible();
  await page.getByRole("button", { name: copy.continueLearning }).click();
  await expect(essay).toHaveText("An unfinished argument.");
  await expect(review).toHaveAttribute("aria-pressed", "true");
  await expect(page.getByRole("radio", { name: copy.learningPathAButton })).toHaveCount(0);
  await page.getByRole("button", { name: copy.lessonSaveExit }).click();
  await expect(page.getByRole("button", { name: copy.continueLearning })).toBeVisible();
});

test("essay instructions scroll the page while the editor keeps wheel scrolling inside", async ({ page, isMobile }) => {
  skipPages.add(page);
  if (!isMobile) await page.setViewportSize({ width: 1280, height: 650 });
  await page.route(endpoint, route => route.fulfill({ json: lockedCourse }));
  await page.goto("/en" + path);
  await page.getByRole("button", { name: t.startLearning, exact: true }).click();
  await startSection(page, 0);
  await page.getByText(t.learningPathBButton, { exact: true }).click();
  const next = page.getByRole("button", { name: t.lessonNextStep, exact: true });
  await next.click();
  await next.click();
  await startSection(page, 1);
  const editor = page.getByRole("textbox", { name: t.lessonEssayResponseLabel });
  await expectActivityHeading(page.getByRole("heading", { name: "Activity 1.1: Develop Your Argument", exact: true }));
  await expect(editor).toHaveCSS("font-size", "18px");
  const instructions = page.getByText(t.initialEssay.prompt, { exact: true });
  const panel = page.locator("section[tabindex]").filter({ has: editor });
  await expect(instructions).toBeVisible();
  await expect(panel.getByText(t.initialEssay.wordCountRequirement, { exact: true })).toHaveCount(0);
  await expect(panel).toHaveCSS("overscroll-behavior-y", "auto");
  await expect(editor).toHaveCSS("overscroll-behavior-y", "contain");
  if (!isMobile) {
    await instructions.hover();
    const top = await page.evaluate(() => window.scrollY);
    await page.mouse.wheel(0, 450);
    await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(top);
    await editor.hover();
    const position = await page.evaluate(() => window.scrollY);
    expect(position).toBeGreaterThan(0);
    await page.mouse.wheel(0, -350);
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))));
    expect(await page.evaluate(() => window.scrollY)).toBe(position);
  }

  {
    const original = await panel.locator("blockquote").innerText();
    const draft = "A theory should make predictions that can be tested. ".repeat(35).trim();
    await editor.fill(draft);
    await page.getByRole("button", { name: t.lessonCompareYourWriting, exact: true }).click();
    await startSection(page, 7);
    await page.getByRole("tab", { name: t.lessonYourEssayColumn }).click();
    const essay = page.getByRole("tabpanel", { name: t.lessonYourEssayColumn });
    await expect(essay.getByRole("heading", { name: "Original Writing Prompt" })).toBeVisible();
    await expect(essay.locator("blockquote")).toHaveText(original);
    await expect(essay.getByText(t.initialEssay.question, { exact: true })).toBeVisible();
    await expect(essay.getByText(draft, { exact: true })).toBeVisible();
    const text = await essay.innerText();
    expect(text.indexOf(original)).toBeLessThan(text.indexOf(draft));

    await next.click(); // Revisit the original essay
    const questions = page.getByRole("region", { name: t.lessonQuestionPanel });
    await expectActivityHeading(questions.getByRole("heading", { name: /^Activity 7\.1:/ }));
    const preview = questions.getByRole("region", { name: t.lessonOriginalEssay });
    await expect(preview).toHaveText(draft);
    await expect(preview).toHaveCSS("overflow-y", "auto");
    expect(await preview.evaluate(el => el.scrollHeight > el.clientHeight)).toBe(true);
    await expect(questions.getByText(t.lessonOriginalWritingPrompt)).toHaveCount(0);
    await expect(questions.locator("blockquote")).toHaveCount(0);
    await expect(questions.locator('[role="region"] + p')).toHaveText(t.lessonEssayRevisit.note.replace(/<\/?underline>/g, ""));
    await next.click(); // Identify the argument
    await next.click(); // Identify the evidence
    const evidence = t.lessonEssayExcerpt.evidence;
    await expect(page.getByText(evidence.instructions, { exact: true })).toBeVisible();
    const fallback = page.getByText(evidence.fallback, { exact: true });
    await expect(fallback).toBeHidden();
    const tip = page.locator("details").filter({ has: fallback });
    await tip.locator("summary").click();
    await expect(tip.getByText(evidence.tip, { exact: true })).toBeVisible();
    await expect(fallback).toBeVisible();
    await tip.locator("summary").click();
    await expect(fallback).toBeHidden();
    await next.click(); // Author's position
    await next.click(); // Explain the choice
    await next.click(); // Author's evidence
    await expect(page.getByText(t.lessonAuthorResponse.findEvidence.instructions)).toBeVisible();
    await expect(fallback).toHaveCount(0);
    await expect(questions.getByText(t.lessonAuthorResponse.findEvidence.tip)).toHaveCount(1);
    await next.click(); // Compare claims
    await next.click(); // Explain the relationship
    await expect(questions.getByText(/copied in Activity 7\.1 and the author's position in Activity 7\.2/)).toHaveCount(1);
    await next.click(); // Compare supporting evidence
    const comparison = t.lessonEssayExcerpt.compareSupportingEvidence;
    await expect(page.getByText(comparison.instructions, { exact: true })).toBeVisible();
    const comparisonTip = questions.locator("details").filter({ hasText: comparison.tip });
    await expect(comparisonTip.getByText(comparison.tip)).toBeHidden();
    await comparisonTip.locator("summary").click();
    await expect(comparisonTip.locator("summary + div")).toHaveText("Choose the example that you explained most clearly.");
    await expect(fallback).toHaveCount(0);

    await next.click(); // Author's example
    await next.click(); // Comparison table
    await expect(questions.getByText(`Question 3: ${t.lessonCompareExamples.title}`, { exact: true })).toBeVisible();
    await expect(questions.getByText(t.lessonCompareExamples.tip)).toHaveCount(1);
    const picker = page.locator("footer button[aria-expanded]");
    for (const [local, number] of [["1A", "38A"], ["1B", "38B"], ["2A", "39A"], ["2B", "39B"], ["3", "40"]]) {
      await next.click();
      await expect(questions).toContainText(`Question ${local}:`);
      await expect(picker).toHaveText(`Question ${number} of 44`);
    }
    await picker.click();
    const numbers = page.getByRole("group", { name: t.lessonJumpToQuestion });
    await numbers.getByRole("button", { name: "Question 38B", exact: true }).click();
    await expect(questions).toContainText("Question 1B: Explain Your Choice");
    await picker.click();
    await numbers.getByRole("button", { name: "Question 41", exact: true }).click();
    await expect(questions.getByText(/Look back at your answers in Activities 7\.3, 7\.4, and 7\.5/)).toHaveCount(1);
    await expect(questions).not.toContainText("Questions 33–42");

    // Lesson 1.3 uses the same evidence input and paired reasoning questions as 1.1.
    await page.getByRole("button", { name: t.lessonSaveExit }).click();
    await expect(page.getByRole("button", { name: /Reasoning from Samples/ })).toBeDisabled();
    await completedLessons(page, "1.1", "1.2");
    await page.reload();
    await page.getByRole("button", { name: /Reasoning from Samples/ }).click();
    await startSection(page, 0);
    await expect(page.getByRole("radio", { name: t.learningPathAButton })).toBeChecked();
    await page.getByText(t.learningPathBButton, { exact: true }).click();
    await next.click();
    await next.click();
    await startSection(page, 1);
    await page.getByRole("button", { name: t.lessonCompareYourWriting, exact: true }).click();
    await startSection(page, 7);
    await next.click(); // Revisit the original essay
    await next.click(); // Identify the argument
    await next.click(); // Identify the evidence
    await expect(fallback).toHaveCount(1);
    await next.click(); // Author's position
    await next.click(); // Explain the choice
    await expect(questions).toContainText(t.lessonAuthorResponse.explainChoice.instructions);
    await next.click(); // Author's evidence
    await expect(questions.getByText(t.lessonAuthorResponse.findEvidence.instructions)).toBeVisible();
    await expect(questions.getByText(t.lessonAuthorResponse.findEvidence.tip)).toHaveCount(1);
    await expect(page.getByText(t.lessonHighlightAuthorEvidence)).toHaveCount(0);
    await expect(fallback).toHaveCount(0);
    for (let i = 0; i < 5; i++) await next.click();
    for (const [local, number] of [["1A", "38A"], ["1B", "38B"], ["2A", "39A"], ["2B", "39B"], ["3", "40"]]) {
      await next.click();
      await expect(questions).toContainText(`Question ${local}:`);
      await expect(picker).toHaveText(`Question ${number} of 44`);
    }
    await next.click();
    await expect(questions.getByRole("heading", { name: t.lessonComparisonWriting.discoveryHeading })).toHaveCount(0);
    await expect(picker).toHaveText("Question 41 of 44");
    await expect(questions.getByRole("group", { name: t.initialEssay.toolbar.label })).toBeVisible();
    await expect(questions.getByRole("textbox")).toBeEmpty();
    const comparisonHint = questions.getByText(/Use your earlier answers to plan your comparison/);
    await expect(comparisonHint).toBeHidden();
    await questions.locator("summary").filter({ hasText: t.lessonWritingTip }).click();
    await expect(comparisonHint).toBeVisible();
  }
});

test("a confirmed path survives reload and subsequent lessons require prior completion", async ({ page }) => {
  const lesson = units[0].lessons[2];
  if (!("target" in lesson)) throw new Error("Missing learning target");
  await page.route(endpoint, route => route.fulfill({ json: lockedCourse }));
  await page.goto("/en" + path);
  await page.getByRole("button", { name: t.startLearning, exact: true }).click();
  await startSection(page, 0);
  await page.getByText(t.learningPathAButton, { exact: true }).click();
  const next = page.getByRole("button", { name: t.lessonNextStep, exact: true });
  const back = page.getByRole("button", { name: t.lessonBack, exact: true });
  await next.click();
  await expect(page.getByRole("heading", { name: t.lessonLearningTarget })).toBeVisible();
  await back.click();
  await expect(page.getByRole("heading", { name: t.chooseLearningPathIntro })).toBeVisible();
  await next.click();
  await next.click();
  await startSection(page, 1);
  await expect(page.getByRole("heading", { name: t.lessonBeforeReadingStepTitle })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: t.lessonThinkAboutIt })).toBeVisible();
  await back.click();
  await expect(page.getByRole("button", { name: t.continueLearning })).toBeVisible();
  await page.reload();
  await page.getByRole("button", { name: t.continueLearning }).click();
  await expect(page.getByRole("heading", { name: t.lessonThinkAboutIt })).toBeVisible();
  await expect(page.getByRole("heading", { name: t.chooseLearningPathIntro })).toHaveCount(0);
  await page.getByRole("button", { name: t.lessonSaveExit }).click();
  await expect(page.getByRole("button", { name: /Making of a Scientist/ })).toBeDisabled();
  await expect(page.getByRole("button", { name: /Reasoning from Samples/ })).toBeDisabled();
  await completedLessons(page, "1.1", "1.2");
  await page.reload();
  await page.getByRole("button", { name: /Reasoning from Samples/ }).click();
  await startSection(page, 0);
  await expect(page.getByRole("radio", { name: t.learningPathAButton })).toBeChecked();
  await next.click();
  await expect(page.getByRole("heading", { name: t.lessonLearningTarget })).toBeVisible();
  await expect(page.getByText(lesson.target, { exact: true })).toBeVisible();
  await next.click();
  await startSection(page, 1);
  await expect(page.getByRole("heading", { name: t.lessonBeforeReadingStepTitle })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: t.lessonThinkAboutIt })).toBeVisible();
});

for (const short of [false, true]) {
  test(`first reading ${short ? "allows a passage that fits" : "requires reaching the passage end once"}`, async ({ page, isMobile }) => {
    const course = structuredClone(lockedCourse);
    const lesson = course[0].lessons[0];
    if (!("beforeReading" in lesson)) throw new Error("Missing lesson content");
    if (short) Object.assign(lesson, { passage: ["A short passage."] });
    await page.route(endpoint, route => route.fulfill({ json: course }));
    await page.goto("/en" + path);
    await page.getByRole("button", { name: t.startLearning, exact: true }).click();
    await startSection(page, 0);
    await page.getByText(t.learningPathAButton, { exact: true }).click();
    const next = page.getByRole("button", { name: t.lessonNextStep, exact: true });
    await next.click();
    await expect(page.getByRole("heading", { name: "Today’s Learning Target", exact: true })).toBeVisible();
    await expect(page.getByText(lesson.target, { exact: true })).toBeVisible();
    await expect(page.locator("footer button[aria-expanded]")).toHaveCount(0);
    await next.click();
    await startSection(page, 1);
    const scenario = page.getByText(lesson.beforeReading.scenario, { exact: true });
    await expect(scenario).toHaveCSS("font-style", "italic");
    await expect(page.getByText(lesson.beforeReading.intro, { exact: true })).toHaveCSS("font-style", "normal");
    const { options, correctIndex } = lesson.beforeReading;
    await page.getByText(options[correctIndex]).click();
    await page.getByRole("button", { name: t.lessonCheckMyAnswer }).click();
    await next.click();
    await expect(page.getByRole("heading", { name: t.lessonThinkAboutIt })).toHaveCount(0);
    await expect(page.getByText(lesson.beforeReading.intro, { exact: true })).toHaveCount(0);
    await expect(page.getByText(t.lessonImagineScenario, { exact: true })).toHaveCount(0);
    await expect(scenario).toHaveCount(0);
    await expect(page.getByRole("heading", { name: `Question 2: ${t.lessonActivities.predict}`, exact: true, level: 2 })).toBeVisible();
    await expect(page.getByText(lesson.beforeReading.initialPrompt)).toBeVisible();
    await expect(page.getByText("Write 1–2 sentences explaining your thinking.", { exact: true })).toBeVisible();
    await expect(page.getByText(/Response Length:/)).toHaveCount(0);
    await expect(page.getByRole("textbox")).toHaveCSS("overscroll-behavior-y", "contain");
    await page.getByRole("textbox").fill("A scientific theory should be testable.");
    await next.click();
    await startSection(page, 2);
    await expect(page.getByRole("heading", { name: t.lessonWordBank })).toBeVisible();
    await expect(page.getByText(t.lessonThinkAboutIt, { exact: true })).toHaveCount(0);
    await expect(page.getByText(t.lessonWordBankHint, { exact: true })).toBeVisible();
    await next.click();
    await expect(page.getByText(t.lessonFirstReadingHeading)).toBeVisible();
    const note = page.getByRole("button", { name: t.passageTools.note, exact: true });
    const dismiss = page.getByRole("button", { name: t.passageDismissNoteHint });
    const hint = page.getByText(t.passageNoteHint, { exact: true });
    if (isMobile) await note.tap();
    else await note.click();
    await expect(hint).toBeVisible();
    if (isMobile) await dismiss.tap();
    else await dismiss.click();
    await expect(note).toBeFocused();
    await expect(note).toHaveAttribute("aria-pressed", "true");
    await expect(hint).toBeHidden();
    await note.press("Tab");
    await note.focus();
    await expect(hint).toBeVisible();
    await note.press("Escape");
    await expect(hint).toBeHidden();
    const panel = page.getByRole("complementary", { name: t.lessonReadingPassage }).locator('div[tabindex="0"]').first();
    await expect(panel).toHaveCSS("overscroll-behavior-y", "auto");
    if (!short) {
      await expect(page.getByText(t.lessonScrollToEnd)).toBeVisible();
      await panel.evaluate(el => { el.scrollTop = (el.scrollHeight - el.clientHeight) / 2; });
      await expect(next).toBeDisabled();
      await panel.evaluate(el => { el.scrollTop = el.scrollHeight; });
      await expect(next).toBeEnabled();
      await expect(page.getByText(t.lessonScrollToEnd)).toBeVisible();
      await panel.evaluate(el => { el.scrollTop = 0; });
      await expect(page.getByText(t.lessonScrollToEnd)).toBeVisible();
    } else {
      await expect(next).toBeEnabled();
      await expect(page.getByText(t.lessonScrollToEnd)).toBeHidden();
    }
    await expect(next).toBeEnabled();
    await next.click();
    await expect(page.getByText(t.lessonSecondReadingHeading)).toBeVisible();
  });
}

for (const skipIncomplete of [false, true]) {
test(skipIncomplete ? "skip allows unchecked evidence and short answers" :
  "evidence is checked on paste and short answers require passing feedback for the current draft", async ({ page }) => {
  if (skipIncomplete) skipPages.add(page);
  const course = structuredClone(lockedCourse);
  const lesson = course[0].lessons[0];
  if (!("beforeReading" in lesson)) throw new Error("Missing lesson content");
  const evidence = lesson.evidencePrompts[0];
  if (typeof evidence === "string" || !evidence.check) throw new Error("Missing evidence check");
  const { expectedAnswer, feedback } = evidence.check;
  // Keep the real navigation and writing tasks, shortening unrelated activities.
  Object.assign(lesson, {
    passage: ["A testable prediction.", "A prediction might fail.", expectedAnswer],
    vocabularyQuestions: lesson.vocabularyQuestions.slice(0, 2), vocabularyMatching: { terms: [], definitions: [], correctDefinitionIndices: [] },
    evidencePrompts: [evidence], evidenceMatching: undefined,
  });
  await page.route(endpoint, route => route.fulfill({ json: course }));
  const submissions: string[] = [];
  let releaseCheck!: () => void;
  const firstCheck = new Promise<void>(resolve => { releaseCheck = resolve; });
  await page.route("**/english-reading-writing/check-short-answer", async route => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204 });
    const body = route.request().postDataJSON();
    submissions.push(body.question);
    if (submissions.length === 1) await firstCheck;
    if (submissions.length === 1) return route.fulfill({ json: {
      passed: false, criteria: { idea: true, connection: false }, hint: "Explain the connection.",
    } });
    if (submissions.length === 4) return route.fulfill({ status: 503, json: {} });
    return route.fulfill({ json: { passed: true, criteria: { detail: true } } });
  });
  await page.goto("/en" + path);
  await page.getByRole("button", { name: t.startLearning, exact: true }).click();
  await startSection(page, 0);
  await page.getByText(t.learningPathAButton, { exact: true }).click();
  const next = page.getByRole("button", { name: t.lessonNextStep, exact: true });
  const check = page.getByRole("button", { name: t.lessonCheckMyAnswer, exact: true });
  const again = page.getByRole("button", { name: t.shortAnswer.again, exact: true });
  const input = page.getByRole("textbox");
  await next.click();
  await next.click();
  await startSection(page, 1);
  const before = lesson.beforeReading;
  const flag = page.getByRole("button", { name: t.lessonMarkForReview, exact: true });
  const picker = page.locator("footer button[aria-expanded]");
  const numbers = page.getByRole("group", { name: t.lessonJumpToQuestion });
  const expectCentered = async (control: Locator) => {
    await expect(control).toBeVisible();
    const offset = await control.evaluate(element => {
      const footer = element.closest("footer")!.getBoundingClientRect();
      const rect = element.getBoundingClientRect();
      return (rect.left + rect.right - footer.left - footer.right) / 2;
    });
    expect(Math.abs(offset)).toBeLessThan(1);
  };
  await expectCentered(picker);
  await expect(flag).toHaveCount(0);
  await page.getByText(before.options[before.correctIndex]).click();
  await check.click();
  await expect(flag).toHaveCount(0);
  await next.click();
  await expect(flag).toHaveCount(0);
  await input.fill("Predictions must be testable.");
  await next.click();
  await startSection(page, 2);
  await next.click();
  await next.click();
  if (!skipIncomplete) {
    await next.click();
    const reminder = page.getByRole("dialog", { name: t.lessonAnnotationsRequiredTitle });
    await expect(reminder).toBeVisible();
    expect(await reminder.evaluate(el => getComputedStyle(el, "::backdrop").boxShadow)).toBe("none");
    await reminder.getByRole("button", { name: t.lessonBackToArticle }).click();
    await expect(reminder).toBeHidden();
  }
  for (const [tool, text] of [[t.passageTools.highlight, lesson.passage[0]], [t.passageTools.underline, lesson.passage[1]]]) {
    await page.getByRole("button", { name: tool, exact: true }).click();
    const segment = page.getByText(text, { exact: true });
    await segment.evaluate(el => window.getSelection()?.selectAllChildren(el));
    await expect(segment).toHaveAttribute("class", /\S+/);
  }
  await next.click(); // Third reading
  await next.click(); // Vocabulary introduction
  await startSection(page, 3);
  await expectActivityHeading(page.getByRole("heading", { name: "Activity 3.1: Vocabulary in Context", exact: true }));
  for (const [index, item] of lesson.vocabularyQuestions.entries()) {
    await next.click();
    await expect(page.getByRole("heading", { name: "Activity 3.1: Vocabulary in Context", exact: true })).toBeVisible();
    const questionTitle = page.getByText(`Question ${index + 1}: ${item.term}.`, { exact: true });
    await expect(questionTitle).toBeVisible();
    await expect(questionTitle).toHaveCSS("font-size", "18px");
    await expect(questionTitle).toHaveCSS("color", "rgb(4, 94, 150)");
    const heading = page.getByRole("heading", { name: "Activity 3.1: Vocabulary in Context", exact: true });
    await expectActivityHeading(heading);
    const option = page.getByText(`A. ${item.options[0]}`, { exact: true });
    await expect(option).toHaveCSS("font-size", "16px");
    await expect(option).toHaveCSS("line-height", "24px");
    await expect(option).toHaveCSS("border-radius", "16px");
    await expect(check).toHaveCSS("font-size", "16px");
    await expect(page.locator("footer button[aria-expanded]")).toBeVisible();
    await expect(page.getByRole("button", { name: t.lessonSaveExit })).toBeVisible();
    if (index === 0) {
      const flagBox = (await flag.boundingBox())!;
      const titleBox = (await questionTitle.boundingBox())!;
      expect(Math.abs(flagBox.y + flagBox.height / 2 - titleBox.y - titleBox.height / 2)).toBeLessThan(2);
      await flag.click();
      await expect(flag).toHaveAttribute("aria-pressed", "true");
    } else if (index === 1) {
      await picker.click();
      await expectCentered(numbers);
      await numbers.getByRole("button", { name: "Question 4, marked for review", exact: true }).click();
      const headingFlag = page.getByRole("heading", { name: "Activity 3.1: Vocabulary in Context" }).locator("..")
        .getByRole("button", { name: t.lessonMarkForReview });
      await expect(headingFlag).toHaveAttribute("aria-pressed", "true");
      await headingFlag.click();
      await picker.click();
      await expect(numbers.getByRole("button", { name: "Question 4", exact: true })).toHaveAttribute("aria-current", "true");
      await numbers.getByRole("button", { name: "Question 5", exact: true }).click();
    }
    if (!item.sentence) throw new Error("Missing vocabulary sentence");
    const legend = page.locator("legend").filter({ hasText: item.question });
    const context = legend.getByText(item.sentence, { exact: true });
    await expect(context).toHaveCSS("font-weight", "400");
    await expect(context.locator("strong")).toHaveText(item.question.match(/“([^”]+)”/)![1]);
    await expect(context).toHaveCSS("font-size", "18px");
    await expect(context.locator("strong")).toHaveCSS("font-weight", "400");
    await expect(legend.getByText(item.question, { exact: true })).toHaveCSS("font-weight", "500");
    await page.getByRole("radio", { name: item.options[item.correctIndex] }).check();
    await check.click();
  }
  await next.click(); // Matching
  await expectActivityHeading(page.getByRole("heading", { name: "Activity 3.2: Match the Vocabulary", exact: true }));
  await expect(page.getByText("Match each word or phrase with its meaning.", { exact: true })).toHaveCSS("font-weight", "500");
  await expect(page.getByText("Use what you learned from the previous questions.", { exact: true })).toHaveCSS("font-weight", "400");
  const back = page.getByRole("button", { name: t.lessonBack, exact: true });
  const saveExit = page.getByRole("button", { name: t.lessonSaveExit });
  await saveExit.scrollIntoViewIfNeeded();
  expect((await saveExit.boundingBox())!.x).toBeLessThan((await back.boundingBox())!.x);
  await expect(page.locator("footer")).toBeInViewport();
  expect(await page.locator("footer").evaluate(footer => footer.scrollWidth)).toBeLessThanOrEqual(page.viewportSize()!.width);
  await back.click();
  await expect(page.getByText(`Question 2: ${lesson.vocabularyQuestions[1].term}.`, { exact: true })).toBeVisible();
  await next.click();
  await next.click(); // Central idea introduction
  await startSection(page, 4);
  await expect(page.getByRole("heading", { name: t.lessonCentralIdeaStepTitle, exact: true })).toHaveCount(0);
  await expectActivityHeading(page.getByRole("heading", { name: "Activity 4.1: Identify the Central Idea", exact: true }));
  await expect(page.getByRole("heading", { name: t.lessonFindTheBigIdea })).toBeVisible();
  await next.click();
  const matching = page.getByRole("heading", { name: "Activity 3.2: Match the Vocabulary", exact: true });
  await back.click();
  await expect(matching).toBeVisible();
  await expect(saveExit).toBeVisible();
  await back.click();
  await expect(page.getByText(`Question 2: ${lesson.vocabularyQuestions[1].term}.`, { exact: true })).toBeVisible();
  await next.click();
  await expect(matching).toBeVisible();
  await next.click();
  await startSection(page, 4);
  await back.click();
  await expect(matching).toBeVisible();
  await next.click();
  await startSection(page, 4);
  await next.click();
  const central = lesson.centralIdeaQuestion;
  await expectActivityHeading(page.getByRole("heading", { name: "Activity 4.1: Identify the Central Idea", exact: true }));
  await page.getByText(central.options[central.correctIndex]).click();
  await check.click();
  await next.click();
  await expect(page.getByText(/Response Length:|Write 2–3 sentences/)).toHaveCount(0);
  await input.fill("A theory must survive testing.");
  await next.click();
  await startSection(page, 5);
  await expectActivityHeading(page.getByRole("heading", { name: "Activity 5.1: Find the Supporting Evidence", exact: true }));
  await next.click();
  await expectActivityHeading(page.getByRole("heading", { name: "Activity 5.1: Find the Supporting Evidence", exact: true }));

  await expect(input).toHaveCSS("font-size", "18px");
  await expect(input).toHaveCSS("min-height", "150px");
  await expect(input).toHaveCSS("border-radius", "24px");
  const paste = (text: string) => input.evaluate((el, value) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/plain", value);
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
  }, text);
  await expect(next).toBeEnabled({ enabled: skipIncomplete });
  if (skipIncomplete) {
    await next.click();
    await expect(page.getByRole("heading", { name: "Activity 5.2: Connect Evidence to Ideas", exact: true })).toBeVisible();
    await page.getByRole("button", { name: t.lessonBack, exact: true }).click();
    await expect(input).toHaveValue("");
  }
  await expect(check).toHaveCount(0);
  await paste(`${lesson.passage[1]} ${expectedAnswer}`);
  await expect(page.getByText(t.lessonEvidenceTryAgain, { exact: true })).toBeVisible();
  await expect(page.getByText(t.lessonAnswerFeedbackIncorrect)).toHaveCount(0);
  await expect(page.getByText(feedback)).toHaveCount(0);
  await expect(next).toBeEnabled({ enabled: skipIncomplete });
  await input.evaluate((el: HTMLTextAreaElement, start) => {
    el.focus();
    el.setSelectionRange(start, el.value.length);
  }, lesson.passage[1].length);
  await input.press("Backspace");
  await expect(input).toHaveValue(lesson.passage[1]);
  await expect(page.getByText(t.lessonEvidenceTryAgain, { exact: true })).toBeVisible();
  await expect(next).toBeEnabled({ enabled: skipIncomplete });
  await input.fill(expectedAnswer);
  await expect(page.getByText(feedback)).toBeVisible();
  await expect(next).toBeEnabled();
  await input.press("Backspace");
  await expect(page.getByText(t.lessonEvidenceTryAgain, { exact: true })).toBeVisible();
  await expect(page.getByText(feedback)).toHaveCount(0);
  await expect(next).toBeEnabled({ enabled: skipIncomplete });
  await paste(` ${expectedAnswer}\n`);
  await expect(input).toHaveValue(expectedAnswer);
  await expect(page.getByText(t.lessonEvidenceTryAgain, { exact: true })).toHaveCount(0);
  await expect(page.getByText(feedback)).toBeVisible();
  await expect(next).toBeEnabled();
  await input.clear();
  await expect(page.getByText(feedback)).toHaveCount(0);
  await expect(next).toBeEnabled({ enabled: skipIncomplete });
  await paste(expectedAnswer);
  await next.click();
  await input.fill("Evidence supports a specific idea.");
  await next.click();
  const example = page.getByText(t.lessonExampleResponse, { exact: true });
  await expect(page.getByText("Write 2–3 sentences.", { exact: true })).toBeVisible();
  await expect(input).toHaveCSS("overscroll-behavior-y", "contain");
  if (skipIncomplete) {
    await expect(next).toBeEnabled();
    await next.click();
    await expect(input).toHaveCount(0);
    return;
  }
  await input.fill("A tank is heated. Its pressure rises.");
  await expect(next).toBeDisabled();
  await check.click();
  await expect(page.getByRole("button", { name: t.shortAnswer.checking })).toBeDisabled();
  await expect(page.getByText(t.shortAnswer.checking, { exact: true })).toHaveCount(1);
  releaseCheck();
  await expect(page.getByText("Explain the connection.")).toBeVisible();
  await expect(example).toBeHidden();
  await expect(next).toBeDisabled();
  await input.fill("The gas pressure should rise. This is a prediction we can test.");
  await again.click();
  await expect(example).toBeVisible();
  await expect(next).toBeEnabled();
  await input.fill("The pressure should increase. Scientists can test this prediction.");
  await expect(next).toBeDisabled();
  await expect(example).toBeHidden();
  await again.click();
  await next.click();
  await startSection(page, 6);
  const scenario = page.getByText(t.lessonUnexpectedResultPrediction, { exact: true });
  for (const [index, task] of lesson.connectPrompts.entries()) {
    if (typeof task === "string" || !("question" in task)) throw new Error("Missing Step 6 question");
    await expect(page.getByRole("heading", { name: new RegExp(`^Activity 6\\.${index + 1}:`) })).toBeVisible();
    if (index === 0) {
      await expect(page.getByRole("heading", { name: "Activity 6.1: Investigate an Unexpected Result", exact: true })).toBeVisible();
      await expect(scenario).toBeVisible();
      await expect(page.getByText(t.lessonUnexpectedResultObservation, { exact: true })).toBeVisible();
      await expect(page.getByText(t.lessonUnexpectedResultExplanation, { exact: true })).toBeVisible();
    } else {
      await expect(scenario).toHaveCount(0);
    }
    if (index === 1) {
      await expect(page.getByText("Two scientists at different laboratories heat a fixed amount of gas in a sealed metal tank.", { exact: true })).toBeVisible();
      await expect(page.getByText("The kinetic theory predicts that the pressure will rise, but in both laboratories the pressure gauge does not move.", { exact: true })).toBeVisible();
    }
    const group = page.getByRole("group", { name: `Question: ${task.question}`, exact: true });
    await expect(group).toBeVisible();
    const choices = group.getByRole(Array.isArray(task.correctAnswer) ? "checkbox" : "radio");
    await expect(choices).toHaveCount(task.options.length);
    for (const option of [task.correctAnswer].flat()) await choices.nth(option).check();
    await check.click();
    await next.click();
  }
  await expect(page.getByRole("heading", { name: "Activity 6.6: Explain Your Reasoning" })).toBeVisible();
  await expect(example).toBeHidden();
  const reasoning = "A correction must be testable. New evidence could prove it wrong.";
  await expect(page.getByText("Write 2–4 sentences", { exact: true })).toBeVisible();
  await input.fill(reasoning);
  await check.click();
  await expect(page.getByText(t.shortAnswer.unavailable)).toBeVisible();
  await expect(input).toHaveValue(reasoning);
  await expect(next).toBeDisabled();
  await again.click();
  await expect(example).toBeVisible();
  await expect(next).toBeEnabled();
  expect(submissions).toEqual(["connect.0", "connect.0", "connect.0", "interpretation", "interpretation"]);

  await next.click();
  await startSection(page, 7);
  await next.click();
  await expect(saveExit).toBeVisible();
  const toolbar = page.getByRole("group", { name: t.initialEssay.toolbar.label });
  await expect(toolbar).toBeVisible();
  await expect(page.getByText("Predictions must be testable.", { exact: true })).toHaveCount(0);
  await expect(page.getByRole("heading", { name: "Writing Prompt", exact: true })).toBeVisible();
  await expect(page.getByText("The author states:", { exact: true })).toBeVisible();
  await expect(page.locator("p").filter({ hasText: "Response Length: 120–180 words" })).toBeVisible();
  const tip = page.locator("details").filter({ hasText: "Plan before you write." });
  const toggle = tip.locator("summary");
  await expect(toggle).toHaveCount(1);
  await expect(tip.locator("ol")).toBeHidden();
  await toggle.click();
  await expect(tip.getByRole("heading", { name: t.lessonInterpretationWriting.criteria })).toBeVisible();
  await expect(tip.locator("ol > li")).toHaveCount(4);
  await expect(tip.getByRole("heading", { name: t.lessonInterpretationWriting.writingSupport })).toBeVisible();
  await expect(tip.locator("ul > li")).toHaveCount(4);
  await toggle.click();
  await expect(tip.locator("ul")).toBeHidden();
  await expect(input).toBeEmpty();
  await input.fill("A prediction can fail.");
  await input.selectText();
  await toolbar.getByRole("button", { name: t.initialEssay.toolbar.bold }).click();
  await expect(input.locator("b")).toHaveText("A prediction can fail.");
  await input.fill("test ".repeat(181));
  await expect(input).toHaveText("A prediction can fail.");
  await back.click();
  await expect(input).toHaveValue(reasoning);
  await next.click();
  await startSection(page, 7);
  await next.click();
  await expect(input.locator("b")).toHaveText("A prediction can fail.");
  await expect(saveExit).toBeVisible();
  await saveExit.click();
  await expect(page.getByRole("button", { name: t.continueLearning })).toBeVisible();
});

}

test("course navigation preserves the header and sidebar even while lessons load", async ({ page, isMobile }) => {
  await page.goto("/en/learning");
  const course = page.getByRole("link", { name: new RegExp(t.englishReadingWritingCourseTitle) });
  await expect(course).toBeVisible();
  const header = page.locator("header").first();
  const sidebar = page.locator("aside").first();
  const originalHeader = await header.elementHandle();
  const originalSidebar = await sidebar.elementHandle();
  const checkNavigation = async () => {
    await expect(header).toBeVisible();
    if (!isMobile) await expect(sidebar).toBeVisible();
    expect(await header.evaluate((node, original) => node === original, originalHeader)).toBe(true);
    expect(await sidebar.evaluate((node, original) => node === original, originalSidebar)).toBe(true);
  };
  const response = Promise.withResolvers<void>();
  await page.route(endpoint, async route => {
    await response.promise;
    await route.fulfill({ json: lockedCourse });
  });
  await course.click();
  try {
    await expect(page.getByRole("main").getByRole("status")).toBeVisible();
    await checkNavigation();
  } finally {
    response.resolve();
  }
  await expect(page.getByRole("heading", { name: t.readingProgress })).toBeVisible();
  await checkNavigation();
  await page.getByRole("button", { name: t.startLearning, exact: true }).click();
  await startSection(page, 0);
  await expect(header).toBeHidden();
  await expect(sidebar).toBeHidden();
  await page.getByRole("button", { name: t.lessonSaveExit, exact: true }).click();
  await checkNavigation();
  await page.getByRole("link", { name: t.readingHub }).click();
  await expect(course).toBeVisible();
  await checkNavigation();
});

test("English course opens only the first free lesson and current lesson practice", async ({ page }) => {
  await page.route(endpoint, route => route.fulfill({ json: lockedCourse }));
  await page.goto("/en/learning?category=language");
  await page.getByRole("link", { name: new RegExp(t.englishReadingWritingCourseTitle) }).click();
  await expect(page).toHaveURL("/en" + path);
  const first = page.getByRole("list", { name: t.unitOneHeading });
  await expect(first.getByRole("button", { disabled: false })).toHaveCount(1);
  await expect(first.getByRole("button", { disabled: true })).toHaveCount(2);
  await first.getByRole("button", { disabled: false }).press("Tab");
  await expect(page.getByRole("button", { name: t.unitTwoHeading })).toBeFocused();
  const practice = page.locator("section").filter({ has: page.getByRole("heading", { name: t.readingVocabulary }) });
  await expect(practice.getByText(t.unitOneHeading)).toHaveCount(0);
  await expect(practice.getByText("1 / 17", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Start Quiz" })).toHaveCount(0);
  await page.getByRole("button", { name: t.unitTwoHeading }).click();
  await expect(page.getByRole("list", { name: t.unitTwoHeading }).getByRole("button", { disabled: true })).toHaveCount(7);
  await expect(page.getByText(t.readingUnlockAll)).toHaveCount(0);
  await page.getByRole("button", { name: t.unlockBannerButton, exact: true }).click();
  const dialog = page.getByRole("dialog", { name: t.unlockDialog.title });
  await dialog.getByText(t.unlockDialog.premiumLabel).click();
  await expect(dialog.getByRole("button", { name: t.unlockDialog.upgradePlan })).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
  await page.getByRole("button", { name: /Kinetic theory/i }).click();
  await expect(page.getByText(/气体动理论/)).toBeVisible();
  await page.getByRole("button", { name: t.readingNext }).click();
  await expect(page.getByText(/气体动理论/)).toHaveCount(0);
  await page.getByRole("button", { name: t.readingPrevious }).click();
  await expect(page.getByRole("button", { name: /Kinetic theory/i })).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await page.getByRole("button", { name: t.startLearning, exact: true }).click();
  await startSection(page, 0);
  await expect(page.getByRole("heading", { name: t.readingProgress })).toHaveCount(0);
  await expect(page.getByText(t.englishLessonTitles["1_1"], { exact: false }).first()).toBeVisible();
  await page.getByRole("button", { name: t.lessonSaveExit, exact: true }).click();
  await expect(page.getByRole("button", { name: t.continueLearning })).toBeVisible();
  await expect(first.getByRole("button", { name: /Reasoning from Samples/ })).toBeDisabled();
  await completedLessons(page, "1.1", "1.2");
  await page.reload();
  await first.getByRole("button", { name: /Reasoning from Samples/ }).click();
  await startSection(page, 0);
  await page.getByRole("button", { name: t.lessonSaveExit, exact: true }).click();
  await expect(practice.getByText("1 / 8", { exact: true })).toBeVisible();
});

for (const [locale, messages] of [["en", en], ["zh", zh]] as const) {
  test(`${locale}: confirm the Pro course before unlocking without diamonds`, async ({ page }) => {
    const home = messages.learning.home;
    const copy = home.unlockDialog;
    await completedLessons(page, "1.1", "1.2", "1.3");
    let claims = 0;
    await page.route(endpoint, route => route.fulfill({
      json: claims ? units.map(unit => ({ ...unit, locked: false })) : lockedCourse,
    }));
    await page.route("**/api/user/learning/pro-course/english_reading_writing", route => {
      if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204 });
      if (route.request().method() === "POST") claims++;
      return route.fulfill({ json: { data: {
        available: !claims, selected: claims ? "english_reading_writing" : null,
      } } });
    });
    await page.goto("/" + locale + path);
    await page.getByRole("button", { name: new RegExp(home.readingUnlockAll) }).click();
    const modal = page.getByRole("dialog", { name: copy.title });
    await modal.getByText(copy.proTitle).click();
    await expect(modal).toContainText(home.englishReadingWritingCourseTitle);
    expect(claims).toBe(0);
    await modal.getByRole("button", { name: copy.proConfirm }).click();
    await expect(modal).toHaveCount(0);
    const summary = page.locator("section:has(h1)");
    await expect(summary.getByRole("heading", { name: home.unitTwoHeading })).toBeVisible();
    await expect(summary.locator("h2 + p")).toHaveText("2.1 " + home.englishLessonTitles["2_1"]);
    expect(claims).toBe(1);
  });
}

test("after Unit 1 the unlock banner opens the course options and a confirmed purchase loads Unit 2", async ({ page }) => {
  await completedLessons(page, "1.1", "1.2", "1.3");
  let unlocked = false;
  const purchases: string[] = [];
  await page.route(endpoint, route => route.fulfill({
    json: unlocked ? units.map(unit => ({ ...unit, locked: false })) : lockedCourse,
  }));
  await page.route("**/api/user/learning/english-reading-writing/unlock-with-diamonds?*", route => {
    const request = route.request();
    if (request.method() === "OPTIONS") return route.fulfill({ status: 204 });
    expect(new URL(request.url()).searchParams.get("request_id")).toBeTruthy();
    purchases.push(request.postDataJSON().tier);
    if (purchases.length === 1) return route.fulfill({ status: 400, json: { detail: "insufficient_diamonds" } });
    unlocked = true;
    return route.fulfill({ json: { success: true, data: { bundle_unlocked: true, access_badge: "timed", diamonds: 0 } } });
  });
  await page.goto("/en" + path);
  const banner = page.getByRole("button", { name: new RegExp(t.readingUnlockAll) });
  await expect(banner).toBeVisible();
  const completedUnit = page.getByRole("button", { name: new RegExp(t.unitOneHeading) });
  await completedUnit.click();
  await expect(completedUnit).toHaveAttribute("aria-expanded", "false");
  const indicator = completedUnit.getByRole("img", { name: "100%" });
  await indicator.evaluate(image => (image as HTMLImageElement).decode());
  const circle = indicator.locator("..");
  await expect(circle).toHaveCSS("width", "28px");
  await expect(circle).toHaveCSS("height", "28px");
  await expect(circle).toHaveCSS("border-top", "2px solid rgb(21, 128, 61)");
  expect(await circle.evaluate(node => parseFloat(getComputedStyle(node).borderTopLeftRadius))).toBeGreaterThanOrEqual(14);
  await banner.locator("img").evaluateAll(images => Promise.all(images.map(image => (image as HTMLImageElement).decode())));
  await expect(page.getByText("10 Lessons", { exact: true })).toBeVisible();
  await expect(page.getByText("9 Hours", { exact: true })).toBeVisible();
  const text = banner.getByText(t.readingUnlockAll).locator("../..");
  const block = await text.boundingBox();
  const area = await banner.boundingBox();
  if (!block || !area) throw new Error("Missing unlock banner");
  expect(Math.abs((block.y + block.height / 2) - (area.y + area.height / 2))).toBeLessThan(2);
  await banner.click();
  const modal = page.getByRole("dialog", { name: t.unlockDialog.title });
  await expect(modal.getByText("100", { exact: true })).toBeVisible();
  await expect(modal.getByText("200", { exact: true })).toBeVisible();
  await modal.locator("img").evaluateAll(images => Promise.all(images.map(image => (image as HTMLImageElement).decode())));
  await modal.getByText(t.unlockDialog.lifetimeTitle).click();
  expect(purchases).toEqual([]);
  await modal.getByRole("button", { name: t.unlockDialog.confirm }).click();
  await expect(modal.getByRole("alert")).toContainText(t.unlockDialog.insufficientDiamonds);
  await modal.getByText(t.unlockDialog.threeMonthTitle).click();
  await modal.getByRole("button", { name: t.unlockDialog.confirm }).click();
  const summary = page.locator("section:has(h1)");
  await expect(summary.getByRole("heading", { name: t.unitTwoHeading })).toBeVisible();
  await expect(summary.locator("h2 + p")).toBeVisible();
  await expect(summary.locator("h2 + p")).toHaveText("2.1 " + t.englishLessonTitles["2_1"]);
  await expect(banner).toHaveCount(0);
  await expect(modal).toHaveCount(0);
  expect(purchases).toEqual(["lifetime", "three_month"]);
});

test("short study durations use hours in both languages", async ({ page }) => {
  await page.route(endpoint, route => route.fulfill({ json: lockedCourse }));
  let seconds = 359;
  await page.route("**/api/user/learning/study-time?subject_key=english_reading_writing", route =>
    route.fulfill({ json: { data: { total_seconds: seconds } } }));
  await page.goto("/en" + path);
  await expect(page.getByText("0 Hours", { exact: true })).toBeVisible();
  seconds = 360;
  await page.reload();
  await expect(page.getByText("0.1 Hours", { exact: true })).toBeVisible();
  seconds = 1800;
  await page.goto("/zh" + path);
  await expect(page.getByText("0.5 小时", { exact: true })).toBeVisible();
});

test("only foreground English lesson time counts toward the course clock", async ({ page }) => {
  await page.clock.install();
  await page.route(endpoint, route => route.fulfill({ json: lockedCourse }));
  const durations: number[] = [];
  await page.route("**/api/user/learning/study-time?subject_key=english_reading_writing", route =>
    route.fulfill({ json: { data: { total_seconds: 9000 } } }));
  await page.route(studyEndpoint, route => {
    if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204 });
    const body = route.request().postDataJSON();
    expect(body.subject_key).toBe("english_reading_writing");
    durations.push(body.duration_seconds);
    return route.fulfill({ json: { data: { total_seconds: 9000 + durations.reduce((a, b) => a + b, 0) } } });
  });
  await page.goto("/en" + path);
  await expect(page.getByText("2.5 Hours", { exact: true })).toBeVisible();
  await page.clock.fastForward(120000);
  expect(durations).toEqual([]);
  await page.getByRole("button", { name: t.startLearning, exact: true }).click();
  await startSection(page, 0);
  await expect(page.getByRole("button", { name: t.lessonBack, exact: true })).toBeVisible();
  await page.clock.fastForward(10000);
  await page.getByRole("button", { name: t.lessonSaveExit, exact: true }).click();
  await expect.poll(() => durations.length).toBe(1);
  expect(durations[0]).toBeGreaterThanOrEqual(10);
  expect(durations[0]).toBeLessThan(20);
});

test("completed lessons count toward unit progress and the next lesson is selected", async ({ page }) => {
  await completedLessons(page, "1.1");
  await page.route(endpoint, route => route.fulfill({ json: units.map(unit => ({ ...unit, locked: false })) }));
  await page.goto("/en" + path);
  await expect(page.getByRole("progressbar", { name: t.unitOneHeading })).toHaveAttribute("aria-valuenow", "33");
  const summary = page.locator("section:has(h1)");
  await expect(summary.getByRole("heading", { name: t.unitOneHeading })).toBeVisible();
  await expect(summary.locator("h2 + p")).toBeVisible();
  await expect(summary.locator("h2 + p")).toHaveText("1.2 " + t.englishLessonTitles["1_2"]);
  await expect(page.getByRole("button", { name: /Making of a Scientist/ })).toBeEnabled();
  await expect(page.getByRole("button", { name: /Reasoning from Samples/ })).toBeDisabled();
  await expect(page.getByText("1 / 6", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: t.readingHub }).click();
  await expect(page.getByRole("progressbar", { name: new RegExp(t.englishReadingWritingCourseTitle) })).toHaveAttribute("aria-valuenow", "10");
});

for (const [locale, copy] of [["en", t], ["zh", zh.learning.home]] as const) {
  for (const track of ["A", "B"] as const) {
    test(`${locale}: 2.5 matches 1.1 typography and layout throughout Path ${track}`, async ({ page, isMobile }) => {
      if (!isMobile && locale === "zh") await page.setViewportSize({ width: 820, height: 1180 });
      skipPages.add(page);
      await page.route("https://accounts.google.com/gsi/client**", route =>
        route.fulfill({ contentType: "application/javascript", body: "" }));
      await page.route(endpoint, route => route.fulfill({ json: units.map(unit => ({ ...unit, locked: false })) }));
      const errors: string[] = [];
      page.on("pageerror", error => errors.push(error.message));
      page.on("console", message => {
        if (message.type() === "error") errors.push(message.text());
      });
      const capture = async (lesson: string) => {
        await page.goto("/" + locale + path);
        await page.getByRole("button", { name: lesson }).click();
        await startSection(page, 0, copy);
        await page.getByText(track === "A" ? copy.learningPathAButton : copy.learningPathBButton, { exact: true }).click();
        const next = page.getByRole("button", { name: copy.lessonNextStep, exact: true });
        await next.click();
        await next.click();
        await expect(page.getByRole("button", { name: copy.lessonCoverStart, exact: true })).toBeVisible();
        return page.evaluate(async ({ start, advance, finish }) => {
          await document.fonts.ready;
          const screens = [];
          for (let i = 0; i < 80; i++) {
            const root = document.querySelector<HTMLElement>("[data-fullscreen-lesson]")!;
            const buttons = Array.from(root.querySelectorAll("button"));
            const action = buttons.find(button => [start, advance, finish].includes(button.innerText));
            if (!action || action.disabled) throw new Error("Blocked at screen " + i);
            const heading = root.querySelector("h2")?.textContent;
            // Repeated rows vary with the vocabulary and assessment content.
            const styles = new Set<string>();
            for (const el of root.querySelectorAll<HTMLElement>("h1,h2,h3,h4,p,button,label,textarea,input,[contenteditable],td,th,li,blockquote,form,section,header,footer,span,div")) {
              if (!el.getClientRects().length) continue;
              if (el.matches("span,div") && !Array.from(el.childNodes).some(n => n.nodeType === 3 && n.textContent?.trim())) continue;
              const s = getComputedStyle(el);
              styles.add([el.tagName, s.fontFamily, s.fontSize, s.fontWeight, s.lineHeight, s.letterSpacing, s.color,
                s.display, s.textAlign, s.padding, s.marginTop, s.marginBottom, s.gap].join("|"));
            }
            const { scrollWidth, clientWidth } = document.documentElement;
            screens.push({ heading, styles: [...styles].sort(), scrollWidth, clientWidth });
            if (action.innerText === finish) return screens;
            action.click();
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
          }
          throw new Error("Did not reach the final assessment");
        }, { start: copy.lessonCoverStart, advance: copy.lessonNextStep, finish: copy.lessonFinish });
      };
      const baseline = await capture(copy.englishLessonTitles["1_1"]);
      await completedLessons(page, "1.1", "1.2", "1.3", "2.1", "2.2", "2.3", "2.4");
      const salt = await capture(copy.englishLessonTitles["2_5"]);
      expect(baseline).toHaveLength(track === "A" ? 46 : 62);
      expect(salt).toHaveLength(baseline.length);
      for (const [index, screen] of salt.entries()) {
        const reference = baseline[index];
        const context = `Screen ${index + 1}: ${screen.heading}`;
        expect(screen.styles, context).toEqual(reference.styles);
        expect(screen.scrollWidth, context).toBeLessThanOrEqual(screen.clientWidth);
        expect(reference.scrollWidth, context).toBeLessThanOrEqual(reference.clientWidth);
      }
      expect(errors).toEqual([]);
    });
  }
}

test("Salt in the Sea precedes the renumbered Unit 2 lessons", async ({ page }) => {
  await completedLessons(page, "1.1", "1.2", "1.3", "2.1", "2.2", "2.3", "2.4");
  await page.route(endpoint, route => route.fulfill({ json: units.map(unit => ({ ...unit, locked: false })) }));
  await page.goto("/en" + path);
  await expect(page.locator("section:has(h1) h2 + p")).toHaveText("2.5 Salt in the Sea");
  await expect(page.getByRole("button", { name: /Hard but Not Unbreakable/ })).toBeDisabled();
  await expect(page.getByRole("button", { name: /Canada’s Pacific Province/ })).toBeDisabled();
  await page.getByRole("button", { name: /Salt in the Sea/ }).click();
  await startSection(page, 0);
  await expect(page.getByRole("form", { name: "2.5 Salt in the Sea" })).toBeVisible();
});

test("paid Chinese overview keeps Unit 2 locked until Unit 1 is complete", async ({ page, isMobile }) => {
  if (!isMobile) await page.setViewportSize({ width: 820, height: 1180 });
  await page.route(endpoint, route => route.fulfill({ json: units.map(unit => ({ ...unit, locked: false })) }));
  await page.goto("/zh" + path);
  const home = zh.learning.home;
  await page.getByRole("button", { name: home.unitTwoHeading }).click();
  await expect(page.getByRole("list", { name: home.unitTwoHeading }).getByRole("button", { disabled: true })).toHaveCount(7);
  await expect(page.locator("section:has(h1) h2 + p")).toHaveText("1.1 " + home.englishLessonTitles["1_1"]);
  await completedLessons(page, "1.1", "1.2", "1.3");
  await page.reload();
  const second = units[1].lessons[0];
  if (!("wordBank" in second)) throw new Error("Missing Word Bank");
  const word = second.wordBank[0];
  await expect(page.getByText(word.displayTerm ?? word.term, { exact: true })).toBeVisible();
  await expect(page.getByText(`1 / ${second.wordBank.length}`, { exact: true })).toBeVisible();
  await expect(page.getByRole("list", { name: home.unitTwoHeading }).getByRole("button", { disabled: false })).toHaveCount(1);
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});
