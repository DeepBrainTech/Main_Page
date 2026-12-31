import en from "../language/en.json";
import zh from "../language/zh.json";
import { test, expect } from "./fixtures";

for (const [locale, messages, plan, coins, diamonds] of [
  ["en", en.dashboard, "elite", 50, 30],
  ["zh", zh.dashboard, "pro", 20, 15],
] as const) {
  test(`${locale} check-in shows the member's diamonds and coin bonus`, async ({ page }) => {
    await page.route("**/api/user/check-in", (route) => route.fulfill({
      json: { success: true, data: {
        coins: 200, diamonds: 0, flowers: 0, membership_bonus_plan: plan,
        membership_bonus_coins: coins, membership_bonus_diamonds: diamonds,
      } },
    }));
    await page.goto(`/${locale}/dashboard`);
    await page.getByRole("button", { name: messages.signToday, exact: true }).click();
    const dialog = page.getByRole("dialog", { name: messages.streakDialogAria });
    await expect(dialog.getByText(plan === "pro" ? messages.proBonusAlt : messages.eliteBonusAlt)).toBeVisible();
    await expect(dialog.getByLabel(messages.rewardCoins.replace("{count}", String(coins)))).toBeVisible();
    await expect(dialog.getByLabel(messages.rewardDiamonds.replace("{count}", String(diamonds)))).toBeVisible();
    await dialog.getByRole("button", { name: messages.claimReward }).click();
    await expect(dialog).toBeHidden();
  });
}
