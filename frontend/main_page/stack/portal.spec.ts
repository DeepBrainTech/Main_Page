import { expect, test } from "@playwright/test";
import en from "../language/en.json";

test("real session, Quest first clear, live ranks, account pages and logout survive reload", async ({ page, baseURL, request }) => {
  const api = process.env.PORTAL_TEST_API;
  if (!api || !/^http:\/\/127\.0\.0\.1:\d+$/.test(api)) throw new Error("Run through portal_stack.py --browser");
  const failures: string[] = [];
  page.on("pageerror", error => failures.push(error.message));
  page.on("response", response => {
    if (response.status() >= 500) failures.push(response.status() + " " + response.url());
  });
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin === baseURL || url.origin === api) return route.continue();
    return route.abort("blockedbyclient");
  });

  await page.goto("/en/login?returnTo=/test", { waitUntil: "domcontentloaded" });
  await page.locator("#username").fill("browser");
  await page.locator("#password").fill("portal-test-password");
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL("/en/test");
  const get = async (path: string) => {
    const response = await page.request.get(api + "/api/" + path);
    expect(response.status(), path).toBe(200);
    return (await response.json()).data;
  };
  const before = await get("user/assets");
  expect((await get("user/rewards")).daily_progress).toMatchObject({
    "daily-1": 0, "daily-learning": 0, "daily-test": 0, "daily-bonus": 0,
  });
  await page.locator('[data-world="1"]').click();
  await page.getByRole("button", { name: /^Level 1 / }).click();
  const dialog = page.getByRole("dialog");
  const left = dialog.getByRole("button", { name: en.test.focus.flankerLeft, exact: true });
  for (let i = 0; i < 3; i++) await left.click();
  await dialog.getByRole("button", { name: en.test.reaction.readyButton }).click();
  const saved = page.waitForResponse(r =>
    r.url() === api + "/api/user/quest/levels/1/complete" && r.request().method() === "POST");
  for (let i = 0; i < 15; i++) await left.click();
  const response = await saved;
  expect(response.status()).toBe(200);
  const { data } = await response.json();
  expect(data.coins).toBeGreaterThan(0);
  expect(data.progress).toHaveLength(1);
  await page.reload({ waitUntil: "domcontentloaded" });
  await page.locator('[data-world="1"]').click();
  await expect(page.getByRole("button", { name: /^Level 2 / })).toBeEnabled();
  expect((await get("user/quest/progress")).progress).toEqual(data.progress);
  expect((await get("user/assets")).coins).toBe(before.coins + data.coins);
  expect((await get("user/rewards")).daily_progress).toMatchObject({
    "daily-1": 0, "daily-learning": 0, "daily-test": 1, "daily-bonus": 0,
  });
  const opened = await page.request.post(api + "/api/games/play-record", { data: { game_key: "sudoku" } });
  expect(opened.ok()).toBeTruthy();
  expect((await get("user/rewards")).daily_progress).toMatchObject({
    "daily-1": 1, "daily-learning": 0, "daily-test": 1, "daily-bonus": 0,
  });

  await page.goto("/en/leaderboard", { waitUntil: "domcontentloaded" });
  await expect(page.locator("main").getByText("browser", { exact: true }).first()).toBeVisible();
  const challenger = page.locator("main").getByText("challenger", { exact: true });
  await expect(challenger).toHaveCount(0);
  const login = await request.post(api + "/api/auth/login", {
    form: { username: "challenger", password: "portal-test-password" },
  });
  expect(login.ok()).toBeTruthy();
  const updated = await request.post(api + "/api/user/quest/levels/1/complete", { data: { stars: 3 } });
  expect(updated.ok()).toBeTruthy();
  await expect(challenger).toBeVisible();

  await page.goto("/en/shop", { waitUntil: "domcontentloaded" });
  await expect(page.locator("main article button")).toHaveCount(Object.keys(en.shop.products).length);
  const loaded = page.waitForResponse(r => r.url() === api + "/api/billing/status"
    && r.request().method() === "GET", { timeout: 10_000 });
  await page.goto("/en/membership", { waitUntil: "domcontentloaded" });
  expect((await loaded).status()).toBe(200);
  await expect(page.locator("main")).toBeVisible();
  await page.goto("/en/dashboard", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: en.nav.profile, exact: true }).click();
  await page.getByRole("button", { name: en.common.logout, exact: true }).click();
  await expect(page).toHaveURL(/\/en\/?$/);
  expect((await page.request.get(api + "/api/auth/me")).status()).toBe(401);
  await page.goto("/en/dashboard", { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(/\/en\/login/);
  expect(failures).toEqual([]);
});
