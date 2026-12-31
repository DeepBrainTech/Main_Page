import en from "../language/en.json";
import zh from "../language/zh.json";
import { test, expect } from "./fixtures";

for (const [locale, messages] of Object.entries({ en, zh })) {
  test(`${locale} flower balance explains weekly and membership rewards`, async ({ page, isMobile }) => {
    const { nav, dashboard } = messages;
    await page.goto(`/${locale}/dashboard`);
    const button = page.getByRole("button", { name: `${dashboard.flowers} 0`, exact: true });
    const panel = page.locator("[popover]").filter({ hasText: nav.flowerHelpTitle });
    await expect(panel).toBeHidden();
    if (isMobile) await button.tap();
    else await button.hover();
    await expect(panel).toBeVisible();
    await expect(panel.getByText(nav.flowerHelpAllDailyTasks, { exact: true })).toBeVisible();
    await expect(panel.getByText("3", { exact: true })).toBeVisible();
    await expect(panel.getByAltText(dashboard.flowers)).toBeVisible();
    await expect(panel.getByText(nav.flowerHelpMembershipRewards, { exact: true })).toBeVisible();
    const fits = () => panel.evaluate((el) => {
      const { left, right } = el.getBoundingClientRect();
      return left >= 0 && right <= document.documentElement.clientWidth && el.scrollWidth <= el.clientWidth;
    });
    await expect.poll(fits).toBe(true);
    if (process.env.FLOWER_SCREENSHOTS) {
      await panel.screenshot({
        path: `${process.env.FLOWER_SCREENSHOTS}/flowers-${locale}-${isMobile ? "mobile" : "desktop"}.png`,
        scale: "css",
      });
    }
    if (!isMobile) {
      await page.setViewportSize({ width: 768, height: 1024 });
      await button.hover();
      await expect.poll(fits).toBe(true);
      await page.keyboard.press("Escape");
    } else {
      await page.touchscreen.tap(8, 450);
    }
    await expect(panel).toBeHidden();
  });
}
