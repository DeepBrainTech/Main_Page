import type { Locator } from "@playwright/test";
import { expect, test } from "./fixtures";
import en from "../language/en.json";
import zh from "../language/zh.json";
import { routeBank } from "../components/features/test/strategy/routeBank";

// Intermediate nodes from the verified answer key, in bank order.
const solutions = {
  1: ["AC", "BA", "CB", "CB", "BC", "BC", "CB", "AB", "AC", "BC"],
  2: ["BCD", "BCE", "DCB", "ECA", "BCD", "ACE", "ECB", "ECDA", "ACE", "ACD"],
  3: ["CEFD", "BCEF", "DFCA", "FCEB", "BEFD", "BECF", "FECB", "DFEC", "CBEF", "ACFD"],
};

async function solveLevel(dialog: Locator, level: 1 | 2 | 3, copy: typeof en.test.strategy.route, touch = false) {
  const progress = dialog.getByRole("progressbar");
  const seen = new Set<number>();
  await expect(progress).toHaveAttribute("max", "10");
  for (let round = 1; round <= 10; round++) {
    await expect(progress).toHaveAttribute("value", String(round));
    await expect(dialog.getByText(copy.cost.replace("{value}", "0"), { exact: true })).toBeVisible();
    const weights = await dialog.locator("svg g text").allTextContents();
    const index = routeBank[level].findIndex(q => q.edges.map(edge => edge[2]).join() === weights.join());
    expect(index).toBeGreaterThanOrEqual(0);
    expect(seen.has(index)).toBe(false);
    seen.add(index);
    const move = (name: string) => {
      const node = dialog.getByRole("button", { name, exact: true });
      return touch ? node.tap() : node.click();
    };
    for (const node of solutions[level][index]) await move(node);
    await move(copy.goal);
  }
  const result = dialog.locator("[data-test-result]");
  await expect(result.getByText(copy.efficiency.replace("{value}", "100"))).toBeVisible();
  await expect(result.getByText("10/10", { exact: true })).toBeVisible();
}

test("Route Planning plays all ten graphs at each level before advancing", async ({ page, isMobile }) => {
  test.setTimeout(90_000);
  const copy = isMobile ? zh : en;
  const { quest, gameHub, strategy, startPractice } = copy.test;
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto(isMobile ? "/zh/test" : "/en/test");
  await page.getByRole("button", { name: quest.practice, exact: true }).click();
  await page.getByRole("button", { name: new RegExp(`^${copy.dimensions.strategy}`) }).click();
  await page.getByRole("button", { name: gameHub.playGame.replace("{game}", strategy.routeTitle) }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByRole("button", { name: startPractice }).click();
  await dialog.getByRole("button", { name: "B", exact: true }).click();
  await dialog.getByRole("button", { name: strategy.route.goal }).click();
  for (const level of [1, 2, 3] as const) {
    await dialog.getByRole("button", { name: strategy.route.ready }).click();
    await solveLevel(dialog, level, strategy.route);
    if (level < 3) await dialog.getByRole("button", { name: strategy.london.next, exact: true }).click();
  }
});

test("Route Planning removes a selected segment and its suffix without charging for revisits", async ({ page, isMobile }) => {
  test.setTimeout(60_000);
  const { quest, gameHub, strategy, startPractice } = en.test;
  const copy = strategy.route;
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/en/test");
  await page.getByRole("button", { name: quest.practice, exact: true }).click();
  await page.getByRole("button", { name: new RegExp(`^${en.dimensions.strategy}`) }).click();
  // Keep the bank in order so the first formal puzzle is RP1-01.
  await page.getByRole("button", { name: gameHub.playGame.replace("{game}", strategy.routeTitle) })
    .evaluate(element => {
      const random = Math.random;
      Math.random = () => 0.999;
      (element as HTMLButtonElement).click();
      setTimeout(() => { Math.random = random; }, 0);
    });
  const dialog = page.getByRole("dialog");
  const node = (name: string) => dialog.getByRole("button", { name, exact: true });
  const cost = (value: number) => dialog.getByText(copy.cost.replace("{value}", String(value)), { exact: true });
  const segments = dialog.locator('svg g[role="button"]');
  const move = (name: string) => isMobile ? node(name).tap() : node(name).click();
  await expect(dialog.getByText(copy.removeRule)).toBeVisible();
  await node(startPractice).click();
  await move("B");
  await segments.first().press("Space");
  await expect(cost(0)).toBeVisible();
  await expect(node(copy.start)).toBeFocused();
  await move("B");
  await move(copy.goal);
  await node(copy.ready).click();

  for (const name of ["B", "C", "B", "C", copy.start]) await move(name);
  await expect(cost(5)).toBeVisible();
  await expect(segments).toHaveCount(2);
  await expect(dialog.getByRole("status")).toHaveCount(0);
  const bc = dialog.getByRole("button", { name: /Remove the step from B to C/ });
  const line = bc.locator("line").first();
  if (!isMobile) {
    await bc.hover();
    await expect(line).toHaveCSS("stroke", "rgb(201, 54, 36)");
  }
  const digit = bc.locator("text");
  if (isMobile) await digit.tap();
  else await digit.click();
  await expect(cost(1)).toBeVisible();
  await expect(node("C")).toHaveAttribute("aria-pressed", "false");
  await dialog.locator('svg g[aria-hidden="true"] text').first().click();
  await expect(cost(1)).toBeVisible();

  await move("C");
  await move("A");
  await expect(cost(6)).toBeVisible();
  const bounds = await bc.boundingBox();
  if (!bounds) throw new Error("Missing B-C segment");
  const x = bounds.x + bounds.width * 0.3;
  const y = bounds.y + bounds.height / 2;
  if (isMobile) await page.touchscreen.tap(x, y + 10);
  else await page.mouse.click(x, y);
  await expect(cost(1)).toBeVisible();
  await expect(segments).toHaveCount(1);
  await expect(node("A")).toHaveAttribute("aria-pressed", "false");
  await segments.first().press("Enter");
  await expect(cost(0)).toBeVisible();
  await expect(segments).toHaveCount(0);
  await solveLevel(dialog, 1, copy, isMobile);
  await dialog.getByRole("button", { name: quest.result.details }).click();
  await expect(dialog.getByText(copy.invalid, { exact: true }).locator("..").locator("dd")).toHaveText("0");
});

test("World 3 stage 18 submits one rating for ten routes", async ({ page }) => {
  const scores = { memory: 0, logic: 0, focus: 0, reaction: 0, strategy: 0, spatial: 0 };
  const saves: number[] = [];
  await page.route("**/api/user/quest/progress", route => route.fulfill({
    json: { success: true, data: { progress: Array(17).fill(2), scores } },
  }));
  await page.route("**/api/user/quest/levels/18/complete", route => {
    saves.push(route.request().postDataJSON().stars);
    return route.fulfill({ json: { success: true, data: { progress: Array(18).fill(3), scores, coins: 0 } } });
  });
  await page.goto("/en/test");
  await page.locator('button[data-world="3"]').click();
  await page.getByRole("button", { name: /^Level 18 / }).click();
  const dialog = page.getByRole("dialog");
  const { strategy, startPractice } = en.test;
  await dialog.getByRole("button", { name: startPractice }).click();
  await dialog.getByRole("button", { name: "B", exact: true }).click();
  await dialog.getByRole("button", { name: strategy.route.goal }).click();
  await dialog.getByRole("button", { name: strategy.route.ready }).click();
  await solveLevel(dialog, 1, strategy.route);
  await expect.poll(() => saves).toEqual([3]);
});
