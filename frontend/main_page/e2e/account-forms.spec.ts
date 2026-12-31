import { expect, openLandingPage, test } from "./fixtures";
import type { Locator } from "@playwright/test";
import en from "../language/en.json";
import zh from "../language/zh.json";

for (const [locale, messages] of [["en", en], ["zh", zh]] as const) {
  async function expectPlanLimits(cards: Locator) {
    const { limitedAI, higherAI, ai } = messages.membership.card;
    const usage = { Free: limitedAI, Plus: higherAI, Pro: 2, Premium: 3, Elite: 5 };
    for (const [name, value] of Object.entries(usage)) {
      await expect(cards.getByRole("article", { name, exact: true })).toContainText(
        typeof value === "number" ? ai.replace("{count}", String(value)) : value,
      );
    }
    const reviewLimits = { Plus: 2, Pro: 3, Premium: 5, Elite: 10 };
    for (const [name, count] of Object.entries(reviewLimits)) {
      await expect(cards.getByRole("article", { name, exact: true })).toContainText(
        messages.membership.card.reviews.replace("{count}", String(count)),
      );
    }
  }

  test(`${locale}: pricing shows five plans and switches billing periods`, async ({ api, page }) => {
    api.signedIn = false;
    await openLandingPage(page, `/${locale}`);
    const plans = page.locator("#plans");
    const cards = plans.getByRole("article");
    await expect(cards).toHaveCount(5);
    await expectPlanLimits(plans);
    await expect(cards.locator("h2")).toHaveText(["Free", "Plus", "Pro", "Premium", "Elite"]);
    await expect(cards.locator("strong")).toHaveText(["$0", "$59.99", "$79.99", "$99.99", "$149.99"]);
    await plans.getByRole("tab", { name: messages.membership.billingMonthly }).click();
    await expect(cards.locator("strong")).toHaveText(["$0", "$5.99", "$7.99", "$9.99", "$14.99"]);
    await expect(cards.nth(2).getByRole("link")).toHaveAttribute("href", `/${locale}/membership`);
    await expect(cards.nth(4).getByRole("link")).toHaveAttribute("href", `/${locale}/membership`);
    const { diamonds, coins, bonus, flowers } = messages.membership.card;
    for (const card of await cards.all()) {
      await expect(card.locator("dt")).toHaveText([diamonds, coins, bonus, flowers]);
    }
    await expect(cards.nth(3).locator("dd")).toHaveText(["20", "10,000", "+ 15%", "35"]);
    for (const width of [1920, 820, 375]) {
      await page.setViewportSize({ width, height: 900 });
      const layout = await cards.evaluateAll(nodes => nodes.map(node => ({
        top: node.getBoundingClientRect().top, fits: node.scrollWidth <= node.clientWidth,
      })));
      expect(layout.every(card => card.fits)).toBe(true);
      expect(layout.filter(card => card.top === layout[0].top)).toHaveLength(width === 1920 ? 5 : width === 820 ? 2 : 1);
    }
  });

  test(`${locale}: registration clears an unavailable username after correction`, async ({ api, page }) => {
    api.signedIn = false;
    await page.route("**/api/auth/check-availability?*", route => {
      const username = new URL(route.request().url()).searchParams.get("username");
      return route.fulfill({ json: { data: { username_available: username !== "taken" } } });
    });
    await page.goto(`/${locale}/register`);
    const username = page.locator("#username");
    await username.fill("taken");
    const error = page.getByText(messages.auth.AUTH_USERNAME_EXISTS, { exact: true });
    await expect(error).toBeVisible();
    const checked = page.waitForResponse("**/api/auth/check-availability?username=available");
    await username.fill("available");
    await checked;
    await expect(error).toBeHidden();
    await expect(page.locator("#verificationCode")).toHaveAttribute("autocomplete", "one-time-code");
  });

  test(`${locale}: Pro and Elite checkout use the selected billing period`, async ({ page }) => {
    await page.route("**/api/billing/status", route => route.fulfill({ json: { data: {
      checkout_enabled: true, has_stripe_subscription: false,
    } } }));
    await page.route("**/api/billing/checkout-session", route => route.fulfill({
      status: 503, json: { detail: "stripe_not_configured" },
    }));
    await page.goto(`/${locale}/membership`);
    for (const [name, interval] of [["Pro", "monthly"], ["Elite", "annual"]] as const) {
      await page.getByRole("tab").nth(interval === "monthly" ? 0 : 1).click();
      const request = page.waitForRequest("**/api/billing/checkout-session");
      await page.getByRole("article", { name, exact: true }).getByRole("button").click();
      expect((await request).postDataJSON()).toEqual({ plan: name.toLowerCase(), billing_interval: interval, locale });
    }
  });

  test(`${locale}: subscription cancellation can be dismissed without opening Stripe`, async ({ page }) => {
    await page.route("**/api/auth/me", route => route.fulfill({ json: {
      id: 1, username: "Member", email: "member@example.test", date_of_birth: "2000-01-01",
      country: "US", membership_plan: "plus", membership_billing_interval: "monthly",
      stripe_subscription_id: "sub_fixture",
    } }));
    await page.route("**/api/billing/status", route => route.fulfill({ json: { data: {
      portal_enabled: true, checkout_enabled: true, has_stripe_subscription: true, subscription_status: "active",
    } } }));
    await page.goto(`/${locale}/membership`);
    await expectPlanLimits(page.locator("body"));
    const heading = page.getByRole("heading", { name: messages.membership.title, level: 1 });
    await expect(heading).toHaveCSS("background-clip", "text");
    await expect(page.getByText(messages.membership.subtitle, { exact: true })).toHaveCSS("color", "rgb(16, 111, 170)");
    const toggle = page.getByRole("tablist", { name: messages.membership.billingToggleAria });
    await expect(toggle.getByRole("tab")).toHaveText([messages.membership.billingMonthly, messages.membership.billingAnnually]);
    await expect(toggle.getByRole("tab").first()).toHaveAttribute("aria-selected", "true");
    await expect(toggle).toHaveCSS("height", "52px");
    if (page.viewportSize()!.width >= 1024) {
      await expect(heading).toHaveCSS("font-size", "48px");
      await expect(toggle).toHaveCSS("width", "489px");
    }
    const cancel = page.getByRole("button", { name: messages.membership.cancelInPortal, exact: true });
    await cancel.click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.locator("[data-modal-autofocus]").click();
    await expect(dialog).toBeHidden();
    await expect(cancel).toBeFocused();
    const annual = page.getByRole("tab", { name: messages.membership.billingAnnually });
    await annual.click();
    await expect(annual).toHaveAttribute("aria-selected", "true");
    await expect(cancel).toBeHidden();
  });
}
