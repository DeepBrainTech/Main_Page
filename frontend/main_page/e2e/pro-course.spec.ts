import { test, expect } from "./fixtures";
import en from "../language/en.json";
import zh from "../language/zh.json";

for (const [locale, messages] of [["en", en], ["zh", zh]] as const) {
  test(`${locale}: Pro mental math activation refreshes the badge and preserves the other course choice`, async ({ page }) => {
    const home = messages.learning.home;
    const copy = home.unlockDialog;
    let selected: string | null = null;
    await page.route("**/api/user/learning/mental-math/bundle-access", route => {
      const active = selected === "mental_math";
      return route.fulfill({ json: { data: {
        bundle_unlocked: active, access_badge: active ? "pro" : "none", days_left: null, expires_at: null, diamonds: 0,
      } } });
    });
    await page.route("**/api/user/learning/pro-course/mental_math", route => {
      if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204 });
      if (route.request().method() === "POST") selected = "mental_math";
      return route.fulfill({ json: { data: { available: !selected, selected } } });
    });
    const url = `/${locale}/learning?course=mental_math&courseNotice=expired`;
    await page.goto(url);
    const dialog = page.getByRole("dialog", { name: copy.title });
    await dialog.getByText(copy.proTitle).click();
    await expect(dialog).toContainText(home.mentalMathCourseTitle);
    expect(selected).toBeNull();
    await dialog.getByRole("button", { name: copy.proConfirm }).click();
    await expect(dialog).toBeHidden();
    await expect(page.getByText(home.accessBadgePro, { exact: true }).first()).toBeVisible();
    expect(selected).toBe("mental_math");

    selected = "english_reading_writing";
    await page.goto(url);
    await expect(dialog).toContainText(home.englishReadingWritingCourseTitle);
    await expect(dialog.getByText(copy.proTitle)).toHaveCount(0);
    await expect(dialog.getByText(copy.lifetimeTitle)).toBeVisible();
  });
}
