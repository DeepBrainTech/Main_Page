import en from "../language/en.json";
import zh from "../language/zh.json";
import { test, expect } from "./fixtures";

for (const [locale, messages] of Object.entries({ en, zh })) {
  test(`${locale} balance help previews, pins, switches and dismisses`, async ({ page, isMobile }) => {
    await page.goto(`/${locale}/dashboard`);
    const { dashboard, nav } = messages;
    const assets = [
      [dashboard.coins, nav.coinHelpTitle],
      [dashboard.diamonds, nav.diamondHelpTitle],
      [dashboard.flowers, nav.flowerHelpTitle],
    ].map(([label, title]) => ({
      button: page.getByRole("button", { name: `${label} 0`, exact: true }),
      help: page.getByRole("tooltip").filter({ hasText: title }),
    }));
    const [coins, diamonds, flowers] = assets;
    const outside = page.getByRole("heading", { name: messages.tasks.title, exact: true });
    const visible = page.getByRole("tooltip");
    for (const { button, help } of assets) {
      if (!isMobile) {
        await button.hover();
        await expect(help).toBeVisible();
        await help.hover();
        await expect(button).toHaveAttribute("aria-expanded", "true");
        await page.mouse.move(5, 400);
        await expect(help).toBeHidden();
      }
      await button.click();
      await expect(help).toBeVisible();
      if (!isMobile) await page.mouse.move(5, 400);
      await expect(button).toHaveAttribute("aria-expanded", "true");
      await expect(visible).toHaveCount(1);
      await button.click();
      await expect(visible).toHaveCount(0);
    }
    await coins.button.click();
    if (!isMobile) {
      await diamonds.button.hover();
      await expect(coins.help).toBeVisible();
    }
    await diamonds.button.click();
    await expect(diamonds.help).toBeVisible();
    await expect(visible).toHaveCount(1);
    await flowers.button.click();
    await expect(flowers.help).toBeVisible();
    await expect(visible).toHaveCount(1);
    await outside.click();
    await expect(visible).toHaveCount(0);

    await coins.button.click();
    await expect(coins.help).toBeVisible();
    await page.evaluate(() => history.pushState(null, "", location.pathname.replace(/dashboard$/, "shop")));
    await expect(visible).toHaveCount(0);
    await page.goBack();

    if (isMobile) {
      for (const width of [320, 390, 768]) {
        await page.setViewportSize({ width, height: 812 });
        for (const { button, help } of assets) {
          await button.tap();
          await expect(help).toBeVisible();
          const box = await help.boundingBox();
          expect(box!.x).toBeGreaterThanOrEqual(16);
          expect(box!.x + box!.width).toBeLessThanOrEqual(width - 16);
          await button.tap();
          await expect(help).toBeHidden();
        }
      }
    } else {
      await coins.button.focus();
      await page.keyboard.press("Tab");
      await expect(diamonds.help).toBeVisible();
      await page.keyboard.press("Space");
      await page.mouse.move(5, 400);
      await expect(diamonds.help).toBeVisible();
      await page.keyboard.press("Space");
      await expect(visible).toHaveCount(0);
      await page.keyboard.press("Tab");
      await expect(flowers.help).toBeVisible();
      await page.keyboard.press("Enter");
      await page.keyboard.press("Escape");
      await expect(visible).toHaveCount(0);
      await expect(flowers.button).toBeFocused();
      await page.keyboard.press("Shift+Tab");
      await expect(diamonds.help).toBeVisible();
      await page.keyboard.press("Shift+Tab");
      await expect(coins.help).toBeVisible();
      await page.keyboard.press("Shift+Tab");
      await expect(visible).toHaveCount(0);
    }
  });
}
