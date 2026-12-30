import { useCallback, useEffect, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { MembershipBillingInterval, MembershipPlan } from "@/types/membership";
import {
  cancelScheduledStripeSubscriptionChange,
  changeStripeSubscription,
  createStripeBillingPortalSession,
  createStripeCheckoutSession,
  createStripePaymentMethodSetup,
  fetchAuthMeMembership,
  fetchBillingStatus,
  membershipErrorKeyFromDetail,
  previewStripeSubscriptionChange,
  type StripeSubscriptionChangePreview,
  updateStripeSubscriptionPaymentMethod,
} from "@/services/userApi";

type MembershipErrorKey =
  | "loadFailed"
  | "checkoutFailed"
  | "portalFailed"
  | "portalUnavailable"
  | "portalNotAvailable"
  | "stripeNotConfigured"
  | "alreadySubscribed"
  | "saveFailed"
  | "stripeChangeFailed"
  | "subscriptionNoChange"
  | "planSwitchNeedResume"
  | "generic";

import { stripePromise } from "@/services/stripeClient";

export function useMembership() {
  const locale = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const t = useTranslations("membership");

  const [currentPlan, setCurrentPlan] = useState<MembershipPlan>("free");
  const [currentBillingInterval, setCurrentBillingInterval] = useState<MembershipBillingInterval | null>(null);
  const [billingInterval, setBillingInterval] = useState<MembershipBillingInterval>("monthly");
  const [loadError, setLoadError] = useState<MembershipErrorKey | null>(null);
  const [successMessage, setSuccessMessage] = useState<
    | "checkoutSuccess"
    | "checkoutTrialSuccess"
    | "portalReturn"
    | "planChangeUpdated"
    | "planChangeScheduled"
    | "planChangeScheduleCanceled"
    | null
  >(null);
  const [checkoutEnabled, setCheckoutEnabled] = useState(false);
  const [portalEnabled, setPortalEnabled] = useState(false);
  const [hasStripeSubscription, setHasStripeSubscription] = useState(false);
  const [membershipPeriodEndIso, setMembershipPeriodEndIso] = useState<string | null>(null);
  const [subscriptionCancelAtPeriodEnd, setSubscriptionCancelAtPeriodEnd] = useState<boolean | null>(null);
  const [pendingPlan, setPendingPlan] = useState<"plus" | "premium" | null>(null);
  const [pendingBillingInterval, setPendingBillingInterval] = useState<MembershipBillingInterval | null>(null);
  const [pendingEffectiveAtIso, setPendingEffectiveAtIso] = useState<string | null>(null);
  const [trialEligible, setTrialEligible] = useState(false);
  const [subscriptionStatus, setSubscriptionStatus] = useState<"trialing" | "active" | "past_due" | null>(null);
  const [trialEndAtIso, setTrialEndAtIso] = useState<string | null>(null);
  const [redirecting, setRedirecting] = useState(false);
  const [changePreview, setChangePreview] = useState<StripeSubscriptionChangePreview | null>(null);
  const [confirmingChange, setConfirmingChange] = useState(false);
  const [paymentSetupClientSecret, setPaymentSetupClientSecret] = useState<string | null>(null);
  const [updatingPaymentMethod, setUpdatingPaymentMethod] = useState(false);
  const [paymentMethodError, setPaymentMethodError] = useState<string | null>(null);

  const loadAll = useCallback(async (): Promise<"trialing" | "active" | "past_due" | null> => {
    try {
      // Billing status may synchronize membership from Stripe before reading the profile.
      const st = await fetchBillingStatus();
      const m = await fetchAuthMeMembership();
      const p = m.membership_plan;
      if (p === "free" || p === "plus" || p === "premium") {
        setCurrentPlan(p);
      }
      const activeInterval = m.membership_billing_interval === "annual" ? "annual" : "monthly";
      setCurrentBillingInterval(activeInterval);
      setHasStripeSubscription(Boolean(m.stripe_subscription_id));
      setCheckoutEnabled(st.checkout_enabled);
      setPortalEnabled(st.portal_enabled);
      setMembershipPeriodEndIso(m.membership_expires_at);
      setSubscriptionCancelAtPeriodEnd(st.subscription_cancel_at_period_end);
      const nextPlan =
        st.pending_plan ?? (m.membership_pending_plan === "plus" || m.membership_pending_plan === "premium" ? m.membership_pending_plan : null);
      const nextInterval =
        st.pending_billing_interval ??
        (m.membership_pending_billing_interval === "monthly" || m.membership_pending_billing_interval === "annual"
          ? m.membership_pending_billing_interval
          : null);
      setPendingPlan(nextPlan);
      setPendingBillingInterval(nextInterval);
      setPendingEffectiveAtIso(st.pending_effective_at ?? m.membership_pending_effective_at);
      setTrialEligible(st.trial_eligible);
      setSubscriptionStatus(st.subscription_status);
      setTrialEndAtIso(st.trial_end_at);
      // Keep toggle aligned with the *active* subscription so the current plan card matches (pending interval alone is a future state).
      setBillingInterval(activeInterval);
      setLoadError(null);
      window.dispatchEvent(new Event("membership-plan-change"));
      return st.subscription_status;
    } catch {
      setLoadError("loadFailed");
      return null;
    }
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  useEffect(() => {
    const checkout = searchParams.get("checkout");
    const portal = searchParams.get("portal");
    if (checkout === "success") {
      void loadAll().then((status) => {
        setSuccessMessage(status === "trialing" ? "checkoutTrialSuccess" : "checkoutSuccess");
      });
      router.replace(pathname);
    } else if (checkout === "canceled") {
      void loadAll();
      router.replace(pathname);
    } else if (portal === "return") {
      setSuccessMessage("portalReturn");
      void loadAll();
      router.replace(pathname);
    }
  }, [searchParams, loadAll, router, pathname]);

  const openBillingPortal = useCallback(async () => {
    if (!portalEnabled) {
      setLoadError("stripeNotConfigured");
      return;
    }
    setLoadError(null);
    setRedirecting(true);
    try {
      const url = await createStripeBillingPortalSession(locale);
      window.location.href = url;
    } catch (e) {
      const detail = e instanceof Error ? e.message : "request_failed";
      if (process.env.NODE_ENV === "development") {
        console.error("[billing portal]", detail);
      }
      setLoadError(membershipErrorKeyFromDetail(detail) as MembershipErrorKey);
      setRedirecting(false);
    }
  }, [locale, portalEnabled]);

  const handleSubscribe = async (plan: "plus" | "premium") => {
    setLoadError(null);
    setSuccessMessage(null);
    if (!checkoutEnabled) {
      setLoadError("stripeNotConfigured");
      return;
    }
    setRedirecting(true);
    try {
      const url = await createStripeCheckoutSession({
        plan,
        billing_interval: billingInterval,
        locale,
      });
      window.location.href = url;
    } catch (e) {
      const detail = e instanceof Error ? e.message : "request_failed";
      setLoadError(membershipErrorKeyFromDetail(detail) as MembershipErrorKey);
      setRedirecting(false);
    }
  };

  const handlePlanAction = async (plan: MembershipPlan) => {
    if (hasStripeSubscription) {
      if (plan !== "plus" && plan !== "premium") {
        await openBillingPortal();
        return;
      }
      setLoadError(null);
      setSuccessMessage(null);
      setRedirecting(true);
      try {
        const preview = await previewStripeSubscriptionChange({
          plan,
          billing_interval: billingInterval,
          locale,
        });
        setChangePreview(preview);
        setPaymentSetupClientSecret(null);
        setPaymentMethodError(null);
      } catch (e) {
        const detail = e instanceof Error ? e.message : "request_failed";
        const key = membershipErrorKeyFromDetail(detail);
        setLoadError((key === "generic" ? "stripeChangeFailed" : key) as MembershipErrorKey);
      } finally {
        setRedirecting(false);
      }
      return;
    }
    if (plan === "plus" || plan === "premium") {
      await handleSubscribe(plan);
    }
  };

  const handleCancelScheduledPlanChange = async () => {
    setLoadError(null);
    setSuccessMessage(null);
    setRedirecting(true);
    try {
      await cancelScheduledStripeSubscriptionChange();
      await loadAll();
      window.dispatchEvent(new Event("membership-plan-change"));
      setSuccessMessage("planChangeScheduleCanceled");
    } catch (e) {
      const detail = e instanceof Error ? e.message : "request_failed";
      const key = membershipErrorKeyFromDetail(detail);
      setLoadError((key === "generic" ? "stripeChangeFailed" : key) as MembershipErrorKey);
    } finally {
      setRedirecting(false);
    }
  };

  const confirmPlanChange = async () => {
    if (!changePreview) return;
    setLoadError(null);
    setSuccessMessage(null);
    setConfirmingChange(true);
    try {
      const result = await changeStripeSubscription({
        plan: changePreview.plan,
        billing_interval: changePreview.billing_interval,
        locale,
        proration_date: changePreview.proration_date,
      });
      if (result.action === "payment_pending" && result.hosted_invoice_url) {
        window.location.href = result.hosted_invoice_url;
        return;
      }
      setChangePreview(null);
      await loadAll();
      window.dispatchEvent(new Event("membership-plan-change"));
      setSuccessMessage(result.action === "scheduled" ? "planChangeScheduled" : "planChangeUpdated");
    } catch (e) {
      const detail = e instanceof Error ? e.message : "request_failed";
      const key = membershipErrorKeyFromDetail(detail);
      setLoadError((key === "generic" ? "stripeChangeFailed" : key) as MembershipErrorKey);
    } finally {
      setConfirmingChange(false);
    }
  };

  const startEditingPaymentMethod = async () => {
    if (!changePreview) return;
    if (!stripePromise) {
      setPaymentMethodError(t("planChangeStripeJsMissing"));
      return;
    }
    setPaymentMethodError(null);
    setUpdatingPaymentMethod(true);
    try {
      const clientSecret = await createStripePaymentMethodSetup();
      setPaymentSetupClientSecret(clientSecret);
    } catch (e) {
      const detail = e instanceof Error ? e.message : "request_failed";
      const key = membershipErrorKeyFromDetail(detail);
      setPaymentMethodError(t(`errors.${key === "generic" ? "stripeChangeFailed" : key}`));
    } finally {
      setUpdatingPaymentMethod(false);
    }
  };

  const savePaymentMethod = async (paymentMethodId: string) => {
    if (!changePreview) return;
    setPaymentMethodError(null);
    setUpdatingPaymentMethod(true);
    try {
      await updateStripeSubscriptionPaymentMethod(paymentMethodId);
      const preview = await previewStripeSubscriptionChange({
        plan: changePreview.plan,
        billing_interval: changePreview.billing_interval,
        locale,
      });
      setChangePreview(preview);
      setPaymentSetupClientSecret(null);
    } catch (e) {
      const detail = e instanceof Error ? e.message : "request_failed";
      const key = membershipErrorKeyFromDetail(detail);
      setPaymentMethodError(t(`errors.${key === "generic" ? "stripeChangeFailed" : key}`));
      throw e;
    } finally {
      setUpdatingPaymentMethod(false);
    }
  };

  return {
    successMessage,
    loadError,
    plans: {
      currentPlan, currentBillingInterval, billingInterval,
      onBillingIntervalChange: setBillingInterval,
      onSubscribe: handleSubscribe,
      onManageBilling: openBillingPortal,
      onPlanAction: handlePlanAction,
      onCancelScheduledPlanChange: handleCancelScheduledPlanChange,
      hasStripeSubscription, portalEnabled, checkoutEnabled, redirecting,
      membershipPeriodEndIso, subscriptionCancelAtPeriodEnd,
      pendingPlan, pendingBillingInterval, pendingEffectiveAtIso,
      trialEligible, subscriptionStatus, trialEndAtIso,
    },
    dialog: changePreview && {
      changePreview, confirmingChange, paymentSetupClientSecret,
      updatingPaymentMethod, paymentMethodError,
      startEditingPaymentMethod, savePaymentMethod, confirmPlanChange,
      onClose: () => setChangePreview(null),
      onCancelPayment: () => {
        setPaymentSetupClientSecret(null);
        setPaymentMethodError(null);
      },
    },
  };
}
