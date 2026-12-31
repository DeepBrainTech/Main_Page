import en from "../language/en.json";
import zh from "../language/zh.json";
import { test, expect } from "./fixtures";

for (const [locale, messages] of Object.entries({ en, zh })) {
  test(`${locale} weekly reward appears only in the inbox without checking in`, async ({ page, isMobile }) => {
    let read = false;
    await page.route("**/api/user/rewards", route => route.fulfill({ json: { success: true, data: {
      coins: 0, diamonds: 30, flowers: 3, check_in_dates: [], has_checked_in_today: false,
      current_streak: 0, total_check_in_days: 0, weekly_completed: 7,
      daily_progress: { "daily-1": 1, "daily-learning": 1, "daily-test": 1 },
    } } }));
    await page.route("**/api/notifications?*", route => route.fulfill({ json: { data: {
      unread_count: read ? 0 : 1, notifications: [{
        id: 9, title: "", message: "", created_at: new Date().toISOString(), read_at: null,
        type: "weekly_task_reward", icon: "achievement", is_read: read,
        metadata: { diamonds: 30, flowers: 3 },
      }],
    } } }));
    await page.route("**/api/notifications/9/read", route => {
      if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204 });
      read = true;
      return route.fulfill({ json: { success: true } });
    });
    if (!isMobile) await page.setViewportSize({ width: 1440, height: 960 });
    await page.goto(`/${locale}/dashboard`);
    await expect(page.getByRole("button", { name: messages.dashboard.signToday, exact: true })).toBeVisible();
    const streak = page.getByText(`${messages.tasks.weeklyTitle} (7/7)`, { exact: true });
    const daily = page.getByText(`${messages.tasks.dailyGoals} (3/3)`, { exact: true });
    await expect(streak).toBeVisible();
    const taskCard = streak.locator("../..");
    await expect(taskCard.getByRole("progressbar")).toHaveCount(0);
    await expect(daily).toBeVisible();
    expect(await streak.getAttribute("class")).toBe(await daily.getAttribute("class"));
    if (process.env.STREAK_SCREENSHOTS) {
      const name = isMobile ? "mobile" : "desktop";
      await page.evaluate(() => document.fonts.ready);
      await taskCard.screenshot({
        path: `${process.env.STREAK_SCREENSHOTS}/${name}-${locale}.png`, scale: "css",
      });
      await page.evaluate(() => window.scrollTo(0, 0));
    }
    const title = messages.notifications.events.weeklyTasks.title;
    await expect(page.getByText(title)).toHaveCount(0);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.getByRole("button", { name: messages.nav.notifications, exact: true }).click();
    const item = page.locator("[data-notification-item]").filter({ hasText: title });
    await expect(item).toContainText("30");
    await expect(item).toContainText("3");
    await expect(item).toHaveAttribute("role", "button");
    await expect(item).not.toContainText("[[asset:");
    expect(await item.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    if (process.env.WEEKLY_SCREENSHOTS && locale === "zh") {
      const name = isMobile ? "mobile" : "desktop";
      await item.evaluate(async el => {
        await document.fonts.ready;
        await Promise.all(Array.from(el.querySelectorAll("img"), img => img.decode()));
      });
      await page.screenshot({ path: `${process.env.WEEKLY_SCREENSHOTS}/${name}-notification.png`, animations: "disabled", scale: "css" });
      await item.screenshot({ path: `${process.env.WEEKLY_SCREENSHOTS}/${name}-detail.png`, scale: "css" });
    }
    if (!isMobile) {
      await page.setViewportSize({ width: 768, height: 1024 });
      expect(await item.evaluate(el => el.scrollWidth <= el.clientWidth)).toBe(true);
    }
    await item.click();
    await expect.poll(() => read).toBe(true);
    await expect(item).not.toHaveAttribute("role", "button");
  });
}
