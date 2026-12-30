import type { ReactNode } from "react";

export type MembershipPlan = "free" | "plus" | "premium";
export type MembershipBillingInterval = "monthly" | "annual";
export type MembershipPlansVariant = "account" | "landing";

export interface MembershipPlansProps {
  variant?: MembershipPlansVariant;
  className?: string;
  currentPlan: MembershipPlan;
  currentBillingInterval: MembershipBillingInterval | null;
  billingInterval: MembershipBillingInterval;
  onBillingIntervalChange: (interval: MembershipBillingInterval) => void;
  onSubscribe: (plan: "plus" | "premium") => void | Promise<void>;
  onManageBilling: () => void | Promise<void>;
  onPlanAction: (plan: MembershipPlan) => void | Promise<void>;
  onCancelScheduledPlanChange: () => void | Promise<void>;
  hasStripeSubscription: boolean;
  portalEnabled: boolean;
  checkoutEnabled: boolean;
  redirecting?: boolean;
  membershipPeriodEndIso?: string | null;
  subscriptionCancelAtPeriodEnd?: boolean | null;
  pendingPlan?: "plus" | "premium" | null;
  pendingBillingInterval?: MembershipBillingInterval | null;
  pendingEffectiveAtIso?: string | null;
  trialEligible?: boolean;
  subscriptionStatus?: "trialing" | "active" | "past_due" | null;
  trialEndAtIso?: string | null;
  notice?: ReactNode;
}
