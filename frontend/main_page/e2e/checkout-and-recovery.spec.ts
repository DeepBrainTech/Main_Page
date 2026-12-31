import { test, expect } from "./fixtures";
import en from "../language/en.json";
import zh from "../language/zh.json";

for (const [locale, messages] of [["en", en], ["zh", zh]] as const) {
  test(`${locale}: checkout prevents duplicate clicks and recovers after failure`, async ({ page }) => {
    const requests: unknown[] = [];
    let release!: () => void;
    const pending = new Promise<void>(resolve => { release = resolve; });
    await page.route("**/api/billing/*-checkout-session", async route => {
      const request = route.request();
      requests.push([new URL(request.url()).pathname, request.postDataJSON()]);
      await pending;
      await route.fulfill({ status: 503, json: { detail: "stripe_not_configured" } });
    });
    await page.goto(`/${locale}/shop`, { waitUntil: "domcontentloaded" });
    const products = page.locator("main article");
    await expect(products).toHaveCount(Object.keys(messages.shop.products).length);
    await expect(products.first().getByText(messages.shop.firstBonus)).toBeVisible();
    await expect(products.nth(1).getByText(messages.shop.annualBonus)).toBeVisible();
    await expect(products.first().getByText("+20", { exact: true })).toBeVisible();
    const firstTitle = locale === "en" ? "120 Diamonds" : "120 钻石";
    await expect(products.first().getByRole("heading")).toHaveText(firstTitle);
    await expect(products.first().locator("p")).toContainText("100 +20");
    await expect(page.locator("main strong").filter({ hasText: "20%" })).toBeVisible();
    await expect(products.nth(2)).not.toContainText(messages.shop.firstBonus);
    await expect(products.last()).not.toContainText(messages.shop.annualBonus);
    const purchase = (title: string) => products.filter({
      has: page.getByRole("heading", { name: title, exact: true }),
    }).getByRole("button");
    const diamond = purchase(firstTitle);
    const coin = purchase(messages.shop.products.coins7000.title);
    await diamond.click();
    try {
      await expect(diamond).toBeDisabled();
      await expect(coin).toBeDisabled();
    } finally {
      release();
    }
    await expect(page.getByRole("alert").filter({ hasText: messages.shop.errors.stripeNotConfigured })).toBeVisible();
    await expect(coin).toBeEnabled();
    await coin.click();
    await expect(coin).toBeEnabled();
    expect(requests).toEqual([
      ["/api/billing/diamond-checkout-session", { bundle_id: "diamonds100", locale }],
      ["/api/billing/coin-checkout-session", { bundle_id: "coins7000", locale }],
    ]);
  });

  test(`${locale}: successful return refreshes a delayed diamond bonus without changing other tiers`, async ({ page }) => {
    let fulfilled = false;
    await page.route("**/api/billing/shop-products", route => route.fulfill({ json: { data: {
      diamonds: [
        { bundle_id: "diamonds100", price_cents: 99, bonus_type: fulfilled ? null : "first_purchase",
          bonus_amount: fulfilled ? 0 : 20, total_amount: fulfilled ? 100 : 120 },
        { bundle_id: "diamonds210", price_cents: 199, bonus_type: "annual", bonus_amount: 40, total_amount: 250 },
      ], coins: [],
    } } }));
    await page.goto(`/${locale}/shop?checkout=success`, { waitUntil: "domcontentloaded" });
    const cards = page.locator("main article");
    await expect(cards.first()).toContainText(messages.shop.firstBonus);
    fulfilled = true;
    await expect(cards.first()).not.toContainText(messages.shop.firstBonus);
    await expect(cards.first().getByRole("heading")).toHaveText(messages.shop.products.diamonds100.title);
    await expect(cards.first().getByRole("button")).toBeEnabled();
    await expect(cards.nth(1)).toContainText(messages.shop.annualBonus);
  });

  test(`${locale}: checkout return messages and responsive product controls`, async ({ page }) => {
    for (const result of ["canceled", "success"] as const) {
      await page.goto(`/${locale}/shop?checkout=${result}`, { waitUntil: "domcontentloaded" });
      await expect(page.getByText(result === "success" ? messages.shop.checkoutSuccess : messages.shop.checkoutCanceled,
        { exact: true })).toBeVisible();
      await expect(page).toHaveURL(`/${locale}/shop`);
    }
    for (const width of [375, 768, 1280, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      const buttons = page.locator("main article button");
      await expect(buttons).toHaveCount(Object.keys(messages.shop.products).length);
      await expect.poll(() => buttons.evaluateAll(nodes => nodes.every(button => {
        const rect = button.getBoundingClientRect();
        return rect.width > 0 && rect.left >= -1 && rect.right <= innerWidth + 1 &&
          button.scrollWidth <= button.clientWidth + 1;
      })), { message: `Product controls must fit at ${width}px` }).toBe(true);
    }
  });
}

for (const failure of [401, 429, 500, "offline"] as const) {
  test(`login recovers from ${failure} without losing the destination`, async ({ page, api }) => {
    api.signedIn = false;
    await page.goto("/en/login?returnTo=/leaderboard", { waitUntil: "domcontentloaded" });
    await page.route("**/api/auth/login", route => failure === "offline"
      ? route.abort("failed")
      : route.fulfill({ status: failure, json: { detail: "AUTH_INVALID_CREDENTIALS" } }), { times: 1 });
    const username = page.locator("#username");
    const submit = page.locator('button[type="submit"]');
    await username.fill("ci-user");
    await page.locator("#password").fill("ci-password");
    await submit.click();
    await expect(page.locator("form [role=alert]")).toBeVisible();
    await expect(username).toHaveValue("ci-user");
    await expect(submit).toBeEnabled();
    expect(api.signedIn).toBe(false);
    await submit.click();
    await expect(page).toHaveURL("/en/leaderboard");
  });
}
