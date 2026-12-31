import type { MembershipBillingInterval, MembershipPlan } from "@/types/membership";

const planRanks: Record<MembershipPlan, number> = {
  free: 0,
  plus: 1,
  pro: 2,
  premium: 3,
  elite: 4,
};

export function getPaidPlanChangeTiming(
  currentPlan: MembershipPlan,
  currentInterval: MembershipBillingInterval | null,
  targetPlan: MembershipPlan,
  targetInterval: MembershipBillingInterval,
): "no_change" | "immediate" | "scheduled" {
  if (!currentInterval || currentPlan === "free" || targetPlan === "free") return "scheduled";
  if (currentPlan === targetPlan && currentInterval === targetInterval) return "no_change";

  const isPlanDowngrade = planRanks[targetPlan] < planRanks[currentPlan];
  const isIntervalDowngrade = currentInterval === "annual" && targetInterval === "monthly";
  if (isPlanDowngrade || isIntervalDowngrade) return "scheduled";

  const isPlanUpgrade = planRanks[targetPlan] > planRanks[currentPlan];
  const isIntervalUpgrade = currentInterval === "monthly" && targetInterval === "annual";
  if (isPlanUpgrade || isIntervalUpgrade) return "immediate";

  return "scheduled";
}

export function formatMembershipPeriodDate(iso: string, siteLocale: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const intl = siteLocale.startsWith("zh") ? "zh-CN" : "en-US";
  return new Intl.DateTimeFormat(intl, { month: "2-digit", day: "2-digit", year: "numeric" }).format(d);
}
