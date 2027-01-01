import type { Locator } from "@playwright/test";
import en from "../language/en.json";
import zh from "../language/zh.json";
import { CHANGE_DELAY_MS, CHANGE_SAMPLE_MS } from "../components/features/test/memory/changeDetectionMetrics";
import { DELAY_MS, ITEM_MS } from "../components/features/test/memory/sternbergMemoryMetrics";
import { expect, test } from "./fixtures";

const { dimensions, test: messages } = en;
const categories = [
  [dimensions.memory, [messages.memory.sternbergTitle, messages.memory.cdTitle, messages.memory.nBackTitle]],
  [dimensions.spatial, [messages.gameHub.mentalRotation, messages.gameHub.paperFolding, messages.gameHub.construction, messages.gameHub.spatialOrientation]],
  [dimensions.strategy, [messages.strategy.hanoiTitle, messages.strategy.londonTitle, messages.strategy.routeTitle]],
  [dimensions.logic, [messages.logic.patternTitle, messages.logic.syllogismTitle, messages.logic.analogyTitle]],
  [dimensions.focus, [messages.focus.flankerTitle, messages.focus.stroopTitle, messages.focus.schulteTitle]],
  [dimensions.reaction, [messages.gameHub.reactionClick, messages.reaction.choiceTitle]],
] as const;

async function expectResetWithCenteredAnswers(reset: Locator, first: Locator, second: Locator, stimulus: Locator) {
  const [resetBounds, firstBounds, secondBounds, stimulusBounds, narrowViewport] = await Promise.all([
    reset.boundingBox(), first.boundingBox(), second.boundingBox(), stimulus.boundingBox(),
    reset.evaluate(() => matchMedia("(width < 23rem)").matches),
  ]);
  if (!resetBounds || !firstBounds || !secondBounds || !stimulusBounds) {
    throw new Error("Expected the reset, answers, and stimulus to be visible");
  }
  if (narrowViewport) {
    expect(resetBounds.x).toBeCloseTo(firstBounds.x, 0);
    expect(resetBounds.y).toBeGreaterThanOrEqual(firstBounds.y + firstBounds.height);
  } else {
    expect(resetBounds.x + resetBounds.width).toBeLessThan(firstBounds.x);
    expect(resetBounds.y + resetBounds.height / 2).toBeCloseTo(firstBounds.y + firstBounds.height / 2, 0);
  }
  expect((firstBounds.x + secondBounds.x + secondBounds.width) / 2)
    .toBeCloseTo(stimulusBounds.x + stimulusBounds.width / 2, 0);
}

test("all cognitive games launch directly from their category", async ({ page }) => {
  test.setTimeout(60_000);
  const missingMessages: string[] = [];
  page.on("console", (message) => {
    if (message.type() === "error" && message.text().includes("MISSING_MESSAGE")) {
      missingMessages.push(message.text());
    }
  });

  await page.goto("/en/test", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: messages.quest.practice, exact: true }).click();
  await expect(page.getByRole("heading", { name: messages.title, exact: true })).toBeVisible();

  for (const [category, games] of categories) {
    await page.getByRole("button", { name: new RegExp(`^${category}\\b`) }).click();
    await expect(page.getByRole("heading", { name: category, exact: true })).toBeFocused();
    await expect(page.getByRole("button", { name: /^Play Now:/ })).toHaveCount(games.length);

    for (const game of games) {
      await test.step(game, async () => {
        const launchButton = page.getByRole("button", {
          name: messages.gameHub.playGame.replace("{game}", game),
          exact: true,
        });
        const card = page.getByRole("listitem").filter({ has: launchButton });
        await expect(card.getByRole("switch")).toHaveCount(0);
        const difficulty = card.getByRole("group", { name: messages.gameHub.difficulty });
        const levelNames = [1, 2, 3].map((level) => messages.gameHub.level.replace("{level}", String(level)));
        const simpleReaction = game === messages.gameHub.reactionClick;
        const planning = game === messages.strategy.hanoiTitle || game === messages.strategy.londonTitle ||
          game === messages.strategy.routeTitle;
        if (simpleReaction) {
          await expect(difficulty).toHaveCount(0);
        } else {
          await expect(difficulty.getByRole("radio")).toHaveCount(levelNames.length);
          await expect(difficulty.getByRole("radio", { name: levelNames[0] })).toBeChecked();
          for (const name of levelNames.slice(1)) {
            await difficulty.getByText(name, { exact: true }).click();
            await expect(difficulty.getByRole("radio", { name })).toBeChecked();
          }
        }

        await expect(launchButton).toContainText(messages.gameHub.playNow);
        await launchButton.click();
        await expect(page.getByRole("dialog").getByRole("progressbar")).toHaveAttribute("data-practice", "true");
        if (planning || game === messages.gameHub.spatialOrientation || game === messages.gameHub.construction || game === messages.gameHub.mentalRotation ||
            game === messages.focus.schulteTitle) {
          const dialog = page.getByRole("dialog", { name: game });
          await expect(dialog.getByRole("heading", { name: en.gameDetails.howToPlay })).toBeVisible();
          await dialog.getByRole("button", { name: messages.reaction.readyButton }).click();
        }
        if (game === messages.logic.patternTitle || game === messages.logic.syllogismTitle) {
          const dialog = page.getByRole("dialog", { name: game });
          const next = dialog.getByRole("button", { name: messages.logic.next, exact: true });
          await expect(next).toBeEnabled();
          await next.click();
          if (game === messages.logic.syllogismTitle) {
            const nextExample = dialog.getByRole("button", { name: messages.logic.syllogism.next });
            await expect(next).toBeDisabled();
            await nextExample.click();
            await nextExample.click();
          }
          await next.click();
          await dialog.getByRole("button", { name: messages.reaction.readyButton }).click();
          await expect(next).toBeDisabled();
        } else if (game === messages.gameHub.spatialOrientation) {
          const dialog = page.getByRole("dialog", { name: game });
          await expect(dialog.getByRole("slider")).toHaveAttribute("aria-disabled", "false");
          await expect(dialog.getByRole("progressbar")).toHaveAttribute("value", "1");
          await expect(dialog.getByRole("img", { name: messages.orientation.map }).locator("span")).toHaveCount(7);
        } else if (game === messages.gameHub.construction) {
          const dialog = page.getByRole("dialog", { name: game });
          await expect(dialog.getByRole("progressbar")).toHaveAttribute("data-practice", "false");
          await expect(dialog.getByRole("button", { name: /^Option / })).toHaveCount(4);
          await expect(dialog.getByRole("button", { name: en.gameDetails.next, exact: true })).toBeDisabled();
        } else if (game === messages.gameHub.paperFolding) {
          const dialog = page.getByRole("dialog", { name: game });
          await dialog.getByRole("button", { name: en.gameDetails.next, exact: true }).click();
          await dialog.getByRole("button", { name: messages.reaction.readyButton }).click();
          await expect(dialog.getByRole("button", { name: /^Option / })).toHaveCount(5);
          await expect(dialog.getByRole("button", { name: en.gameDetails.next, exact: true })).toBeDisabled();
        } else if (game === messages.gameHub.mentalRotation) {
          const dialog = page.getByRole("dialog", { name: game });
          await expect(dialog.getByRole("heading", { name: messages.spatial.pair })).toBeVisible();
          await expect(dialog.locator('[data-practice="false"] [aria-pressed]')).toHaveCount(4);
        } else if (game === messages.logic.analogyTitle) {
          const dialog = page.getByRole("dialog", { name: game });
          await expect(dialog.getByRole("img", { name: "Correct answer: B" })).toBeVisible();
          await dialog.getByRole("button", { name: messages.reaction.readyButton }).click();
          await expect(dialog.getByRole("button", { name: messages.logic.next, exact: true })).toBeDisabled();
          await expect(dialog.getByRole("button", { name: /^Option / })).toHaveCount(5);
        } else if (game === messages.focus.schulteTitle) {
          const dialog = page.getByRole("dialog", { name: game });
          await expect(dialog.locator('[data-size="5"] button')).toHaveCount(25);
          await expect(dialog.getByRole("button", { name: "1", exact: true })).toBeVisible();
        } else if (game === messages.focus.flankerTitle || game === messages.focus.stroopTitle) {
          const dialog = page.getByRole("dialog", { name: game });
          await expect(dialog.getByRole("button", { name: messages.reaction.readyButton })).toBeDisabled();
          const option = game === messages.focus.flankerTitle ? messages.focus.flankerLeft : messages.focus.stroopOption.up;
          await expect(dialog.getByRole("button", { name: option, exact: true })).toBeVisible();
        } else if (planning) {
          const dialog = page.getByRole("dialog", { name: game });
          await expect(dialog.getByRole("progressbar")).toHaveAttribute("data-practice", "false");
          await expect(dialog.getByRole("button", { name: messages.startPractice })).toHaveCount(0);
        } else if (simpleReaction || game === messages.reaction.choiceTitle || game === messages.memory.nBackTitle || game === messages.memory.sternbergTitle || game === messages.memory.cdTitle) {
          const dialog = page.getByRole("dialog", { name: game });
          const practiceLabel = game === messages.memory.nBackTitle ? messages.memory.nBackPracticeNow : messages.startPractice;
          await expect(dialog.getByRole("button", { name: practiceLabel, exact: true })).toBeFocused();
          if (simpleReaction) {
            await dialog.getByRole("button", { name: practiceLabel, exact: true }).click();
            await expect(dialog.getByRole("button", { name: messages.reaction.waiting, exact: true })).toBeVisible();
          }
        } else {
          await expect(page.getByRole("heading", { level: 1, name: game, exact: true })).toBeFocused();
          await expect(page.locator(".test-typography")).toHaveText(/\S/);
          await expect(page.getByRole("button", { name: /^(Start Practice|Start Test|Start)$/ })).toHaveCount(0);
          await expect(page.getByText(/^(Formal|Formal Test)$/)).toHaveCount(0);
        }
        await page.getByRole("button", { name: messages.gameHub.backToGames }).click();
        await expect(launchButton).toBeFocused();
        if (!simpleReaction) await expect(difficulty.getByRole("radio", { name: levelNames[2] })).toBeChecked();
      });
    }

    await page.getByRole("button", { name: messages.gameHub.backToCategories }).click();
  }
  expect(missingMessages).toEqual([]);
});

