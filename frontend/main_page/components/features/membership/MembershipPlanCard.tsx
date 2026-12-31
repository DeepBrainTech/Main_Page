import Image from "next/image";
import { Link } from "@/lib/i18n-navigation";
import type { MouseEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { MembershipPlan, MembershipPlansProps } from "@/types/membership";
import { formatMembershipPeriodDate, getPaidPlanChangeTiming } from "@/lib/membershipPlans";
import { type PlanConfig } from "./membershipPlansConfig";

type Props = Omit<MembershipPlansProps, "className" | "notice" | "onBillingIntervalChange"> & {
  plan: PlanConfig;
  onCancelPlan: (plan: Exclude<MembershipPlan, "free">) => void;
};

export default function MembershipPlanCard({
  plan, onCancelPlan,
  variant = "account",
  currentPlan,
  currentBillingInterval,
  billingInterval,
  onSubscribe,
  onManageBilling,
  onPlanAction,
  onCancelScheduledPlanChange,
  hasStripeSubscription,
  portalEnabled,
  checkoutEnabled,
  redirecting = false,
  membershipPeriodEndIso = null,
  subscriptionCancelAtPeriodEnd = null,
  pendingPlan = null,
  pendingBillingInterval = null,
  pendingEffectiveAtIso = null,
  trialEligible = false,
  subscriptionStatus = null,
  trialEndAtIso = null,
}: Props) {
  const locale = useLocale();
  const t = useTranslations("membership");
  const c = useTranslations("membership.card");
  const key = plan.key;
  const featured = key === "premium";
  const isLanding = variant === "landing";
  const periodKey = billingInterval === "annual" ? "perYear" : "perMonth";

  const isCanceledAtPeriodEnd = subscriptionCancelAtPeriodEnd === true;
  const pendingDateLabel = pendingEffectiveAtIso ? formatMembershipPeriodDate(pendingEffectiveAtIso, locale) : "";
  const hasScheduledPlanChange = Boolean(pendingPlan && pendingBillingInterval && pendingDateLabel);
  const isCurrent =
    !isLanding &&
    currentPlan === plan.key &&
    (key === "free" || currentBillingInterval === billingInterval);
  const periodDateLabel = membershipPeriodEndIso ? formatMembershipPeriodDate(membershipPeriodEndIso, locale) : "";
  let buttonLabel: string;
  let buttonDisabled = redirecting;
  let handleClick: (event: MouseEvent<HTMLButtonElement>) => void = () => {};
  const pendingMatches =
    pendingPlan === plan.key && pendingBillingInterval === billingInterval && Boolean(pendingDateLabel);
  const isPaidPlan = key !== "free";
  const isTrialingCurrentPlan =
    isCurrent && subscriptionStatus === "trialing" && isPaidPlan;
  const trialEndDateLabel = trialEndAtIso ? formatMembershipPeriodDate(trialEndAtIso, locale) : "";
  const showCurrentStatusRow =
    isCurrent &&
    isPaidPlan &&
    Boolean(periodDateLabel || trialEndDateLabel || isCanceledAtPeriodEnd || hasScheduledPlanChange);
  const showPendingStatusRow = pendingMatches;
  const showStatusRow = !isLanding && (showCurrentStatusRow || showPendingStatusRow);
  const paidPlanChangeTiming = isPaidPlan
    ? getPaidPlanChangeTiming(currentPlan, currentBillingInterval, key, billingInterval)
    : "scheduled";
  if (isLanding) {
    buttonLabel = key === "free" ? c("start") : c("choose", { plan: t(`plans.${key}`) });
  } else if (hasStripeSubscription) {
    if (key === "free") {
      buttonLabel = t("freePlan");
      buttonDisabled = true;
    } else if (isCurrent) {
      if (isCanceledAtPeriodEnd) {
        buttonLabel = t("resumeInPortal");
        buttonDisabled = buttonDisabled || !portalEnabled;
        handleClick = () => void onManageBilling();
      } else {
        buttonLabel = hasScheduledPlanChange ? t("cancelAllRenewal") : t("cancelInPortal");
        buttonDisabled = buttonDisabled || !portalEnabled;
        handleClick = (event) => {
          event.currentTarget.focus({ preventScroll: true });
          onCancelPlan(key);
        };
      }
    } else if (pendingMatches) {
      buttonLabel = t("cancelScheduledPlanChange");
      handleClick = () => void onCancelScheduledPlanChange();
    } else {
      buttonLabel = t(paidPlanChangeTiming === "immediate" ? "changeNow" : "scheduleChange", {
        plan: t(`plans.${plan.key}`),
      });
      handleClick = () => void onPlanAction(key);
    }
  } else if (key === "free") {
    buttonLabel = isCurrent ? t("currentPlan") : t("freePlan");
    buttonDisabled = true;
  } else {
    buttonLabel = trialEligible
      ? t("startFreeTrial")
      : billingInterval === "annual"
        ? t("switchPlanAnnual", { plan: t(`plans.${plan.key}`) })
        : t("switchPlan", { plan: t(`plans.${plan.key}`) });
    buttonDisabled = buttonDisabled || !checkoutEnabled;
    handleClick = () => void onSubscribe(key);
  }

  const divider = featured ? "border-white/25" : "border-[#045e96]/20";
  const muted = featured ? "text-white" : "text-[#106faa]";
  const button = "flex min-h-12 w-full items-center justify-center rounded-full bg-[#edf4fc] px-3 py-2 text-center font-semibold text-[#045e96] hover:bg-sky-100 disabled:cursor-default disabled:text-[#526e83]";
  const aiUsage = plan.aiMultiplierVsPlus === null
    ? c("limitedAI")
    : plan.aiMultiplierVsPlus === 1
      ? c("higherAI")
      : c("ai", { count: plan.aiMultiplierVsPlus });
  const stats = [
    { label: c("diamonds"), value: plan.diamonds, icon: "diamond" },
    { label: c("coins"), value: plan.coins.toLocaleString(locale), icon: featured || key === "elite" ? "coin-paid" : `coin-${key}` },
    { label: c("bonus"), value: `+ ${plan.bonus}%` },
    { label: c("flowers"), value: plan.flowers, icon: "flower" },
  ];

  return (
    <article
      aria-label={t(`plans.${key}`)}
      className={`flex min-h-[668px] w-full min-w-0 max-w-[400px] flex-col rounded-3xl border border-[#e0ecf5] p-6
        @[540px]:w-[calc((100%-20px)/2)] @[820px]:w-[calc((100%-40px)/3)] @[1340px]:w-[calc((100%-80px)/5)]
        ${featured ? "bg-linear-to-r from-[#106faa] to-[#0075ff] text-white" : "bg-white text-[#045e96]"}`}
    >
      <div className="flex flex-wrap items-center gap-2">
        <h2 className={`text-xl leading-[25px] font-semibold ${featured ? "" : "text-[#002c42]"}`}>
          {t(`plans.${key}`)}
        </h2>
        {featured && (
          <span className="flex items-center gap-1 rounded-full bg-white/20 px-2.5 py-1 text-[11px] leading-[14px] font-semibold">
            <Image src="/membership/plan-star.svg" alt="" width={12} height={11} />
            {t("bestValue")}
          </span>
        )}
      </div>
      <p className={`mt-1 text-sm leading-[18px] ${muted}`}>{c(`tagline.${key}`)}</p>
      <div className={`mt-1 flex min-h-[100px] flex-col justify-center border-b ${divider}`}>
        <p className="flex items-end gap-1">
          <strong className="text-[32px] leading-10">${plan[billingInterval]}</strong>
          <span className={`leading-7 ${muted}`}>{t(periodKey)}</span>
        </p>
        {key !== "free" && (billingInterval === "annual" ? (
          <div className={`text-sm leading-5 ${muted}`}>
            <p>${plan.perMonth}{t("perMonth")}</p>
            <s>${plan.regularAnnual}{t("perYear")}</s> · {c("save")}
          </div>
        ) : (
          <p className={`text-sm ${muted}`}>{c("daily", { price: plan.perDay })}</p>
        ))}
      </div>
      <dl className={`flex flex-col gap-2 border-b py-5 ${divider}`}>
        {stats.map(({ label, value, icon }) => (
          <div key={label} className="flex items-center justify-between gap-1 leading-[21px]">
            <dt className={`text-sm ${muted}`}>{label}</dt>
            <dd className="flex items-center gap-2 font-medium whitespace-nowrap">
              {icon && <Image src={`/membership/plan-${icon}.svg`} alt="" width={16} height={16} />}
              {value}
            </dd>
          </div>
        ))}
      </dl>
      <ul className={`list-disc space-y-2 py-4 pl-5 text-sm leading-[18px] ${muted}`}>
        <li>{c(`courses.${plan.courses}`)}</li>
        {key !== "free" && (
          <>
            <li>{c("badge")}</li>
            <li>{c(key === "elite" ? "eliteOutfit" : "outfit")}</li>
            <li>{c("reviews", { count: plan.reviews })}</li>
          </>
        )}
        <li>{aiUsage}</li>
      </ul>
      <div className={`mt-auto space-y-2 border-t pt-6 text-center ${divider}`}>
        {showStatusRow ? (
          <div className="text-center font-['Outfit'] text-base font-normal leading-6">
            {showPendingStatusRow ? (
              <span>{t("planStartsOn", { date: pendingDateLabel })}</span>
            ) : periodDateLabel ? (
              isTrialingCurrentPlan && trialEndDateLabel ? (
                <span>{t("trialEndsOn", { date: trialEndDateLabel })}</span>
              ) : isCanceledAtPeriodEnd || hasScheduledPlanChange ? (
                <span>{t("planExpiresOn", { date: periodDateLabel })}</span>
              ) : (
                <span>{t("planRenewOn", { date: periodDateLabel })}</span>
              )
            ) : null}
            {isCanceledAtPeriodEnd ? (
              <p className="mt-1.5 px-1 font-app-body text-xs font-normal leading-5">
                {t("portalCancelHint")}
              </p>
            ) : null}
          </div>
        ) : null}
        {isCurrent && key !== "free" && <p role="status">{t("currentPlan")}</p>}
        {isLanding ? (
          <Link className={button} href={key === "free" ? "/register" : "/membership"}>{buttonLabel}</Link>
        ) : (
          <button type="button" className={button} onClick={handleClick} disabled={buttonDisabled}>
            {buttonLabel}
          </button>
        )}
      </div>
    </article>
  );
}
