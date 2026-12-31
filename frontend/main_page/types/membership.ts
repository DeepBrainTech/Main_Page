import type { ReactNode } from "react";

export const paidPlans = ["plus", "pro", "premium", "elite"] as const;
export type PaidPlan = (typeof paidPlans)[number];
export type MembershipPlan = "free" | PaidPlan;

export function isPaidPlan(value: unknown): value is PaidPlan {
  return paidPlans.some(plan => plan === value);
}
export type MembershipBillingInterval = "monthly" | "annual";
export type MembershipPlansVariant = "account" | "landing";

export interface MembershipPlansProps {
  variant?: MembershipPlansVariant;
  className?: string;
  currentPlan: MembershipPlan;
  currentBillingInterval: MembershipBillingInterval | null;
  billingInterval: MembershipBillingInterval;
  onBillingIntervalChange: (interval: MembershipBillingInterval) => void;
  onSubscribe: (plan: PaidPlan) => void | Promise<void>;
  onManageBilling: () => void | Promise<void>;
  onPlanAction: (plan: MembershipPlan) => void | Promise<void>;
  onCancelScheduledPlanChange: () => void | Promise<void>;
  hasStripeSubscription: boolean;
  portalEnabled: boolean;
  checkoutEnabled: boolean;
  redirecting?: boolean;
  membershipPeriodEndIso?: string | null;
  subscriptionCancelAtPeriodEnd?: boolean | null;
  pendingPlan?: PaidPlan | null;
  pendingBillingInterval?: MembershipBillingInterval | null;
  pendingEffectiveAtIso?: string | null;
  trialEligible?: boolean;
  subscriptionStatus?: "trialing" | "active" | "past_due" | null;
  trialEndAtIso?: string | null;
  notice?: ReactNode;
}
