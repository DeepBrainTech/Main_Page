import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures";
import en from "../language/en.json";

const { focus, gameHub, quest, reaction } = en.test;
const files = ["apple", "banana", "lemon", "orange"].map(name => `${name}-512.webp`);

function trackFruit(page: Page) {
  const requests: string[] = [];
  page.on("request", request => {
    const path = new URL(request.url()).pathname;
    if (path.startsWith("/test/stroop/")) requests.push(path.split("/").at(-1)!);
  });
  return requests;
}

async function openFocus(page: Page) {
  await page.goto("/en/test");
  await page.getByRole("button", { name: quest.practice, exact: true }).click();
  await page.getByRole("button", { name: new RegExp(`^${en.dimensions.focus}`) }).click();
  return page.getByRole("button", { name: gameHub.playGame.replace("{game}", focus.stroopTitle) });
}

test("Stroop waits for decoding and reuses all four images across practice and scored trials", async ({ page }) => {
  const requests = trackFruit(page);
  await page.addInitScript(() => {
    const original = HTMLImageElement.prototype.decode;
    const barrier = new Promise<void>(resolve => {
      window.addEventListener("release-fruit", () => resolve(), { once: true });
    });
    HTMLImageElement.prototype.decode = async function () {
      await original.call(this);
      if (!this.src.includes("/test/stroop/")) return;
      if (this.src.includes("lemon")) await barrier;
      this.dataset.decoded = "true";
    };
  });
  const launch = await openFocus(page);
  await expect.poll(() => [...requests].sort()).toEqual(files);
  await launch.click();
  const dialog = page.getByRole("dialog");
  const image = dialog.locator('img[src*="/test/stroop/"]');
  await expect(dialog.getByRole("status")).toHaveText(focus.loading);
  await expect(dialog.getByRole("button", { name: focus.stroopOption.apple, exact: true })).toBeDisabled();
  await page.keyboard.press("a");
  await expect(image).toHaveCount(0);
  await page.evaluate(() => window.dispatchEvent(new Event("release-fruit")));
  const seen = new Set<string>();
  for (let i = 0; i < 18; i++) {
    if (i === 3) await dialog.getByRole("button", { name: reaction.readyButton }).click();
    await expect(image).toBeVisible();
    await expect(image).toHaveAttribute("data-decoded", "true");
    const label = (await image.getAttribute("alt"))!;
    seen.add(label);
    await dialog.getByRole("button", { name: label, exact: true }).click();
    await expect(image).toHaveCount(0);
  }
  await expect(dialog.locator("[data-test-result]")).toBeVisible();
  expect(seen.size).toBe(4);
  expect(requests.sort()).toEqual(files);
});

test("Stroop retries only the failed fruit on the world map", async ({ page }) => {
  const requests = trackFruit(page);
  let fail = true;
  await page.route("**/test/stroop/apple-512.webp", route => fail ? route.abort() : route.continue());
  await page.route("**/api/user/quest/progress", route => route.fulfill({
    json: { success: true, data: { progress: Array(18).fill(2), scores: {} } },
  }));
  await page.goto("/en/test");
  await page.locator('button[data-world="3"]').click();
  await expect.poll(() => [...requests].sort()).toEqual(files);
  await page.getByRole("button", { name: /^Level 19 / }).click();
  const dialog = page.getByRole("dialog");
  const retry = dialog.getByRole("button", { name: focus.stroopRetry });
  await expect(retry).toBeVisible();
  fail = false;
  await retry.click();
  await expect(dialog.getByRole("img", { name: focus.stroopOption.apple })).toBeVisible();
  for (const file of files.slice(1)) expect(requests.filter(name => name === file)).toHaveLength(1);
});