for (const [locale, copy, phrase] of [["en", en, "two figures"], ["zh", zh, "两个图形"]] as const) {
  test(`Mental Rotation practices only before Level 1 (${locale})`, async ({ page }) => {
    const { gameHub: hub, spatial } = copy.test;
    await page.goto(`/${locale}/test`);
    await page.getByRole("button", { name: copy.test.quest.practice, exact: true }).click();
    await page.getByRole("button", { name: new RegExp(`^${copy.dimensions.spatial}`) }).click();
    const launch = page.getByRole("button", {
      name: hub.playGame.replace("{game}", hub.mentalRotation), exact: true,
    });
    const dialog = page.getByRole("dialog", { name: hub.mentalRotation });
    const next = dialog.getByRole("button", { name: copy.gameDetails.next, exact: true });
    const option = (letter: string) => dialog.getByRole("button", { name: spatial.option.replace("{letter}", letter) });
    await launch.click();
    await next.click();
    for (const answer of ["C", "C", "AC"]) {
      const advance = answer === "AC" ? dialog.getByRole("button", { name: copy.test.reaction.readyButton }) : next;
      await expect(advance).toBeDisabled();
      if (answer === "AC") {
        await expect(dialog.getByText(phrase, { exact: true })).toHaveCSS("text-decoration-line", "underline");
      }
      for (const letter of answer) await option(letter).click();
      await expect(dialog.getByRole("status")).toContainText(spatial.correct);
      await expect(advance).toBeEnabled();
      await advance.click();
    }
    await expect(dialog.getByRole("heading", { name: spatial.single })).toBeVisible();
    for (const level of [2, 3]) {
      await dialog.getByRole("button", { name: hub.backToGames }).click();
      await page.getByRole("listitem").filter({ has: launch })
        .getByText(hub.level.replace("{level}", String(level)), { exact: true }).click();
      await launch.click();
      await expect(dialog.getByRole("heading", { name: copy.gameDetails.howToPlay })).toBeVisible();
      await expect(dialog.getByText(phrase, { exact: true })).toBeVisible();
      await expect(dialog.locator("[aria-pressed]")).toHaveCount(0);
      await dialog.getByRole("button", { name: copy.test.reaction.readyButton }).click();
      await expect(dialog.locator('[data-practice="false"] [aria-pressed]')).toHaveCount(4);
    }
  });
}

test("Spatial Orientation keeps the Level 1 layout through practice and ten scored questions", async ({ page }) => {
  const game = messages.gameHub.spatialOrientation;
  await page.goto("/en/test");
  await page.getByRole("button", { name: messages.quest.practice, exact: true }).click();
  await page.getByRole("button", { name: new RegExp(`^${dimensions.spatial}\\b`) }).click();
  await page.getByRole("button", { name: messages.gameHub.playGame.replace("{game}", game), exact: true }).click();
  const dialog = page.getByRole("dialog", { name: game });
  const next = dialog.getByRole("button", { name: en.gameDetails.next, exact: true });
  await expect(dialog).toContainText("Step 1: Imagine standing at the flower, facing the book.");
  await next.click();
  const direction = dialog.getByRole("slider");
  const ready = dialog.getByRole("button", { name: messages.reaction.readyButton });
  const startPractice = dialog.getByRole("button", { name: messages.startPractice, exact: true });
  const checkTutorial = dialog.getByRole("button", { name: messages.orientation.checkMyAnswer, exact: true });
  await expect(dialog).toContainText("Step 2: Where is the Star from your point of view?");
  await expect(checkTutorial).toBeDisabled();
  await expect(startPractice).toBeDisabled();
  await expect(ready).toHaveCount(0);
  await expect(direction).toHaveAttribute("aria-valuetext", messages.orientation.unselected);
  await expect(direction.getByText(messages.orientation.star)).toHaveCount(0);
  await direction.press("ArrowRight");
  await expect(direction.getByText(messages.orientation.star)).toBeVisible();
  await checkTutorial.click();
  await expect(dialog.getByRole("status")).toContainText(messages.orientation.correct);
  await expect(dialog.getByRole("status")).toContainText(messages.orientation.error);
  await direction.press("ArrowLeft");
  await expect(dialog.getByRole("status")).toHaveCount(0);
  await checkTutorial.click();
  await expect(dialog.getByRole("status")).toContainText("0°");
  await expect(startPractice).toBeEnabled();
  await startPractice.click();
  await expect(checkTutorial).toHaveCount(0);
  const map = dialog.getByRole("img", { name: messages.orientation.map });
  const positions = () => map.locator("span").evaluateAll(items => items.map(item => item.getAttribute("style")));
  const layout = await positions();
  expect(layout).toHaveLength(5);
  for (let i = 1; i <= 3; i++) {
    await expect(dialog.getByRole("heading", { name: `Practice ${i}/3` })).toBeVisible();
    expect(await positions()).toEqual(layout);
    const check = dialog.getByRole("button", { name: messages.orientation.check });
    await expect(direction).toHaveAttribute("aria-disabled", "false");
    await expect(ready).toHaveCount(0);
    await expect(check).toBeDisabled();
    await direction.press("ArrowLeft");
    await check.click();
    await expect(dialog.getByRole("status")).toContainText(messages.orientation.error);
    await expect(dialog.getByRole("progressbar")).toHaveAttribute("value", "0");
    if (i < 3) await next.click();
  }
  await expect(ready).toBeEnabled();
  await ready.click();
  await expect(dialog.getByRole("progressbar")).toHaveAttribute("value", "1");
  await expect(direction).toHaveAttribute("aria-disabled", "false");
  await expect(next).toBeDisabled();
  await direction.press("ArrowLeft");
  await expect(direction).toHaveAttribute("aria-valuenow", "359");
  await expect(next).toBeEnabled();
  await next.click();
  await expect(dialog.getByRole("progressbar")).toHaveAttribute("value", "2");
  await expect(next).toBeDisabled();
  for (let i = 2; i <= 10; i++) {
    await expect(dialog.getByRole("progressbar")).toHaveAttribute("value", String(i));
    await expect(direction).toHaveAttribute("aria-disabled", "false");
    expect(await positions()).toEqual(layout);
    await direction.press("ArrowRight");
    await next.click();
  }
  await expect(dialog.getByText(messages.orientation.result, { exact: true })).toBeVisible();
});

