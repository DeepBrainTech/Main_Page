import en from "../language/en.json";
import zh from "../language/zh.json";
import { expect, openLandingPage, test } from "./fixtures";

for (const [locale, copy] of Object.entries({ en, zh })) {
  test(`${locale} visitors can read both policies without an account`, async ({ page, api }) => {
    api.signedIn = false;
    await openLandingPage(page, `/${locale}`);
    const footer = page.locator("footer");
    await expect(footer.locator(`a[href="/${locale}/cookie-policy"]`)).toBeVisible();
    await footer.getByRole("link", { name: copy.settings.termsOfService }).click();
    await expect(page).toHaveURL(`/${locale}/terms-of-service`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(copy.settings.termsOfService);
    await expect(page.getByText(copy.legal.terms.cancel.body)).toBeVisible();
    await page.getByRole("link", { name: copy.settings.cookiePolicy }).click();
    await expect(page).toHaveURL(`/${locale}/cookie-policy`);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(copy.settings.cookiePolicy);
    await expect(page.getByText(copy.legal.cookies.session.body)).toBeVisible();
    await expect(page.locator(`a[href="/${locale}/privacy-policy"]`)).toBeVisible();
    await page.setViewportSize({ width: 820, height: 1024 });
    await expect(page.getByText(copy.legal.cookies.controls.body)).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
    await page.goto(`/${locale}/register`);
    await expect(page.locator(`a[href="/${locale}/terms-of-service"]`)).toBeVisible();
  });
}

test("settings links to the localized legal pages", async ({ page, isMobile }) => {
  await page.goto("/en/learning");
  await page.getByRole("button", { name: en.nav.settings, exact: true }).click();
  const legal = page.getByRole("navigation", { name: en.settings.legalLinksAria });
  if (!isMobile) {
    const links = legal.getByRole("link");
    await expect(links).toHaveCount(3);
    for (const link of await links.all()) {
      await link.hover();
      await expect(link).toHaveCSS("text-decoration-line", "underline");
    }
    await page.mouse.move(0, 0);
    await links.first().focus();
    await page.keyboard.press("Tab");
    await expect(links.nth(1)).toBeFocused();
    await expect(links.nth(1)).toHaveCSS("text-decoration-line", "underline");
  }
  await expect(legal.getByRole("link", { name: en.settings.termsOfService })).toHaveAttribute("href", "/en/terms-of-service");
  await legal.getByRole("link", { name: en.settings.cookiePolicy }).click();
  await expect(page).toHaveURL("/en/cookie-policy");
});
