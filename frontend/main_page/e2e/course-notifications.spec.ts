import { readFileSync } from "node:fs";
import type { EnglishReadingCourseUnit } from "../config/english-reading-writing/course";
import { test, expect } from "./fixtures";
import en from "../language/en.json";
import zh from "../language/zh.json";

const units: EnglishReadingCourseUnit[] = JSON.parse(readFileSync("../../backend/api/config/english_reading_course.json", "utf8"));

for (const locale of ["en", "zh"] as const) {
  const copy = locale === "en" ? en : zh;
  const english = locale === "en";
  const course = english ? "english_reading_writing" : "mental_math";
  test(`${locale} course notifications localize receipts, mark read and open the right unlock dialog`, async ({ page }) => {
    let read = false;
    const metadata = { course_key: course, expires_at: "2027-03-30T12:00:00Z" };
    const common = { title: "", message: "", created_at: "2026-12-30T12:00:00", read_at: null };
    await page.route("**/api/notifications?*", route => route.fulfill({ json: { data: {
      unread_count: read ? 0 : 1, notifications: [
        { ...common, id: 9, type: "course_expired", icon: "course_expire", is_read: read, metadata },
        { ...common, id: 8, type: "course_unlocked", icon: "course_unlocked", is_read: true,
          metadata: { ...metadata, tier: "three_month", duration_days: 90, diamonds: 100 } },
      ],
    } } }));
    await page.route("**/api/notifications/9/read", route => {
      if (route.request().method() === "OPTIONS") return route.fulfill({ status: 204 });
      read = true;
      return route.fulfill({ json: { success: true } });
    });
    await page.route("**/english-reading-writing/progress", route => route.fulfill({ json: [] }));
    await page.route("**/english-reading-writing/course", route => route.fulfill({
      json: units.map(unit => ({ ...unit, locked: unit.number !== 1 })),
    }));
    await page.goto("/" + locale + "/learning");
    const bell = page.getByRole("button", { name: copy.nav.notifications, exact: true });
    await bell.click();
    const items = page.locator("[data-notification-item]");
    const receipt = items.filter({ hasText: copy.notifications.events.course.unlocked.title });
    await expect(receipt).toContainText(english ? copy.learning.home.englishReadingWritingCourseTitle : copy.learning.home.mentalMathCourseTitle);
    await expect(receipt).toContainText("100");
    await expect(receipt).toContainText("90");
    await expect(receipt).toContainText("2027");
    await expect(receipt).toHaveAttribute("role", "link");
    await items.filter({ hasText: copy.notifications.events.course.expired.title }).click();
    await expect.poll(() => read).toBe(true);
    await expect(page.getByRole("dialog", { name: copy.learning.home.unlockDialog.title })).toBeVisible();
    await expect(bell).toHaveAttribute("aria-expanded", "false");
    await expect(page).toHaveURL("/" + locale + (english ? "/learning/english-reading-writing" : "/learning"));
  });
}