for (const level of [2, 3]) {
  test(`Spatial Orientation Level ${level} waits for readiness then uses a fixed layout`, async ({ page, isMobile }) => {
    if (!isMobile) await page.setViewportSize({ width: 820, height: 1180 });
    await page.goto("/zh/test");
    await page.getByRole("button", { name: zh.test.quest.practice, exact: true }).click();
    await page.getByRole("button", { name: new RegExp(`^${zh.dimensions.spatial}`) }).click();
    const hub = zh.test.gameHub;
    const launch = page.getByRole("button", {
      name: hub.playGame.replace("{game}", hub.spatialOrientation), exact: true,
    });
    await page.getByRole("listitem").filter({ has: launch })
      .getByText(hub.level.replace("{level}", String(level)), { exact: true }).click();
    await launch.click();
    const dialog = page.getByRole("dialog", { name: hub.spatialOrientation });
    const map = dialog.getByRole("img", { name: zh.test.orientation.map });
    await expect(dialog.getByRole("heading", { name: zh.gameDetails.howToPlay })).toBeVisible();
    await expect(map).toHaveCount(0);
    await expect(dialog.getByRole("button", { name: zh.test.startPractice })).toHaveCount(0);
    await dialog.getByRole("button", { name: zh.test.reaction.readyButton }).click();
    const positions = () => map.locator("span").evaluateAll(items => items.map(item => item.getAttribute("style")));
    await expect(map.locator("span")).toHaveCount(level + 4);
    const layout = await positions();
    for (let i = 1; i <= 10; i++) {
      await expect(dialog.getByRole("progressbar")).toHaveAttribute("value", String(i));
      const direction = dialog.getByRole("slider");
      await expect(direction).toHaveAttribute("aria-disabled", "false");
      expect(await positions()).toEqual(layout);
      await direction.press("ArrowLeft");
      await dialog.getByRole("button", { name: zh.gameDetails.next, exact: true }).click();
    }
    await expect(dialog.getByText(zh.test.orientation.result, { exact: true })).toBeVisible();
  });
}

for (const [category, game] of [
  [dimensions.spatial, messages.gameHub.construction],
  [dimensions.focus, messages.focus.schulteTitle],
  [dimensions.strategy, messages.strategy.hanoiTitle],
  [dimensions.strategy, messages.strategy.londonTitle],
  [dimensions.strategy, messages.strategy.routeTitle],
]) {
  test(`${game} only offers practice at Level 1`, async ({ page }) => {
    await page.goto("/en/test");
    await page.getByRole("button", { name: messages.quest.practice, exact: true }).click();
    await page.getByRole("button", { name: new RegExp(`^${category}\\b`) }).click();
    const hub = messages.gameHub;
    const launch = page.getByRole("button", { name: hub.playGame.replace("{game}", game), exact: true });
    const card = page.getByRole("listitem").filter({ has: launch });
    const dialog = page.getByRole("dialog", { name: game });
    const progress = dialog.getByRole("progressbar");
    await launch.click();
    await expect(progress).toHaveAttribute("data-practice", "true");
    if (game === messages.focus.schulteTitle) {
      const ready = dialog.getByRole("button", { name: messages.reaction.readyButton });
      await expect(ready).toBeDisabled();
      await expect(dialog.locator('[data-size="2"] button')).toHaveCount(4);
      for (const name of ["1", "2", "3", "4"]) await dialog.getByRole("button", { name, exact: true }).click();
      await ready.click();
      await expect(dialog.locator('[data-size="3"] button')).toHaveCount(9);
      for (let round = 0; round < 3; round++) {
        await expect(progress).toHaveAttribute("value", String(round));
        for (let value = 1; value <= 9; value++) {
          await dialog.getByRole("button", { name: String(value), exact: true }).click();
        }
      }
      await expect(dialog.getByRole("heading", { level: 2, name: game, exact: true })).toBeVisible();
    } else if (game === hub.construction) {
      const next = dialog.getByRole("button", { name: en.gameDetails.next, exact: true });
      await next.click();
      for (const answer of [1, 2, 0]) {
        const advance = answer === 0 ? dialog.getByRole("button", { name: messages.reaction.readyButton }) : next;
        await expect(advance).toBeDisabled();
        await dialog.getByRole("button", { name: /^Option / }).nth(answer).click();
        await advance.click();
      }
      await expect(progress).toHaveAttribute("data-practice", "false");
    } else {
      const start = dialog.getByRole("button", { name: messages.startPractice });
      await expect(start).toBeFocused();
      await start.click();
      if (game === messages.strategy.routeTitle) await expect(dialog.locator("[data-endpoint]")).toHaveCount(4);
    }
    for (const level of [2, 3]) {
      await dialog.getByRole("button", { name: hub.backToGames }).click();
      await card.getByText(hub.level.replace("{level}", String(level)), { exact: true }).click();
      await launch.click();
      await expect(dialog.getByRole("heading", { name: en.gameDetails.howToPlay })).toBeVisible();
      await expect(dialog.getByRole("button", { name: messages.startPractice })).toHaveCount(0);
      await expect(progress).toHaveAttribute("value", "0");
      await expect(dialog.locator("[data-london-peg], [data-disk], [data-endpoint], [data-size], [aria-pressed]")).toHaveCount(0);
      await dialog.getByRole("button", { name: messages.reaction.readyButton }).click();
      await expect(progress).toHaveAttribute("data-practice", "false");
      if (game === messages.focus.schulteTitle) {
        await expect(dialog.locator("[data-size] button")).toHaveCount((level + 2) ** 2);
      } else if (game === hub.construction) {
        await expect(dialog.getByRole("button", { name: /^Option / })).toHaveCount(4);
      } else if (game === messages.strategy.routeTitle) {
        await expect(dialog.locator("[data-endpoint]")).toHaveCount(level + 5);
      } else if (game === messages.strategy.hanoiTitle) {
        await expect(dialog.getByRole("button", { name: "Peg A" })).toHaveAttribute("aria-description", `${level + 2} disks`);
      } else {
        await expect(dialog.locator("[data-london-peg] [data-ball]")).toHaveCount(level + 2);
      }
    }
  });
}

test("Schulte Grid requires one 2x2 practice and names the game after three scored grids", async ({ page, isMobile }) => {
  const copy = isMobile ? zh : en;
  const { quest, gameHub, focus, reaction } = copy.test;
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(isMobile ? "/zh/test" : "/en/test", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: quest.practice, exact: true }).click();
  await page.getByRole("button", { name: new RegExp(`^${copy.dimensions.focus}`) }).click();
  await page.getByRole("button", { name: gameHub.playGame.replace("{game}", focus.schulteTitle) }).click();
  const dialog = page.getByRole("dialog");
  const ready = dialog.getByRole("button", { name: reaction.readyButton });
  const solve = async (size: number) => {
    const grid = dialog.locator(`[data-size="${size}"][data-complete="false"]`);
    await expect(grid.getByRole("button")).toHaveCount(size ** 2);
    for (let i = 1; i <= size ** 2; i++) {
      await grid.getByRole("button", { name: String(i), exact: true }).click();
    }
  };
  await expect(ready).toBeDisabled();
  await solve(2);
  await ready.click();
  for (let i = 0; i < 3; i++) await solve(3);
  await expect(dialog.locator("[data-test-result] h2")).toHaveText(focus.schulteTitle);
});

test("London requires practice, counts illegal attempts and advances at the move limit", async ({ page }) => {
  const copy = messages.strategy.london;
  await page.goto("/en/test");
  await page.getByRole("button", { name: messages.quest.practice, exact: true }).click();
  await page.getByRole("button", { name: new RegExp(`^${dimensions.strategy}\\b`) }).click();
  await page.getByRole("button", {
    name: messages.gameHub.playGame.replace("{game}", messages.strategy.londonTitle),
  }).click();
  const dialog = page.getByRole("dialog", { name: messages.strategy.londonTitle });
  const ready = dialog.getByRole("button", { name: copy.ready });
  const peg = (name: string) => dialog.locator(`[data-london-peg="${name}"]`);
  const move = async (from: string, to: string) => {
    await peg(from).locator("[data-ball]").last().click();
    await peg(to).click();
  };

  await expect(ready).toBeDisabled();
  await dialog.getByRole("button", { name: messages.startPractice }).click();
  await peg("A").locator("[data-ball=R]").click();
  await expect(peg("A")).toHaveAttribute("aria-pressed", "true");
  await expect(peg("A").locator('[data-floating="true"]')).toHaveAttribute("data-ball", "B");
  await expect(dialog.getByText(`${copy.violations} 0`)).toBeVisible();
  await expect(peg("A")).toHaveAttribute("data-stack", "RYB");
  await peg("B").click();
  await expect(peg("B")).toHaveAttribute("data-stack", "B");
  await expect(ready).toBeDisabled();
  await move("A", "C");
  await expect(ready).toBeEnabled();
  await ready.click();
  await expect(dialog.getByRole("progressbar")).toHaveAttribute("value", "1");
  await expect(dialog.getByRole("group", { name: copy.goal })).toBeVisible();
  await move("A", "B");
  await expect(dialog.getByText(copy.full)).toBeVisible();
  await expect(peg("A")).toHaveAttribute("data-stack", "Y");
  await expect(peg("B")).toHaveAttribute("data-stack", "RB");
  await peg("A").click();
  for (let index = 0; index < 9; index++) {
    await move(index % 2 ? "C" : "A", index % 2 ? "A" : "C");
  }
  await expect(dialog.getByText(copy.incomplete)).toBeVisible();
  await expect(dialog.getByRole("progressbar")).toHaveAttribute("value", "2");
  await expect(peg("A")).toHaveAttribute("data-stack", "");
  await expect(peg("B")).toHaveAttribute("data-stack", "BR");
  await expect(peg("C")).toHaveAttribute("data-stack", "Y");
});

