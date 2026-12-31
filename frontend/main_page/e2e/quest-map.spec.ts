import { expect, test } from "./fixtures";

test("only unlocked stages show stars, including the unplayed third stage", async ({ page }) => {
  const scores = { memory: 0, logic: 0, focus: 0, reaction: 0, strategy: 0, spatial: 0 };
  await page.route("**/api/user/quest/progress", route => route.fulfill({
    json: { success: true, data: { progress: [3, 2], scores } },
  }));
  await page.goto("/en/test");
  await page.locator('button[data-world="1"]').click();
  const stages = page.locator('section[data-world="1"] button[data-boss]');
  const current = stages.nth(2);
  await expect(current).toBeEnabled();
  await expect(current).toHaveAttribute("aria-current", "step");
  const stars = current.locator('[role="img"] span');
  await expect(stars).toHaveCount(3);
  for (const star of await stars.all()) {
    await expect(star).toBeVisible();
    await expect(star).toHaveCSS("color", "rgb(104, 49, 19)");
  }
  const completed = stages.nth(1).locator('[role="img"] span');
  await expect(completed.nth(1)).toHaveCSS("color", "rgb(255, 218, 85)");
  await expect(completed.nth(2)).toHaveCSS("color", "rgb(104, 49, 19)");
  await expect(stages.nth(3)).toBeDisabled();
  await expect(page.locator('button[data-boss]:disabled [role="img"]')).toHaveCount(0);
});

const gates = [[49.7, 22], [51, 21.5], [48, 20.7], [50, 18.8], [49, 13], [49, 18.8]];

for (const [index, gate] of gates.entries()) {
  const world = index + 1;
  test(`World ${world} keeps the final challenge on its gate`, async ({ page }, testInfo) => {
    const scores = { memory: 0, logic: 0, focus: 0, reaction: 0, strategy: 0, spatial: 0 };
    await page.route("**/api/user/quest/progress", route => route.fulfill({
      json: { data: { progress: Array(world * 7 - 1).fill(2), scores } },
    }));
    const locale = testInfo.project.use.isMobile ? "zh" : "en";
    await page.goto(`/${locale}/test`);
    await page.locator(`button[data-world="${world}"]`).click();
    const map = page.locator(`section[data-world="${world}"]`);
    const background = map.locator(`img[src$="/world-${world}.webp"]`);
    await expect(background).toHaveJSProperty("naturalWidth", 1714);
    const stages = map.locator("button[data-boss]");
    await expect(stages).toHaveCount(7);
    await map.locator("img").evaluateAll(images => Promise.all(images.map(img => (img as HTMLImageElement).decode())));
    const bounds = (await background.boundingBox())!;
    const boss = map.locator('[data-boss="true"]');
    await expect(boss).toHaveAttribute("aria-current", "step");
    await expect(boss.locator('[role="img"] span')).toHaveCount(3);
    const button = (await boss.boundingBox())!;
    expect((button.x + button.width / 2 - bounds.x) / bounds.width * 100).toBeCloseTo(gate[0], 0);
    expect((button.y + button.height / 2 - bounds.y) / bounds.height * 100).toBeCloseTo(gate[1], 0);
    if (world === 2) await expect(stages.locator('img[src$="/hat.webp"]')).toHaveCount(6);
    if (world === 5) await expect(stages.first().locator("img")).toHaveAttribute("src", /TechLevelRed1.webp$/);
    await boss.click();
    await expect(page.locator('[data-challenge-phase="overview"]')).toBeVisible();
  });
}
