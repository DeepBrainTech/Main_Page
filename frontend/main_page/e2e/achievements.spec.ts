import { GAME_ACHIEVEMENT_LABELS } from "../config/game-achievements";
import { achievementProgress, achievementRules } from "./achievementRules";
import { expect, test } from "./fixtures";
import en from "../language/en.json";
import zh from "../language/zh.json";

test("every achievement game has a browser scenario", () => {
  expect(Object.keys(achievementRules).sort()).toEqual(Object.keys(GAME_ACHIEVEMENT_LABELS).sort());
});

for (const [key, rule] of Object.entries(achievementRules)) {
  test(`${key} lights the right icons, retains progress and restores it on reload`, async ({ page, isMobile }) => {
    const copy = isMobile ? zh.gameDetails : en.gameDetails;
    const url = `/api/games/${key}/achievements/sync`;
    let tiers = [0, 0, 0, 0];
    let unavailable = false;
    await page.route(`**${url}`, (route) => {
      expect(route.request().method()).toBe("POST");
      return unavailable
        ? route.fulfill({ status: 503, json: { detail: "account_busy" } })
        : route.fulfill({ json: { success: true, data: achievementProgress(key, tiers) } });
    });
    const badges = page.locator("[data-achievement]");
    const bar = page.getByRole("progressbar", { name: copy.achievementProgress });
    async function checkBadges() {
      const expected = Object.keys(rule.metrics).flatMap((group, index) =>
        Array.from({ length: tiers[index] }, (_, tier) => `${group}-${tier}`)).sort();
      await expect(bar).toHaveAttribute("aria-valuemax", "20");
      await expect(bar).toHaveAttribute("aria-valuenow", String(expected.length));
      await expect(badges).toHaveCount(20);
      const states = await badges.evaluateAll((nodes) => nodes.map((node) => {
        const img = node.querySelector("img")!;
        const css = getComputedStyle(img);
        return {
          id: node.getAttribute("data-achievement"),
          unlocked: node.getAttribute("data-unlocked"),
          gray: css.filter.includes("grayscale"),
          opacity: Number(css.opacity),
          label: node.querySelector(".sr-only")?.textContent,
        };
      }));
      expect(states.filter((state) => state.unlocked === "true").map((state) => state.id).sort()).toEqual(expected);
      for (const state of states) {
        const lit = expected.includes(state.id!);
        expect(state, state.id!).toMatchObject({
          gray: !lit, opacity: lit ? 1 : 0.5,
          label: lit ? copy.achievementUnlocked : copy.achievementLocked,
        });
      }
    }
    async function refresh() {
      const response = page.waitForResponse((r) => new URL(r.url()).pathname === url);
      await page.evaluate(() => window.dispatchEvent(new Event("focus")));
      expect((await response).status()).toBe(unavailable ? 503 : 200);
      await checkBadges();
    }
    await page.goto(`/${isMobile ? "zh" : "en"}/braingames/${rule.slug}`);
    await checkBadges();
    for (const group of Object.keys(rule.metrics)) {
      await page.locator(`[data-achievement="${group}-4"]`).scrollIntoViewIfNeeded();
    }
    await expect.poll(() => badges.locator("img").evaluateAll((images) =>
      images.filter((image) => (image as HTMLImageElement).naturalWidth > 0).length)).toBe(20);
    tiers = [4, 3, 2, 1];
    await refresh();
    unavailable = true;
    await refresh();
    unavailable = false;
    tiers = [5, 5, 5, 5];
    await refresh();
    await page.reload();
    await checkBadges();
  });
}