test("Hanoi gates the scored levels on practice and reports timing outcomes", async ({ page, isMobile, api }) => {
  test.setTimeout(90_000);
  const copy = messages.strategy.hanoi;
  await page.goto("/en/test");
  await page.getByRole("button", { name: messages.quest.practice, exact: true }).click();
  await page.getByRole("button", { name: new RegExp(`^${dimensions.strategy}\\b`) }).click();
  const launch = page.getByRole("button", {
    name: messages.gameHub.playGame.replace("{game}", messages.strategy.hanoiTitle),
  });
  await launch.click();
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1_000));

  const dialog = page.getByRole("dialog", { name: messages.strategy.hanoiTitle });
  const peg = (index: number) => dialog.getByRole("button", { name: `Peg ${"ABC"[index]}`, exact: true });
  const move = async (from: number, to: number) => {
    await peg(from).press("Enter");
    await peg(to).press("Enter");
  };
  const solve = async (disks: number, from = 0, to = 2, spare = 1): Promise<void> => {
    if (disks === 0) return;
    await solve(disks - 1, from, spare, to);
    await move(from, to);
    await solve(disks - 1, spare, to, from);
  };
  const continueToTest = dialog.getByRole("button", { name: copy.readyToGo });
  const next = dialog.getByRole("button", { name: copy.nextLevel });

  await expect(continueToTest).toBeDisabled();
  await dialog.getByRole("button", { name: messages.startPractice }).click();
  await expect(peg(0)).toHaveAttribute("aria-description", "2 disks");
  await page.evaluate(() => {
    const animate = Element.prototype.animate;
    document.documentElement.dataset.hanoiMotions = "0";
    Element.prototype.animate = function (...args: Parameters<typeof animate>) {
      if (this.hasAttribute("data-hanoi-disk-face")) {
        const counter = document.documentElement.dataset;
        counter.hanoiMotions = String(Number(counter.hanoiMotions) + 1);
      }
      return animate.apply(this, args);
    };
  });
  const pegLabel = (index: number) => peg(index).getByText(`Peg ${"ABC"[index]}`, { exact: true });
  const tapPeg = (index: number) => isMobile ? pegLabel(index).tap() : pegLabel(index).click();
  await tapPeg(0);
  await expect(peg(0)).toHaveAttribute("aria-pressed", "true");
  const motionCount = () => page.locator("html").getAttribute("data-hanoi-motions");
  await expect.poll(motionCount).toBe("1");
  if (!isMobile) {
    await pegLabel(1).hover();
    await expect(peg(1).locator('[data-preview="true"]')).toBeVisible();
  }
  await tapPeg(1);
  await expect(peg(1)).toHaveAttribute("aria-description", "1 disk");
  expect(Number(await motionCount())).toBeGreaterThan(1);
  const animatedMoves = await motionCount();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await tapPeg(0);
  await tapPeg(2);
  await tapPeg(1);
  await tapPeg(2);
  await expect(peg(2)).toHaveAttribute("aria-description", "Target peg, 2 disks");
  expect(await motionCount()).toBe(animatedMoves);
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(continueToTest).toBeEnabled();
  await expect(dialog.locator("h2:focus")).toHaveCount(1);
  await page.clock.fastForward(301_000);
  await continueToTest.click();
  await expect(peg(0)).toBeEnabled();
  await expect(dialog.getByRole("button", { name: "Ready?", exact: true })).toHaveCount(0);
  await expect(peg(0)).toHaveAttribute("aria-description", "3 disks");

  await move(0, 2);
  await move(0, 2);
  await expect(dialog.getByRole("status")).toHaveText(copy.illegal);
  await expect(peg(0)).toHaveAttribute("aria-description", "2 disks");
  await expect(dialog.getByText("Total moves: 1", { exact: true })).toBeVisible();
  await move(0, 1);
  await move(2, 1);
  await move(0, 2);
  await move(1, 0);
  await move(1, 2);
  await page.clock.runFor(15_000);
  await move(0, 2);
  await expect(dialog.getByRole("img", { name: "2 stars out of 3" })).toBeVisible();
  await expect(dialog.getByText("15 sec", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: messages.quest.result.details, exact: true }).click();
  await expect(dialog.getByText(copy.starRating, { exact: true })).toBeVisible();
  await expect(dialog.getByText(copy.ageGroups.youngAdults, { exact: true })).toBeVisible();
  for (const seconds of [23, 18, 14]) {
    await expect(dialog.getByText(`≤ ${seconds} sec`, { exact: true })).toBeVisible();
  }

  await next.click();
  await continueToTest.click();
  await expect(peg(0)).toBeEnabled();
  await page.evaluate(() => window.dispatchEvent(new Event("pagehide")));
  await expect(dialog.getByText(copy.invalid)).toBeVisible();
  await expect(dialog.getByRole("img")).toHaveCount(0);
  await dialog.getByRole("button", { name: copy.retry }).click();
  await expect(peg(0)).toHaveAttribute("aria-description", "4 disks");
  await page.clock.fastForward(360_000);
  await expect(peg(0)).toBeEnabled();
  await solve(4);
  await expect(dialog.getByText("360 sec", { exact: true })).toBeVisible();
  await expect(dialog.getByRole("img", { name: "0 stars out of 3" })).toBeVisible();

  await next.click();
  await continueToTest.click();
  await expect(peg(0)).toHaveAttribute("aria-description", "5 disks");
  await solve(5);
  await expect(dialog.locator("[data-test-result] h2")).toBeFocused();
  await dialog.getByRole("button", { name: messages.quest.result.details, exact: true }).click();
  await expect(dialog.getByText(/360 sec/)).toBeVisible();
  await expect(dialog.getByRole("img", { name: "3 stars out of 3" })).toBeVisible();
  await dialog.getByRole("button", { name: copy.done }).click();
  await expect(launch).toBeFocused();

  api.dateOfBirth = "";
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: messages.quest.practice, exact: true }).click();
  await page.getByRole("button", { name: new RegExp(`^${dimensions.strategy}\\b`) }).click();
  const card = page.getByRole("listitem").filter({ has: launch });
  const thirdLevel = messages.gameHub.level.replace("{level}", "3");
  await card.getByText(thirdLevel, { exact: true }).click();
  await expect(card.getByRole("radio", { name: thirdLevel })).toBeChecked();
  await launch.click();
  await expect(peg(0)).toHaveCount(0);
  await page.clock.fastForward(301_000);
  await continueToTest.click();
  await expect(continueToTest).toHaveCount(0);
  await expect(peg(0)).toHaveAttribute("aria-description", "5 disks");
  await expect(peg(0)).toBeEnabled();
  await expect(dialog.getByRole("progressbar")).toHaveAttribute("value", "3");
  await page.clock.fastForward(180_000);
  await solve(5);
  await expect(dialog.getByText(copy.ratingPending, { exact: true })).toBeVisible();
  const ageGroup = dialog.getByRole("combobox", { name: copy.chooseAgeGroup });
  await expect(ageGroup).toBeVisible();
  await expect(dialog.getByRole("img")).toHaveCount(0);
  await ageGroup.selectOption("youngAdults");
  await expect(dialog.getByRole("img", { name: "0 stars out of 3" })).toBeVisible();
  await expect(dialog.getByText(copy.belowThreshold)).toBeVisible();
  await ageGroup.selectOption("middleAged");
  await expect(dialog.getByRole("img", { name: "2 stars out of 3" })).toBeVisible();
});

