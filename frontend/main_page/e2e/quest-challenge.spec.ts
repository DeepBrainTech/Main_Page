import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import en from "../language/en.json";

const { quest, reaction, memory } = en.test;
const scores = { memory: 0, logic: 0, focus: 0, reaction: 0, strategy: 0, spatial: 0 };

async function countdown(page: Page) {
  for (const second of [3, 2, 1]) {
    await expect(page.locator('[data-challenge-phase="countdown"] [role="status"]')).toHaveText(String(second));
    await page.clock.runFor(1000);
  }
  await expect(page.locator('[data-challenge-phase="countdown"]')).toHaveCount(0);
  await page.clock.runFor(100);
}

async function enterWorld(page: Page, world: number) {
  await page.route("**/api/user/quest/progress", route => route.fulfill({
    json: { success: true, data: { progress: Array(42).fill(2), scores } },
  }));
  await page.goto("/en/test");
  await page.locator(`[data-world="${world}"]`).click();
}

async function selectStage(page: Page, stage: number, random?: number) {
  const button = page.getByRole("button", { name: new RegExp(`^Level ${stage} `) });
  if (random === undefined) await button.click();
  else {
    // Fix only the shuffle, leaving actual stimulus generation random.
    await button.evaluate((element, value) => {
      const original = Math.random;
      Math.random = () => value;
      (element as HTMLButtonElement).click();
      setTimeout(() => { Math.random = original; }, 0);
    }, random);
  }
  await expect(page.locator('[data-challenge-phase="overview"]')).toBeVisible();
}

for (const world of [1, 5]) {
  test(`World ${world} gives N-back a warm-up and eight continuous comparisons`, async ({ page }) => {
    await enterWorld(page, world);
    await selectStage(page, world * 7, world === 1 ? 0 : 0.999);
    await expect(page.getByRole("dialog").getByRole("listitem")).toHaveCount(6);
    await page.clock.install();
    await page.clock.pauseAt(new Date(Date.now() + 1000));
    await page.getByRole("button", { name: quest.challenge.start }).click();
    const dialog = page.getByRole("dialog", { name: memory.nBackTitle });
    await expect(dialog).toBeVisible();
    const grid = dialog.locator("[data-nback-stimulus]");
    await page.clock.runFor(5000);
    await expect(grid).toHaveCount(0);
    await dialog.getByRole("button", { name: reaction.readyButton }).click();
    await expect(page.locator('[data-challenge-phase="countdown"]')).toBeVisible();
    await countdown(page);
    const level = world === 1 ? 1 : 2;
    const history: string[] = [];
    let matches = 0;
    for (let i = 0; i < level + 8; i++) {
      await expect(grid).toHaveAttribute("data-nback-stimulus", /^[0-8]$/);
      const position = (await grid.getAttribute("data-nback-stimulus"))!;
      if (i >= level) {
        await expect(dialog.getByText(`Round ${i - level + 1} / 8`)).toBeVisible();
        if (position === history[i - level]) matches++;
      }
      history.push(position);
      await page.clock.runFor(2550);
    }
    expect(matches).toBe(3);
    await expect(page.locator('[data-challenge-phase="ready"]')).toBeVisible();
    await expect(page.getByRole("dialog").getByRole("progressbar")).toHaveAttribute("value", "2");
  });
}

test("World 4 reaction games share one score and reward", async ({ page }) => {
  await enterWorld(page, 4);
  const saves: number[] = [];
  await page.route("**/api/user/quest/levels/24/complete", route => {
    saves.push(route.request().postDataJSON().stars);
    return route.fulfill({ json: { success: true, data: { progress: Array(42).fill(2), scores, coins: 0 } } });
  });
  await selectStage(page, 24, 0.999);
  await page.clock.install();
  await page.clock.pauseAt(new Date(Date.now() + 1000));
  await page.getByRole("button", { name: quest.challenge.start }).click();
  const dialog = page.getByRole("dialog");
  const ready = dialog.getByRole("button", { name: reaction.readyButton });
  await ready.click();
  await countdown(page);
  for (let i = 0; i < 5; i++) {
    await expect(dialog.getByText(`Round ${i + 1} / 5`)).toBeVisible();
    await page.clock.runFor(4250);
    const cue = dialog.getByRole("button", { name: reaction.clickNow });
    await expect(cue).toBeVisible();
    await page.clock.runFor(250);
    await cue.press("Space");
    await expect(dialog.getByText(reaction.recorded, { exact: true })).toBeVisible();
    await page.clock.runFor(1050);
  }
  expect(saves).toEqual([]);
  await expect(ready).toBeVisible();
  await ready.click();
  await countdown(page);
  for (let i = 0; i < 6; i++) {
    await expect(dialog.getByText(`Round ${i + 1} / 6`)).toBeVisible();
    await page.clock.runFor(3250);
    const direction = await dialog.locator("[data-choice-direction]").getAttribute("data-choice-direction");
    await page.clock.runFor(250);
    await dialog.locator(`button[data-direction="${direction}"]`).click();
    await page.clock.runFor(750);
  }
  await expect(dialog.getByText(quest.challenge.score)).toBeVisible();
  await expect(dialog.getByText("100%", { exact: true }).first()).toBeVisible();
  await dialog.getByRole("button", { name: quest.result.details }).click();
  await expect(dialog.getByText(reaction.choiceTitle, { exact: true })).toBeVisible();
  expect(saves).toEqual([3]);
});


test("Every world finale previews six skills and closes without a score", async ({ page }) => {
  await enterWorld(page, 1);
  for (let world = 1; world <= 6; world++) {
    if (world !== 1) await page.locator(`button[data-world="${world}"]`).click();
    await selectStage(page, world * 7);
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByRole("listitem")).toHaveCount(6);
    for (const name of Object.keys(scores) as (keyof typeof scores)[]) {
      await expect(dialog.getByText(en.dimensions[name], { exact: true })).toHaveCount(1);
    }
    await dialog.getByRole("button", { name: quest.backToMap }).click();
    await page.getByRole("button", { name: quest.back, exact: true }).click();
  }
});

test("Flanker shows the age group only in details and omits difficulty", async ({ page }) => {
  await enterWorld(page, 1);
  await page.route("**/api/user/quest/levels/1/complete", route => route.fulfill({
    json: { success: true, data: { progress: Array(42).fill(2), scores, coins: 0 } },
  }));
  await page.getByRole("button", { name: /^Level 1 / }).click();
  const dialog = page.getByRole("dialog");
  const left = dialog.getByRole("button", { name: en.test.focus.flankerLeft, exact: true });
  for (let i = 0; i < 3; i++) await left.click();
  await dialog.getByRole("button", { name: reaction.readyButton }).click();
  for (let i = 0; i < 15; i++) await left.click();
  const result = dialog.locator("[data-test-result]");
  await expect(result.getByRole("heading", { name: "Level 1", exact: true })).toBeVisible();
  const age = result.getByText(memory.ageGroupLabel);
  await expect(age).toBeHidden();
  await result.getByRole("button", { name: quest.result.details }).click();
  await expect(result).not.toContainText("Level 1 Arrows");
  await expect(age).toBeVisible();
  await expect(age.locator("..")).toContainText("18\u201330");
});
