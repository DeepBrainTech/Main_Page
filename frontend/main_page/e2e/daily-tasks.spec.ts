import en from "../language/en.json";
import zh from "../language/zh.json";
import { test, expect } from "./fixtures";

for (const [locale, messages] of Object.entries({ en, zh })) {
  test("daily goals and bonus in " + locale, async ({ page, isMobile }) => {
    const tasks = messages.tasks;
    let claimed = false;
    await page.route("**/api/user/rewards", (route) => route.fulfill({ json: {
      success: true,
      data: {
        coins: claimed ? 100 : 0, diamonds: 0, flowers: 0, check_in_dates: [],
        daily_progress: { "daily-1": 1, "daily-learning": 1, "daily-test": 1 },
        task_claimed_today: claimed ? ["daily-bonus"] : [],
      },
    } }));
    await page.route("**/api/user/tasks/claim?task_id=daily-bonus", (route) => {
      claimed = true;
      return route.fulfill({ json: { success: true, data: { coins: 100, diamonds: 0, flowers: 0 } } });
    });
    await page.goto("/" + locale + "/dashboard", { waitUntil: "domcontentloaded" });
    await expect(page.getByText(tasks.dailyGoals + " (3/3)", { exact: true })).toBeVisible();
    const streak = page.getByText(tasks.weeklyTitle + " (0/7)", { exact: true });
    await expect(streak).toBeVisible();
    await expect(streak.locator("../..").getByRole("progressbar")).toHaveCount(0);
    await expect(page.getByText(/Monthly Goals|每月目标/)).toHaveCount(0);
    for (const label of [tasks.dailyGame, tasks.dailyLearning, tasks.dailyTest, tasks.dailyBonus]) {
      await expect(page.getByText(label, { exact: true })).toBeVisible();
    }
    const bonus = page.getByText(tasks.dailyBonus, { exact: true }).locator("../..");
    await expect(bonus.getByText("100", { exact: true })).toBeVisible();
    const button = bonus.getByRole("button", { name: messages.common.claim });
    await button.click();
    await expect(button).toHaveCount(0);
    expect(claimed).toBe(true);
    if (!isMobile) await page.setViewportSize({ width: 768, height: 1024 });
    await expect(bonus).toBeVisible();
    expect(await bonus.evaluate((row) => row.scrollWidth <= row.clientWidth)).toBe(true);
  });
}