test("1-back practice continues after a missed match and stops after a correct answer", async ({ page }) => {
  await page.goto("/en/test");
  await page.getByRole("button", { name: messages.quest.practice, exact: true }).click();
  await page.getByRole("button", { name: new RegExp(`^${dimensions.memory}\\b`) }).click();
  const launch = page.getByRole("button", {
    name: messages.gameHub.playGame.replace("{game}", messages.memory.nBackTitle),
  });
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1_000));
  await launch.click();

  const dialog = page.getByRole("dialog", { name: messages.memory.nBackTitle });
  const practiceNow = dialog.getByRole("button", { name: messages.memory.nBackPracticeNow, exact: true });
  const ready = dialog.getByRole("button", { name: messages.memory.cdReady, exact: true });
  const match = dialog.getByRole("button", { name: messages.memory.answerSame, exact: true });
  const stimulus = dialog.locator("[data-nback-stimulus]");

  await expect(practiceNow).toBeFocused();
  await expect(ready).toBeDisabled();
  await expect(stimulus).toHaveCount(0);
  await practiceNow.click();
  await expect(stimulus).toHaveAttribute("data-nback-stimulus", "4");
  await page.clock.runFor(1_400);
  await expect(stimulus).toHaveAttribute("data-nback-stimulus", "");
  await page.clock.runFor(1_150);
  await expect(stimulus).toHaveAttribute("data-nback-stimulus", /^[0-35-8]$/);
  const position = await stimulus.getAttribute("data-nback-stimulus");
  await expect(ready).toBeDisabled();
  await page.clock.runFor(1_400);
  await expect(stimulus).toHaveAttribute("data-nback-stimulus", "");
  await page.clock.runFor(1_150);
  await expect(stimulus).toHaveAttribute("data-nback-stimulus", position!);
  await page.clock.runFor(2_550);
  await expect(stimulus).toHaveAttribute("data-nback-stimulus", /^[0-8]$/);
  await expect(stimulus).not.toHaveAttribute("data-nback-stimulus", position!);
  const newPosition = await stimulus.getAttribute("data-nback-stimulus");
  await page.clock.runFor(100);
  await match.press("Space");
  await expect(dialog.getByRole("status")).toHaveText(messages.memory.practiceFeedbackWrong);
  await expect(match).toHaveCSS("border-top-color", "rgb(239, 68, 68)");
  await expect(ready).toBeDisabled();

  await page.clock.runFor(2_450);
  await expect(stimulus).toHaveAttribute("data-nback-stimulus", newPosition!);
  await expect(match).toHaveAttribute("aria-pressed", "false");
  await page.clock.runFor(100);
  await match.press("Space");
  await expect(dialog.getByRole("status")).toHaveText(messages.memory.practiceFeedbackCorrect);
  await expect(match).toHaveCSS("border-top-color", "rgb(124, 207, 0)");
  await expect(ready).toBeEnabled();
  await expect(ready).toBeEnabled();
  await expect(dialog.locator("h2:focus")).toHaveCount(1);
  await page.clock.runFor(5_000);
  await expect(stimulus).toHaveAttribute("data-nback-stimulus", newPosition!);
  await expect(dialog.getByRole("status")).toHaveText(messages.memory.practiceFeedbackCorrect);
  await ready.click();
  await expect(dialog.getByRole("progressbar")).toHaveAttribute("value", "1");
  await expect(match).toBeFocused();
});

test("N-Back scores 20 grid trials at the selected level", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/en/test");
  await page.getByRole("button", { name: messages.quest.practice, exact: true }).click();
  await page.getByRole("button", { name: new RegExp(`^${dimensions.memory}\\b`) }).click();
  const launch = page.getByRole("button", {
    name: messages.gameHub.playGame.replace("{game}", messages.memory.nBackTitle),
  });
  const card = page.getByRole("listitem").filter({ has: launch });
  await card.getByText(messages.gameHub.level.replace("{level}", "3"), { exact: true }).click();
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1_000));
  await launch.click();

  const dialog = page.getByRole("dialog", { name: messages.memory.nBackTitle });
  const progress = dialog.getByRole("progressbar");
  const practiceNow = dialog.getByRole("button", { name: messages.memory.nBackPracticeNow, exact: true });
  const ready = dialog.getByRole("button", { name: messages.memory.cdReady, exact: true });
  const match = dialog.getByRole("button", { name: messages.memory.answerSame, exact: true });
  const stimulus = dialog.locator("[data-nback-stimulus]");
  const instructions = dialog.getByText(messages.memory.nBackHintGrid.replace("{level}", "3"), { exact: true });

  const finishPractice = async () => {
    await expect(instructions).toBeFocused();
    await expect(ready).toBeDisabled();
    await expect(stimulus).toHaveAttribute("data-nback-stimulus", "4");
    await page.clock.runFor(2_550);
    await expect(stimulus).toHaveAttribute("data-nback-stimulus", /^[0-35-8]$/);
    const position = await stimulus.getAttribute("data-nback-stimulus");
    for (let index = 0; index < 3; index += 1) await page.clock.runFor(2_550);
    await expect(stimulus).toHaveAttribute("data-nback-stimulus", position!);
    await page.keyboard.press("Space");
    await expect(dialog.getByRole("status")).toHaveText(messages.memory.practiceFeedbackCorrect);
    await ready.click();
    await expect(match).toBeFocused();
  };

  await practiceNow.click();
  await finishPractice();
  await expect(instructions).toBeVisible();
  await expect(dialog.getByText(messages.memory.practiceStreamHint, { exact: true })).toBeVisible();
  await expect(match).toBeFocused();
  await expect(ready).toHaveCount(0);
  await expect(dialog.getByText(messages.memory.resetPractice, { exact: true })).toHaveCount(0);
  await expect(dialog.getByRole("status")).toHaveCount(0);
  const history: (string | null)[] = [];
  let targets = 0;
  for (let index = 0; index < 20; index += 1) {
    await expect(progress).toHaveAttribute("value", String(index + 1));
    await expect(progress).toHaveAttribute("max", "20");
    await expect(stimulus).toHaveAttribute("data-nback-stimulus", /^[0-8]$/);
    const current = await stimulus.getAttribute("data-nback-stimulus");
    const target = index >= 3 && history[index - 3] === current;
    history.push(current);
    if (index === 0) {
      await page.clock.runFor(35);
      await match.press("Space");
      await expect(match).toHaveAttribute("aria-pressed", "false");
      await page.clock.runFor(165);
    } else {
      await page.clock.runFor(200);
    }
    if (target) {
      targets += 1;
      await match.press("Space");
      await expect(match).toHaveAttribute("aria-pressed", "true");
      await expect(match).toHaveCSS("border-top-color", "rgb(160, 93, 41)");
    }
    await page.clock.runFor(1_200);
    await expect(stimulus).toHaveAttribute("data-nback-stimulus", "");
    await page.clock.runFor(1_150);
  }
  expect(targets).toBe(6);

  await expect(dialog.getByRole("heading", { name: messages.memory.nBackResultTitle, exact: true })).toBeFocused();
  await expect(dialog.getByRole("img", { name: "3 stars out of 3" })).toBeVisible();
  await expect(dialog.getByText("100%", { exact: true })).toBeVisible();
  await dialog.getByText(messages.quest.result.details, { exact: true }).click();
  await expect(dialog.getByText("20 of 20", { exact: true })).toBeVisible();

  await dialog.getByRole("button", { name: messages.memory.cdRetry, exact: true }).click();
  await finishPractice();
  history.length = 0;
  let falseAlarms = 0;
  for (let index = 0; falseAlarms < 4 && index < 10; index += 1) {
    await expect(progress).toHaveAttribute("value", String(index + 1));
    const current = await stimulus.getAttribute("data-nback-stimulus");
    const target = index >= 3 && history[index - 3] === current;
    history.push(current);
    await page.clock.runFor(200);
    if (!target) {
      await match.press("Space");
      falseAlarms += 1;
    }
    if (falseAlarms < 4) await page.clock.runFor(2_350);
  }
  await expect(dialog.getByText(messages.memory.nBackFalseAlarmLimit)).toBeVisible();
  await expect(dialog.getByRole("img", { name: "0 stars out of 3" })).toBeVisible();
  await dialog.getByRole("button", { name: messages.memory.cdDone, exact: true }).click();
  await expect(launch).toBeFocused();
});

