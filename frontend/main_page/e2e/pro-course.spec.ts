import { readFileSync } from "node:fs";
import type { EnglishReadingCourseUnit } from "../config/english-reading-writing/course";
import { test, expect } from "./fixtures";
import en from "../language/en.json";
import zh from "../language/zh.json";

const units: EnglishReadingCourseUnit[] = JSON.parse(readFileSync("../../backend/api/config/english_reading_course.json", "utf8"));

for (const [locale, messages] of [["en", en], ["zh", zh]] as const) {
  test(locale + ": Pro activation unlocks reading and retirement leaves no stale course card", async ({ page }) => {
    const home = messages.learning.home;
    const copy = home.unlockDialog;
    let selected: string | null = null;
    await page.route("**/english-reading-writing/course", route => route.fulfill({
      json: units.map(unit => ({ ...unit, locked: !selected && unit.number !== 1 })),
    }));
    await page.route("**/api/user/learning/pro-course/english_reading_writing", route => {
      if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204 });
      if (route.request().method() === "POST") selected = "english_reading_writing";
      return route.fulfill({ json: { data: { available: !selected, selected } } });
    });
    await page.goto("/" + locale + "/learning?course=mental_math");
    await expect(page.getByRole("heading", { name: home.englishReadingWritingCourseTitle })).toBeVisible();
    await expect(page.getByText(/Mental Math Secrets|心算秘诀/)).toHaveCount(0);
    const url = "/" + locale + "/learning/english-reading-writing?courseNotice=expired";
    await page.goto(url);
    const dialog = page.getByRole("dialog", { name: copy.title });
    await dialog.getByText(copy.proTitle).click();
    await expect(dialog).toContainText(home.englishReadingWritingCourseTitle);
    expect(selected).toBeNull();
    await dialog.getByRole("button", { name: copy.proConfirm }).click();
    await expect(dialog).toBeHidden();
    expect(selected).toBe("english_reading_writing");
    await expect(page.getByText(home.readingLocked, { exact: true })).toHaveCount(0);
    await page.goto(url);
    await expect(page.getByRole("heading", { name: home.englishReadingWritingCourseTitle })).toBeVisible();
    await expect(dialog).toBeHidden();
  });
}
