import { expect, test } from "./fixtures";
import en from "../language/en.json";
import zh from "../language/zh.json";

for (const [locale, messages] of [["en", en], ["zh", zh]] as const) {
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