test("Simple Reaction records the press, ignores release and preserves Tab focus", async ({ page, isMobile }) => {
  test.setTimeout(60_000);
  await page.goto("/en/test");
  await page.getByRole("button", { name: messages.quest.practice, exact: true }).click();
  await page.getByRole("button", { name: new RegExp(`^${dimensions.reaction}\\b`) }).click();
  await page.getByRole("button", {
    name: messages.gameHub.playGame.replace("{game}", messages.gameHub.reactionClick),
  }).click();
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1000));
  // Fix the cue delay at 2000 ms, leaving up to one frame before the clock starts.
  await page.evaluate(() => { Math.random = () => 0.2; });
  const dialog = page.getByRole("dialog");
  const panel = dialog.locator("button[data-state]");
  await dialog.getByRole("button", { name: messages.startPractice }).click();
  await expect(panel).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await page.keyboard.press("Tab");
  await expect(panel).toBeFocused();
  await expect(panel).toHaveCSS("outline-style", "solid");
  const waitForCue = async () => {
    await page.clock.runFor(2000);
    await expect(panel).toHaveAttribute("data-state", "cue");
    await page.clock.runFor(250);
  };
  await waitForCue();
  await dialog.locator("h1").click();
  await page.keyboard.down("Space");
  await expect(panel).toHaveAttribute("data-state", "recorded");
  const time = panel.getByText(/^\d+ ms$/);
  await expect(time).toBeVisible();
  const label = panel.getByText(messages.reaction.recorded, { exact: true });
  await expect(label).toBeVisible();
  const timeBox = (await time.boundingBox())!;
  expect(timeBox.y + timeBox.height).toBeLessThanOrEqual((await label.boundingBox())!.y);
  await expect(panel).toHaveCSS("outline-style", "none");
  await page.clock.runFor(1000);
  await expect(panel).toHaveAttribute("data-state", "waiting");
  await expect(time).toHaveCount(0);
  await page.keyboard.down("Space");
  await page.keyboard.up("Space");
  await expect(panel).toHaveAttribute("data-state", "waiting");
  await waitForCue();
  await page.keyboard.down("Enter");
  await expect(panel).toHaveAttribute("data-state", "recorded");
  await page.keyboard.up("Enter");
  await page.clock.runFor(1000);
  await dialog.getByRole("button", { name: messages.reaction.readyButton }).click();

  const session = isMobile ? await page.context().newCDPSession(page) : null;
  for (let i = 0; i < 10; i++) {
    await expect(panel).toHaveAttribute("data-state", "waiting");
    await waitForCue();
    if (i === 1) {
      await panel.press("Space");
      await expect(panel).toHaveText(isMobile ? messages.reaction.resumeTouch : messages.reaction.resumeMouse);
      await panel.press("Space");
      await page.clock.runFor(5_000);
      await expect(panel).toHaveAttribute("data-state", "changedInput");
      if (isMobile) await panel.tap();
      else await panel.click();
      await expect(panel).toHaveAttribute("data-state", "waiting");
      await waitForCue();
    }
    if (i === 1) await page.clock.runFor(100);
    const box = (await panel.boundingBox())!;
    const point = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    if (session) {
      await session.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [point] });
    } else {
      await page.mouse.move(point.x, point.y);
      await page.mouse.down();
    }
    await expect(panel).toHaveAttribute("data-state", "recorded");
    await expect(time).toBeVisible();
    const ms = parseInt(await time.innerText(), 10);
    expect(ms).toBeGreaterThanOrEqual(i === 1 ? 334 : 234);
    expect(ms).toBeLessThanOrEqual(i === 1 ? 350 : 250);
    await page.clock.runFor(1000);
    if (i < 9) await expect(panel).toHaveAttribute("data-state", "waiting");
    if (session) await session.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    else await page.mouse.up();
  }
  const result = dialog.locator("[data-test-result]");
  await expect(result.getByText("10 / 10", { exact: true })).toBeVisible();
  const median = await result.getByText(messages.reaction.medianRt, { exact: true }).locator("..").locator("dd").innerText();
  expect(parseInt(median, 10)).toBeGreaterThanOrEqual(234);
  expect(parseInt(median, 10)).toBeLessThanOrEqual(250);
});

test("Simple Reaction uses the green cue, scores valid trials, and returns without saving a score", async ({ page }) => {
  test.setTimeout(60_000);
  const scoreWrites: string[] = [];
  page.on("request", (request) => {
    if (new URL(request.url()).pathname === "/api/user/cognitive-scores" && request.method() !== "GET") {
      scoreWrites.push(request.method());
    }
  });

  await page.goto("/en/test", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: messages.quest.practice, exact: true }).click();
  await page.getByRole("button", { name: new RegExp(`^${dimensions.reaction}\\b`) }).click();
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1_000));
  const launchButton = page.getByRole("button", {
    name: messages.gameHub.playGame.replace("{game}", messages.gameHub.reactionClick),
    exact: true,
  });
  await launchButton.click();
  const dialog = page.getByRole("dialog", { name: messages.gameHub.reactionClick });
  await expect(dialog.getByRole("switch")).toHaveCount(0);
  const ready = dialog.getByRole("button", { name: messages.reaction.readyButton });
  const waiting = dialog.getByRole("button", { name: messages.reaction.waiting, exact: true });
  const cue = dialog.getByRole("button", { name: messages.reaction.clickNow, exact: true });
  const respond = async () => {
    await expect(waiting).toBeVisible();
    await page.clock.runFor(4_200);
    await expect(cue).toHaveCSS("background-color", "rgb(33, 135, 62)");
    await page.clock.runFor(250);
    await dialog.locator("h1").click();
    await page.keyboard.press("Space");
    await expect(dialog.getByText(messages.reaction.recorded, { exact: true })).toBeVisible();
    await page.clock.runFor(1_000);
  };

  await expect(ready).toBeDisabled();
  await dialog.getByRole("button", { name: messages.startPractice }).click();
  await respond();
  await expect(ready).toBeDisabled();
  await respond();
  await expect(ready).toBeEnabled();
  await expect(dialog.locator("h2:focus")).toHaveCount(1);
  await ready.press("Space");

  await expect(waiting).toBeVisible();
  await dialog.locator("h1").click();
  await page.keyboard.press("Space");
  await expect(dialog.getByText(messages.reaction.simpleTooSoon, { exact: true })).toBeVisible();
  await page.clock.runFor(1_000);

  for (let round = 1; round < 10; round += 1) {
    if (round === 2) {
      await waiting.click();
      const paused = dialog.getByRole("button", { name: messages.reaction.resumeKeyboard });
      await expect(paused).toBeVisible();
      await paused.click();
      await page.clock.runFor(5_000);
      await expect(paused).toBeVisible();
      await expect(paused).toBeFocused();
      await dialog.locator("h1").click();
      await page.keyboard.press("Space");
    }
    await respond();
  }

  await expect(dialog.getByRole("heading", { name: messages.reaction.resultTitle })).toBeFocused();
  await expect(dialog.getByText("9 / 10", { exact: true })).toBeVisible();
  await expect(dialog.getByRole("img", { name: /stars? out of 3/ })).toBeVisible();
  const fastest = dialog.getByText(messages.reaction.fastestRt, { exact: true });
  await expect(fastest).toBeHidden();
  await expect(dialog.getByText(messages.memory.ageGroupLabel)).toBeHidden();
  await dialog.getByRole("button", { name: messages.quest.result.details, exact: true }).click();
  await expect(fastest).toBeVisible();
  await expect(dialog.getByText(messages.memory.ageGroupLabel)).toBeVisible();
  await dialog.getByRole("button", { name: messages.quest.result.hideDetails }).click();
  await expect(fastest).toBeHidden();
  await expect(dialog.getByText(messages.memory.ageGroupLabel)).toBeHidden();
  await dialog.getByRole("button", { name: messages.reaction.done, exact: true }).click();
  await expect(launchButton).toBeFocused();
  expect(scoreWrites).toEqual([]);
});

test("Choice Reaction retries a false start and scores the selected level", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/en/test", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: messages.quest.practice, exact: true }).click();
  await page.getByRole("button", { name: new RegExp(`^${dimensions.reaction}\\b`) }).click();
  const launch = page.getByRole("button", { name: messages.gameHub.playGame.replace("{game}", messages.reaction.choiceTitle) });
  const card = page.getByRole("listitem").filter({ has: launch });
  await card.getByText(messages.gameHub.level.replace("{level}", "3"), { exact: true }).click();
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1_000));
  await launch.click();

  const { reaction } = messages;
  const dialog = page.getByRole("dialog", { name: reaction.choiceTitle });
  await expect(dialog.getByRole("listitem")).toHaveText(["Arrow keys or WASD", reaction.choiceDirections]);
  const board = dialog.locator("[data-choice-stage]");
  const stimulus = dialog.locator("[data-choice-target]");
  const ready = dialog.getByRole("button", { name: reaction.readyButton });
  const progress = dialog.getByRole("progressbar");
  const virtual = dialog.getByRole("switch", { name: reaction.choiceVirtualKeyboard });
  const keys = dialog.getByRole("group", { name: reaction.choiceVirtualKeyboard });

  const countdown = async () => {
    for (const second of [3, 2, 1]) {
      await expect(board).toHaveText(String(second));
      await page.clock.runFor(1_000);
    }
    await expect(board).toHaveAttribute("data-choice-stage", "target");
    await expect(stimulus).toBeVisible();
  };
  const answer = async (keyboard: boolean, { practice = true, correct = true } = {}) => {
    if (await board.getAttribute("data-choice-stage") === "waiting") {
      await expect(board).toBeEmpty();
      await page.clock.runFor(3_000);
    }
    await expect(stimulus).toBeVisible();
    await expect(stimulus.getByText(/^(Red|Blue)$/)).toHaveCount(0);
    await expect(stimulus.locator("[data-stimulus-shape]")).toHaveCSS("mask-image", /\/test\/reaction\/(circle|triangle)\.svg/);
    await page.clock.runFor(250);
    const targetDirection = await stimulus.getAttribute("data-choice-direction");
    const direction = correct ? targetDirection : targetDirection === "up" ? "left" : "up";
    if (keyboard) {
      const letters = { up: "w", left: "a", down: "s", right: "d" };
      await page.keyboard.press(letters[direction as keyof typeof letters]);
    } else {
      await keys.locator(`[data-direction="${direction}"]`).click();
    }
    await expect(board).toHaveAttribute("data-choice-stage", "feedback");
    if (practice) {
      await expect(board).toHaveText(reaction.choiceCorrect);
    } else {
      await expect(board).toBeEmpty();
    }
    await page.clock.runFor(700);
  };

  await expect(ready).toBeDisabled();
  await dialog.getByRole("button", { name: messages.startPractice }).click();
  await countdown();
  await expect(keys.getByRole("button")).toHaveCount(4);

  for (let index = 0; index < 4; index++) await answer(index % 2 === 0);
  await expect(ready).toBeEnabled();
  await expect(dialog.locator("h2:focus")).toHaveCount(1);
  await ready.press("Space");
  await countdown();
  await virtual.press("Space");
  await expect(keys).toHaveCount(0);
  await answer(true, { practice: false, correct: false });
  await expect(board).toHaveAttribute("data-choice-stage", "waiting");
  await expect(board).toBeEmpty();
  await page.keyboard.press("ArrowUp");
  await expect(board).toHaveText(reaction.choiceEarly);
  await expect(progress).toHaveAttribute("value", "1");
  await page.clock.runFor(700);

  for (let index = 1; index < 10; index++) await answer(true, { practice: false });
  await expect(dialog.getByRole("heading", { name: reaction.choiceResult })).toBeFocused();
  await expect(dialog.getByText("90%", { exact: true })).toBeVisible();
  await expect(dialog.getByText("9 / 10", { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: messages.quest.result.details, exact: true }).click();
  await expect(dialog.getByText("False Starts", { exact: true }).locator("..")).toContainText("1");
  await dialog.getByRole("button", { name: reaction.done }).click();
  await expect(launch).toBeFocused();
});

