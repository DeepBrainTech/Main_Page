import { test, expect } from "./fixtures";
import en from "../language/en.json";
import zh from "../language/zh.json";

for (const [locale, messages] of [["en", en], ["zh", zh]] as const) {
  test(`${locale}: live ranks refresh on events and reconnect without mixing dimensions`, async ({ page }) => {
    await page.addInitScript(() => {
      class TestStream extends EventTarget {
        constructor() {
          super();
          window.addEventListener("test-ranks", () => {
            for (let n = 0; n < 5; n++) this.dispatchEvent(new Event("leaderboard"));
          });
          window.addEventListener("test-reconnect", () => this.dispatchEvent(new Event("ready")));
        }
        close() {}
      }
      Object.defineProperty(window, "EventSource", { value: TestStream });
    });
    let calls = 0;
    let reversed = false;
    await page.route("**/api/leaderboard?type=all", route => {
      calls++;
      const rows = (ids: number[]) => ids.map((user_id, i) => ({
        user_id, username: `Player${user_id}`, rank: i + 1, score: 100 - i,
      }));
      return route.fulfill({ json: { success: true, data: { viewer_id: 1, boards: {
        total: rows(reversed ? [2, 1] : [1, 2]), focus: rows(reversed ? [1, 2] : [2, 1]),
        memory: [], reaction: [], strategy: [], spatial: [], logic: [],
      } } } });
    });
    await page.goto(`/${locale}/leaderboard`, { waitUntil: "domcontentloaded" });
    const first = page.locator("main h3").first();
    await expect(first).toHaveText("Player1");
    reversed = true;
    await page.evaluate(() => window.dispatchEvent(new Event("test-ranks")));
    await expect(first).toHaveText("Player2");
    await expect(page.getByText("▲ 1", { exact: true })).toBeVisible();
    await expect(page.getByText("▼ 1", { exact: true })).toBeVisible();
    expect(calls).toBe(2);
    await page.getByRole("button", { name: messages.leaderboard.tabByDimension }).click();
    const leader = page.locator("main section li").first();
    await expect(leader).toContainText("Player1");
    await expect(leader).toContainText("▲ 1");
    reversed = false;
    await page.evaluate(() => window.dispatchEvent(new Event("test-reconnect")));
    await expect(leader).toContainText("Player2");
    await expect(leader).toContainText("▲ 1");
  });
}
