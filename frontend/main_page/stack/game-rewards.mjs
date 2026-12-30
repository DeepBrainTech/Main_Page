// Called only from the isolated game rewards stack, against the local standalone build.
import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";

const { PORTAL_TEST_API: api, TEST_PLAYER: username, TEST_SLUG: slug } = process.env;
assert.match(api, /^http:\/\/127\.0\.0\.1:\d+$/);
const baseURL = "http://127.0.0.1:3100";
const freefall = slug === "chessmater";
const pageSlug = freefall ? "freefall-chess" : slug === "number-blast" ? slug : "knightours-chess";
const expected = ["levels-0", "moves-0", "noHints-0", "records-0"];
if (!freefall) expected.push("moves-1", "noHints-1");
if (slug === "number-blast") expected.push("levels-1", "noHints-2");

const browser = await chromium.launch({ executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH });
try {
  const page = await browser.newPage({ baseURL, serviceWorkers: "block" });
  await page.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin !== baseURL && url.origin !== api) return route.abort();
    if (url.pathname.endsWith("/leaderboard") || url.pathname.endsWith("/media")) return route.abort();
    return route.continue();
  });
  const login = await page.request.post(api + "/api/auth/login", {
    form: { username, password: "portal-test-password" },
  });
  assert.equal(login.status(), 200);
  for (const reload of [false, true]) {
    const synced = page.waitForResponse(r => r.url() === api + "/api/games/" + slug + "/achievements/sync"
      && r.request().method() === "POST", { timeout: 10000 });
    await Promise.all([synced, reload ? page.reload() : page.goto("/en/braingames/" + pageSlug)]);
    assert.equal((await synced).status(), 200);
    const icons = page.locator("[data-achievement]");
    await expect(icons).toHaveCount(20);
    await expect(page.locator('[data-achievement][data-unlocked="true"]')).toHaveCount(expected.length);
    await icons.last().scrollIntoViewIfNeeded();
    await expect.poll(() => icons.evaluateAll(nodes => nodes.filter(node => node.querySelector("img").naturalWidth > 0).length)).toBe(20);
    const states = await icons.evaluateAll(nodes => nodes.map(node => {
      const css = getComputedStyle(node.querySelector("img"));
      return [node.dataset.achievement, node.dataset.unlocked, css.filter.includes("grayscale"), Number(css.opacity)];
    }));
    for (const [id, unlocked, gray, opacity] of states) {
      const lit = expected.includes(id);
      assert.deepEqual([unlocked, gray, opacity], [String(lit), !lit, lit ? 1 : 0.5], id);
    }
  }
  console.log(slug, "browser icons verified before and after reload:", expected.length, "/ 20");
} finally {
  await browser.close();
}