test("Sternberg accepts revised answers and waits for Next without a deadline", async ({ page, isMobile }) => {
  test.setTimeout(60_000);
  await page.goto("/en/test");
  await page.getByRole("button", { name: messages.quest.practice, exact: true }).click();
  await page.getByRole("button", { name: new RegExp(`^${dimensions.memory}\\b`) }).click();
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1_000));

  const launchButton = page.getByRole("button", {
    name: messages.gameHub.playGame.replace("{game}", messages.memory.sternbergTitle),
  });
  const card = page.getByRole("listitem").filter({ has: launchButton });
  const dialog = page.getByRole("dialog", { name: messages.memory.sternbergTitle });
  const startPractice = dialog.getByRole("button", { name: messages.startPractice });
  const frames = dialog.locator("[data-sternberg-frame]");
  const launchLevel = async (level: number) => {
    await card.getByText(messages.gameHub.level.replace("{level}", String(level)), { exact: true }).click();
    await launchButton.click();
  };

  for (const [level, count] of [[1, 3], [2, 5]]) {
    await launchLevel(level);
    await startPractice.click();
    await expect(frames).toHaveCount(count);
    await dialog.getByRole("button", { name: messages.gameHub.backToGames }).click();
  }

  await launchLevel(3);
  await expect(dialog).toBeVisible();
  await expect(startPractice).toBeFocused();
  const ready = dialog.getByRole("button", { name: messages.memory.sternbergReady });
  await expect(ready).toBeDisabled();

  const memoryIcon = dialog.locator('[data-sternberg-stimulus="memorize"]');
  const probeIcon = dialog.locator('[data-sternberg-stimulus="probe"]');
  const shapeSelector = "[data-stimulus-shape]";
  const readCenteredIcon = async (stimulus: typeof memoryIcon) => {
    const icon = stimulus.locator(shapeSelector);
    await expect(icon).toBeVisible();
    await expect(icon).toHaveCSS("background-color", "rgb(0, 0, 0)");
    const { maskImage, horizontalOffset, verticalOffset, aspectRatio } = await icon.evaluate((element) => {
      const frameElement = element.parentElement!;
      const shape = element.getBoundingClientRect();
      const frame = frameElement.getBoundingClientRect();
      return {
        maskImage: getComputedStyle(element).maskImage,
        horizontalOffset: shape.left + shape.width / 2 - (frame.left + frame.width / 2),
        verticalOffset: shape.top + shape.height / 2 - (frame.top + frame.height / 2),
        aspectRatio: shape.width / shape.height,
      };
    });
    expect(maskImage).toMatch(/\/test\/sternberg\/(?:hexagon|moon|pentagon|star|triangle_down|cross|diamond|flower|heart)\.svg/);
    expect(horizontalOffset).toBeCloseTo(0, 1);
    expect(verticalOffset).toBeCloseTo(0, 1);
    expect(aspectRatio).toBeCloseTo(1, 2);
    return maskImage;
  };
  const readRound = async (size: number) => {
    await expect(frames).toHaveText(Array<string>(size).fill(""));
    await page.clock.runFor(199);
    await expect(memoryIcon).toHaveCount(0);
    await page.clock.runFor(1);

    const set = new Set<string>();
    for (let item = 0; item < size; item += 1) {
      const icon = await readCenteredIcon(memoryIcon);
      set.add(icon);
      await page.clock.runFor(ITEM_MS);
      if (item + 1 < size) await expect(memoryIcon.locator(shapeSelector)).not.toHaveCSS("mask-image", icon);
    }
    expect(set.size).toBe(size);
    const delay = dialog.locator('[data-sternberg-stimulus="delay"]');
    await expect(delay).toBeEmpty();
    await page.clock.runFor(DELAY_MS - 1);
    await expect(delay).toBeEmpty();
    await page.clock.runFor(1);
    return set.has(await readCenteredIcon(probeIcon));
  };
  const answer = (present: boolean) =>
    dialog.getByRole("button", {
      name: present ? messages.memory.sternbergAnswerYes : messages.memory.sternbergAnswerNo,
      exact: true,
    });

  await startPractice.click();
  await expect(frames.first()).toHaveCSS("border-top-width", "2px");
  await expect(frames.first()).toHaveCSS("background-color", "rgba(0, 0, 0, 0)");
  expect(await readRound(7)).toBe(true);
  const reset = dialog.getByRole("button", { name: messages.memory.resetPractice, exact: true });
  await expectResetWithCenteredAnswers(reset, answer(true), answer(false), frames);
  await answer(true).click();
  await expect(ready).toBeEnabled();
  await expect(dialog.locator("h2:focus")).toHaveCount(1);
  await expect(answer(true)).toHaveCSS("border-top-color", "rgb(124, 207, 0)");
  await answer(false).click();
  await expect(answer(true)).toHaveAttribute("aria-pressed", "false");
  await expect(answer(true)).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(answer(false)).toHaveCSS("border-top-color", "rgb(210, 82, 68)");
  await expect(dialog.getByRole("status")).toHaveText(messages.memory.practiceFeedbackWrong);
  await answer(true).click();
  await expect(answer(false)).toHaveCSS("background-color", "rgb(255, 255, 255)");
  await expect(dialog.getByRole("status")).toHaveText(messages.memory.practiceFeedbackCorrect);
  await reset.click();
  await expect(ready).toBeDisabled();
  await expect(dialog.getByRole("status")).toHaveCount(0);
  expect(await readRound(7)).toBe(true);
  await expect(answer(true)).toHaveAttribute("aria-pressed", "false");
  await answer(true).click();
  await ready.click();

  let presentCount = 0;
  const next = dialog.getByRole("button", { name: en.gameDetails.next, exact: true });
  const progress = dialog.getByRole("progressbar");
  const answeredIcon = dialog.locator('[data-sternberg-stimulus="answered"]');
  for (let round = 0; round < 10; round += 1) {
    await expect(progress).toHaveAttribute("value", String(round + 1));
    const present = await readRound(7);
    presentCount += Number(present);
    await expect(reset).toHaveCount(0);
    await expect(next).toBeDisabled();
    if (round === 9) {
      await page.clock.runFor(10_000);
      await expect(probeIcon).toBeVisible();
      await expect(next).toBeDisabled();
    }
    await page.clock.runFor(250);
    await answer(!present).click();
    await expect(next).toBeEnabled();
    await expect(next).toBeFocused();
    await expect(answer(!present)).toHaveAttribute("aria-pressed", "true");
    await answer(present).click();
    await expect(answer(present)).toHaveAttribute("aria-pressed", "true");
    await expect(answer(!present)).toHaveAttribute("aria-pressed", "false");
    await expect(answeredIcon).toBeVisible();
    await page.clock.runFor(3_000);
    await expect(progress).toHaveAttribute("value", String(round + 1));
    await expect(answeredIcon).toBeVisible();
    await next.click();
    await expect(answeredIcon).toHaveCount(0);
  }

  expect(presentCount).toBe(5);
  await expect(dialog.getByRole("heading", { name: messages.memory.sternbergResultTitle, exact: true })).toBeVisible();
  await expect(dialog.getByRole("img", { name: "3 stars out of 3" })).toBeVisible();
  await dialog.getByText(messages.quest.result.details, { exact: true }).click();
  await expect(dialog.getByText("10 of 10").first()).toBeVisible();
  const done = dialog.getByRole("button", { name: messages.memory.sternbergDone, exact: true });
  await expect(done).toBeEnabled();
  if (isMobile) {
    await done.click();
  } else {
    await dialog.getByRole("button", { name: messages.memory.sternbergPlayLevel.replace("{level}", "1") }).click();
    await expect(dialog.getByRole("heading", { name: en.gameDetails.howToPlay })).toBeVisible();
    await expect(dialog.getByRole("button", { name: messages.startPractice })).toBeVisible();
    await expect(dialog.locator("[data-sternberg-stimulus]")).toHaveCount(0);
    await dialog.getByRole("button", { name: messages.gameHub.backToGames }).click();
  }
  await expect(launchButton).toBeFocused();
});

