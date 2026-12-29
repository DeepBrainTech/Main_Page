import en from "../language/en.json";
import zh from "../language/zh.json";
import { test, expect } from "./fixtures";

for (const [locale, messages] of [["en", en], ["zh", zh]] as const) {
  test(`${locale}: login returns to the requested page and replaces the login entry`, async ({ page, api }) => {
    api.signedIn = false;
    await page.goto(`/${locale}/forgot-password`, { waitUntil: "domcontentloaded" });
    await page.goto(`/${locale}/leaderboard?tab=dimension#ranking`, { waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(new RegExp(`/${locale}/login\\?returnTo=`));
    expect(new URL(page.url()).searchParams.get("returnTo")).toBe("/leaderboard?tab=dimension#ranking");
    await page.locator("#username").fill("ci-user");
    await page.locator("#password").fill("ci-password");
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(`/${locale}/leaderboard?tab=dimension#ranking`);
    await expect(page.getByRole("button", { name: messages.leaderboard.tabByDimension, exact: true })).toBeVisible();
    await page.goBack({ waitUntil: "domcontentloaded" });
    await expect(page).toHaveURL(`/${locale}/forgot-password`);
  });

  test(`${locale}: logo opens Dashboard and Logout returns to Landing`, async ({ page, api }) => {
    await page.setViewportSize({ width: 1920, height: 1024 });
    await page.goto(`/${locale}/learning`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: messages.learning.home.coursesHeading, exact: true })).toBeVisible();
    await page.locator("header").getByRole("link", { name: messages.dashboard.dashboardTab, exact: true }).click();
    await expect(page).toHaveURL(`/${locale}/dashboard`);
    const expandChat = page.getByRole("button", { name: messages.dashboard.wukooExpandChat });
    const closeChat = page.getByRole("button", { name: messages.dashboard.wukooCloseChat });
    await expect(closeChat).toBeHidden();
    await expandChat.click();
    await expect(closeChat).toBeVisible();
    await page.getByRole("button", { name: messages.nav.profile, exact: true }).click();
    await page.getByRole("button", { name: messages.common.logout, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/${locale}/?$`));
    await expect(page.getByRole("link", { name: messages.common.login, exact: true })).toBeVisible();
    expect(api.logoutCalls).toBe(1);
    await page.reload({ waitUntil: "domcontentloaded" });
    await expect(page.getByRole("link", { name: messages.common.login, exact: true })).toBeVisible();
    await page.getByRole("link", { name: messages.common.login, exact: true }).click();
    await page.locator("#username").fill("ci-user");
    await page.locator("#password").fill("ci-password");
    await page.locator('button[type="submit"]').click();
    await expect(page).toHaveURL(`/${locale}/dashboard`);
    await expect(expandChat).toBeVisible();
    await expect(closeChat).toBeHidden();
  });
}

test("a legacy long username keeps the profile heading centered and Edit in view", async ({ page, api }) => {
  api.username = "m".repeat(50);
  await page.goto("/en/learning", { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: en.nav.profile, exact: true }).click();

  const dialog = page.getByRole("dialog", { name: en.profile.title });
  const username = dialog.getByTitle(api.username);
  const avatar = dialog.getByRole("button", { name: en.profile.changeAvatar });
  const edit = dialog.getByRole("button", { name: en.profile.editProfile });
  await expect(edit).toBeInViewport({ ratio: 1 });
  await expect(username).toBeVisible();
  const headingBox = (await username.boundingBox())!;
  const avatarBox = (await avatar.boundingBox())!;
  expect(Math.abs(headingBox.x + headingBox.width / 2 - (avatarBox.x + avatarBox.width / 2))).toBeLessThanOrEqual(1);
  expect(await username.evaluate((element) => {
    const scrollArea = element.closest(".overflow-y-auto")!;
    return scrollArea.scrollWidth - scrollArea.clientWidth;
  })).toBe(0);

  await edit.click();
  const input = dialog.getByPlaceholder(en.profile.usernamePlaceholder);
  await expect(input).toHaveValue(api.username);
  await expect(input).toHaveAttribute("maxlength", "32");
});

test("login does not follow an external return address", async ({ page, api }) => {
  api.signedIn = false;
  await page.goto("/en/login?returnTo=%2F%2Foutside.example.test", { waitUntil: "domcontentloaded" });
  await page.locator("#username").fill("ci-user");
  await page.locator("#password").fill("ci-password");
  await page.locator('button[type="submit"]').click();
  await expect(page).toHaveURL("/en/dashboard");
});

test("login controls wait for hydration before accepting input", async ({ page, api }) => {
  api.signedIn = false;
  let releaseScripts!: () => void;
  const scriptsReady = new Promise<void>((resolve) => { releaseScripts = resolve; });
  await page.route(/\/_next\/static\/.*\.js(?:\?.*)?$/, async (route) => {
    await scriptsReady;
    await route.continue();
  });
  try {
    await page.goto("/en/login?returnTo=%2F%2Foutside.example.test", { waitUntil: "commit" });
    await expect(page.locator("#username")).toBeDisabled();
    await expect(page.locator("#password")).toBeDisabled();
    await expect(page.locator('button[type="submit"]')).toBeDisabled();
  } finally {
    releaseScripts();
  }
  await page.locator("#username").fill("ci-user");
  await page.locator("#password").fill("ci-password");
  await expect(page.locator("#username")).toHaveValue("ci-user");
  const loginRequest = page.waitForRequest((request) =>
    new URL(request.url()).pathname === "/api/auth/login" && request.method() === "POST");
  await page.locator('button[type="submit"]').click();
  expect((await loginRequest).postData()).toContain("ci-user");
  await expect(page).toHaveURL("/en/dashboard");
});

test("registration and password recovery retain the original destination", async ({ page, api }) => {
  api.signedIn = false;
  const returnTo = "/braingames/fogchess?category=memory";
  await page.goto(`/en/login?returnTo=${encodeURIComponent(returnTo)}`, { waitUntil: "domcontentloaded" });
  await page.getByRole("button", { name: en.login.registerLink, exact: true }).click();
  await expect(page).toHaveURL(/\/en\/register\?returnTo=/);
  expect(new URL(page.url()).searchParams.get("returnTo")).toBe(returnTo);
  await page.getByRole("button", { name: en.register.loginLink, exact: true }).click();
  await page.getByRole("button", { name: en.login.forgotPassword, exact: true }).click();
  await expect(page).toHaveURL(/\/en\/forgot-password\?returnTo=/);
  expect(new URL(page.url()).searchParams.get("returnTo")).toBe(returnTo);
});

test("the authenticated Landing redirect does not trap browser Back", async ({ page, waitForPageRequests }) => {
  await page.goto("/en/forgot-password", { waitUntil: "domcontentloaded" });
  await page.goto("/en", { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL("/en/dashboard");
  await expect(page.locator("main")).toBeVisible();
  // Avoid interrupting route prefetches without waiting for long-lived connections.
  await waitForPageRequests();
  await page.goBack({ waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL("/en/forgot-password");
});