test("Change Detection restarts the color grid and countdown when reopened", async ({ page }) => {
  await page.goto("/en/test");
  await page.getByRole("button", { name: messages.quest.practice, exact: true }).click();
  await page.getByRole("button", { name: new RegExp(`^${dimensions.memory}\\b`) }).click();
  const launch = page.getByRole("button", {
    name: messages.gameHub.playGame.replace("{game}", messages.memory.cdTitle),
  });
  const dialog = page.getByRole("dialog", { name: messages.memory.cdTitle });
  const practice = dialog.getByRole("button", { name: messages.startPractice });
  const board = dialog.locator("[data-change-board]");
  const countdown = dialog.getByRole("timer");

  await launch.click();
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1_000));
  await practice.click();
  await expect(board).toHaveAttribute("data-change-board", "colors");
  await expect(countdown).toHaveText("00:02");
  await page.clock.runFor(1_000);
  await expect(countdown).toHaveText("00:01");
  await dialog.getByRole("button", { name: messages.gameHub.backToGames }).click();

  await launch.click();
  await practice.click();
  await expect(board).toHaveAttribute("data-change-board", "colors");
  await expect(countdown).toHaveText("00:02");

  await page.clock.runFor(2_000);
  await expect(dialog.locator('[data-change-stage="delay"]')).toBeVisible();
  await expect(countdown).toHaveCount(0);
  await page.clock.runFor(1_000);
  await dialog.getByRole("button", { name: messages.memory.cdAnswerChanged, exact: true }).click();
  await dialog.getByRole("button", { name: en.gameDetails.next, exact: true }).click();
  await expect(countdown).toHaveText("00:02");
  await page.clock.runFor(2_000);
  await expect(dialog.locator('[data-change-stage="delay"]')).toBeVisible();
  await page.clock.runFor(1_000);
  await expect(dialog.locator('[data-change-stage="probe"]')).toBeVisible();
  await expect(board).toHaveAttribute("data-change-board", "colors");
});

test("Change Detection submits the final selection only after Next", async ({ page }) => {
  await page.goto("/en/test");
  await page.getByRole("button", { name: messages.quest.practice, exact: true }).click();
  await page.getByRole("button", { name: new RegExp(`^${dimensions.memory}\\b`) }).click();

  const launch = page.getByRole("button", {
    name: messages.gameHub.playGame.replace("{game}", messages.memory.cdTitle),
  });
  const card = page.getByRole("listitem").filter({ has: launch });
  await card.getByText(messages.gameHub.level.replace("{level}", "3"), { exact: true }).click();
  await launch.click();
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1_000));

  const dialog = page.getByRole("dialog", { name: messages.memory.cdTitle });
  const ready = dialog.getByRole("button", { name: messages.memory.cdReady });
  const progress = dialog.getByRole("progressbar");
  const board = dialog.locator("[data-change-board]");
  const stage = (state: string) => dialog.locator(`[data-change-stage="${state}"]`);
  const readBoard = () => board.evaluate((grid) =>
    Array.from(grid.querySelectorAll("[data-change-cell]"), (cell) => cell.getAttribute("data-change-cell")),
  );
  const readTrial = async () => {
    await expect(stage("sample")).toBeVisible();
    await expect(board).toHaveAttribute("data-change-board", "colors");
    const sampleBounds = await board.boundingBox();
    expect(sampleBounds).not.toBeNull();
    const before = await readBoard();
    expect(before).toHaveLength(16);
    expect(before.filter(Boolean).length).toBeGreaterThanOrEqual(4);
    expect(before.filter(Boolean).length).toBeLessThanOrEqual(7);
    await page.clock.runFor(CHANGE_SAMPLE_MS);
    await expect(stage("delay").getByRole("img", { name: messages.memory.cdBoard })).toBeVisible();
    expect(await readBoard()).toEqual(Array(16).fill(""));
    expect(await board.boundingBox()).toEqual(sampleBounds);
    await page.clock.runFor(CHANGE_DELAY_MS);
    await expect(stage("probe")).toBeVisible();
    await expect(board).toHaveAttribute("data-change-board", "colors");
    expect(await board.boundingBox()).toEqual(sampleBounds);
    const after = await readBoard();
    return before.some((token, index) => token !== after[index]);
  };
  const choose = (changed: boolean) => dialog.getByRole("button", {
    name: changed ? messages.memory.cdAnswerChanged : messages.memory.cdAnswerNoChange,
    exact: true,
  });

  await expect(ready).toBeDisabled();
  await dialog.getByRole("button", { name: messages.startPractice }).click();
  await expect(progress).toHaveAttribute("max", "6");
  const firstPracticeChanged = await readTrial();
  const reset = dialog.getByRole("button", { name: messages.memory.resetPractice, exact: true });
  await expectResetWithCenteredAnswers(reset, choose(true), choose(false), board);
  await choose(firstPracticeChanged).click();
  await expect(dialog.getByRole("status")).toHaveText(messages.memory.practiceFeedbackCorrect);
  await expect(progress).toHaveAttribute("value", "1");
  await expect(ready).toHaveCount(0);
  await expect(dialog.locator("h2:focus")).toHaveCount(1);
  await reset.click();
  await expect(ready).toBeDisabled();
  await expect(progress).toHaveAttribute("value", "0");
  await expect(dialog.getByRole("status")).toHaveCount(0);
  const next = dialog.getByRole("button", { name: en.gameDetails.next, exact: true });
  let practiceChanges = 0;
  for (let round = 1; round <= 6; round++) {
    const changed = await readTrial();
    if (changed) practiceChanges++;
    await expect(ready).toBeDisabled();
    await expect(choose(changed)).toHaveAttribute("aria-pressed", "false");
    await choose(round === 1 ? !changed : changed).click();
    await expect(progress).toHaveAttribute("value", String(round));
    await expect(dialog.getByRole("status")).toHaveText(round === 1
      ? messages.memory.practiceFeedbackWrong : messages.memory.practiceFeedbackCorrect);
    if (round < 6) {
      await expect(ready).toHaveCount(0);
      await next.click();
    }
  }
  expect(practiceChanges).toBe(3);
  await expect(ready).toBeEnabled();
  await ready.click();
  const changeCounts = [0, 0];
  for (let round = 0; round < 20; round += 1) {
    await expect(progress).toHaveAttribute("value", String(round + 1));
    await expect(progress).toHaveAttribute("max", "20");
    const changed = await readTrial();
    changeCounts[Number(changed)] += 1;
    await expect(reset).toHaveCount(0);
    await expect(next).toBeDisabled();
    await page.clock.runFor(250);
    if (round === 19) {
      const probe = await readBoard();
      await page.clock.runFor(10_000);
      await expect(next).toBeDisabled();
      await expect(stage("probe")).toBeVisible();
      expect(await readBoard()).toEqual(probe);
      await choose(!changed).click();
      await expect(next).toBeFocused();
      await expect(choose(!changed)).toHaveAttribute("aria-pressed", "true");
    }
    await choose(changed).click();
    await expect(choose(!changed)).toHaveAttribute("aria-pressed", "false");
    await expect(choose(changed)).toHaveAttribute("aria-pressed", "true");
    await expect(next).toBeEnabled();
    await expect(progress).toHaveAttribute("value", String(round + 1));
    await next.click();
  }

  expect(changeCounts).toEqual([10, 10]);
  await expect(dialog.getByRole("heading", { name: messages.memory.cdResultTitle, exact: true })).toBeFocused();
  await expect(dialog.getByRole("img", { name: "3 stars out of 3" })).toBeVisible();
  await dialog.getByText(messages.quest.result.details, { exact: true }).click();
  await expect(dialog.getByText("20 of 20").first()).toBeVisible();
  await expect(dialog.getByText(messages.memory.cdKScore, { exact: true })).toBeVisible();
  await dialog.getByRole("button", { name: messages.memory.cdDone, exact: true }).click();
  await expect(launch).toBeFocused();
});
