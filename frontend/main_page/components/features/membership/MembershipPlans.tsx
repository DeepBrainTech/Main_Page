"use client";

import Image from "next/image";
import type { MouseEvent, ReactNode } from "react";
import { useId, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import Modal from "@/components/ui/Modal";

export type MembershipPlan = "free" | "plus" | "premium";
export type MembershipBillingInterval = "monthly" | "annual";
export type MembershipPlansVariant = "account" | "landing";

interface MembershipPlansProps {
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

type PlanFeature = {
  titleKey: string;
  descriptionKey?: string;
  enabled: boolean;
  marker?: "check" | "lock" | "notIncluded";
  icon?: "diamond" | "coin";
};

type PlanConfig = {
  key: MembershipPlan;
  bestValue?: boolean;
  features: PlanFeature[];
};

const planConfigs: PlanConfig[] = [
  {
    key: "free",
    features: [
      { titleKey: "features.noDailyDiamonds.title", descriptionKey: "features.noDailyDiamonds.description", enabled: false, marker: "notIncluded" },
      { titleKey: "features.payPerCourse.title", descriptionKey: "features.payPerCourse.description", enabled: true, marker: "lock" },
    ],
  },
  {
    key: "plus",
    features: [
      { titleKey: "features.dailyDiamonds.title", descriptionKey: "features.dailyDiamonds.description", enabled: true, icon: "diamond" },
      { titleKey: "features.paymentCoins.plus", descriptionKey: "features.paymentCoins.description", enabled: true, icon: "coin" },
      { titleKey: "features.payPerCourse.title", descriptionKey: "features.payPerCourse.description", enabled: true, marker: "lock" },
      { titleKey: "features.catchUp.title", descriptionKey: "features.catchUp.description", enabled: true },
    ],
  },
  {
    key: "premium",
    bestValue: true,
    features: [
      { titleKey: "features.premiumRewards.title", descriptionKey: "features.dailyDiamonds.description", enabled: true, icon: "diamond" },
      { titleKey: "features.paymentCoins.premium", descriptionKey: "features.paymentCoins.description", enabled: true, icon: "coin" },
      { titleKey: "features.allContent.title", descriptionKey: "features.allContent.description", enabled: true },
      { titleKey: "features.catchUp.title", descriptionKey: "features.catchUp.description", enabled: true },
    ],
  },
];

const planDisplayPrices: Record<MembershipPlan, { monthly: string; annual: string }> = {
  free: { monthly: "$0", annual: "$0" },
  plus: { monthly: "$4.99", annual: "$49.99" },
  premium: { monthly: "$6.99", annual: "$69.99" },
};

const annualRegularPrices: Record<MembershipPlan, string | null> = {
  free: null,
  plus: "$59.88",
  premium: "$83.88",
};

const planRanks: Record<MembershipPlan, number> = {
  free: 0,
  plus: 1,
  premium: 2,
};

function getPaidPlanChangeTiming(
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

const planStyles = {
  free: {
    card: "border-slate-200 bg-white text-sky-700",
    title: "text-cyan-950",
    price: "text-sky-700",
    subtext: "text-sky-700/75",
    featureTitle: "text-[#045E96]",
    featureDescription: "text-[#106FAA]",
    button: "bg-indigo-50 text-sky-700",
  },
  plus: {
    card: "border-sky-400 bg-[linear-gradient(135deg,#38ACFF_0%,#2D88F3_100%)] text-white shadow-xl shadow-sky-300/35",
    title: "text-white",
    price: "text-white",
    subtext: "text-white/80",
    featureTitle: "text-white",
    featureDescription: "text-white/80",
    button: "bg-white text-[#2D88F3] shadow-lg shadow-sky-800/20",
  },
  premium: {
    card: "border-sky-700 bg-[linear-gradient(135deg,#106FAA_0%,#0075FF_100%)] text-white shadow-xl shadow-sky-700/25",
    title: "text-white",
    price: "text-white",
    subtext: "text-white/80",
    featureTitle: "text-white",
    featureDescription: "text-white/80",
    button: "bg-white text-[#0373D3] shadow-lg shadow-sky-950/20",
  },
};

const landingPlanStyles = {
  free: {
    card: "border-[#e0ecf5] bg-white text-[#045e96]",
    title: "text-[#002c42]",
    price: "text-[#045e96]",
    subtext: "text-[#106faa]",
    featureTitle: "text-[#045e96]",
    featureDescription: "text-[#106faa]",
    button: "bg-indigo-50 text-sky-700",
  },
  plus: {
    card: "border-transparent bg-[linear-gradient(127deg,#38acff_0%,#2d88f3_100%)] text-white",
    title: "text-white",
    price: "text-white",
    subtext: "text-white/90",
    featureTitle: "text-white",
    featureDescription: "text-white/80",
    button: "bg-white text-[#2d88f3]",
  },
  premium: {
    card: "border-transparent bg-[linear-gradient(127deg,#106faa_0%,#0075ff_100%)] text-white",
    title: "text-white",
    price: "text-white",
    subtext: "text-white/90",
    featureTitle: "text-white",
    featureDescription: "text-white/80",
    button: "bg-white text-[#0373d3]",
  },
};

function formatMembershipPeriodDate(iso: string, siteLocale: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const intl = siteLocale.startsWith("zh") ? "zh-CN" : "en-US";
  return new Intl.DateTimeFormat(intl, { month: "2-digit", day: "2-digit", year: "numeric" }).format(d);
}

function CancelDialogWarningIcon() {
  return (
    <div className="inline-flex size-16 items-center justify-center rounded-full bg-yellow-50">
      <Image src="/membership/attention.svg" alt="" width={32} height={32} className="h-8 w-8 shrink-0" />
    </div>
  );
}

function CancelDialogCloseGlyph() {
  return (
    <svg className="size-4" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden>
      <path d="M4 4l8 8M12 4L4 12" stroke="currentColor" strokeWidth="1.33" strokeLinecap="round" />
    </svg>
  );
}

function CancelDialogLoseRowGlyph() {
  return (
    <span className="flex size-4 shrink-0 items-center justify-center text-red-500" aria-hidden>
      <svg className="size-3.5" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M4 4l8 8M12 4L4 12" stroke="currentColor" strokeWidth="1.33" strokeLinecap="round" />
      </svg>
    </span>
  );
}

export default function MembershipPlans({
  variant = "account",
  className = "",
  currentPlan,
  currentBillingInterval,
  billingInterval,
  onBillingIntervalChange,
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
  notice = null,
}: MembershipPlansProps) {
  const locale = useLocale();
  const t = useTranslations("membership");
  const tLanding = useTranslations("figmaHome");
  const tCommon = useTranslations("common");
  const isLanding = variant === "landing";
  const periodKey = billingInterval === "annual" ? "perYear" : "perMonth";

  const isCanceledAtPeriodEnd = subscriptionCancelAtPeriodEnd === true;
  const pendingDateLabel = pendingEffectiveAtIso ? formatMembershipPeriodDate(pendingEffectiveAtIso, locale) : "";
  const hasScheduledPlanChange = Boolean(pendingPlan && pendingBillingInterval && pendingDateLabel);
  const [cancelDialogPlan, setCancelDialogPlan] = useState<Extract<MembershipPlan, "plus" | "premium"> | null>(null);
  const cancelDialogTitleId = useId();
  const cancelDialogDescriptionId = useId();

  const cancelLoseKeys =
    cancelDialogPlan === "premium"
      ? (["losePremium1", "losePremium2", "losePremium3"] as const)
      : cancelDialogPlan === "plus"
        ? (["losePlus1", "losePlus2"] as const)
        : ([] as const);

  return (
    <section
      className={`${
        isLanding ? "w-full max-w-none px-0 py-0" : "mx-auto w-full max-w-6xl px-1 py-6 sm:px-3 lg:py-10"
      } ${className}`}
    >
      <div className={`mx-auto text-center ${isLanding ? "mb-8 max-w-4xl sm:mb-10" : "mb-7 max-w-2xl sm:mb-9"}`}>
        <h1
          className={
            isLanding
              ? "font-figma-heading text-[clamp(2rem,2.5vw,3rem)] font-bold leading-[1.25] text-black"
              : "font-app-body text-3xl font-bold leading-tight text-[#0070C8] sm:text-4xl lg:text-5xl"
          }
        >
          {isLanding ? tLanding("pricingTitle") : t("title")}
        </h1>
        <p
          className={
            isLanding
              ? "mt-3 font-app-body text-[clamp(1rem,1.25vw,1.5rem)] font-normal leading-normal text-black"
              : "mt-2 font-app-body text-sm font-normal leading-6 text-sky-700 sm:text-lg"
          }
        >
          {isLanding ? tLanding("pricingSubtitle") : t("subtitle")}
        </p>
      </div>

      {!isLanding && notice ? <div className="mb-5">{notice}</div> : null}

      <div className={`${isLanding ? "mb-10" : "mb-8"} flex flex-col items-center gap-1.5 px-2`}>
        <div
          className={`flex w-full items-center gap-0 border border-white/60 bg-[#f4f8fb]/90 p-1 backdrop-blur-[10px] ${
            isLanding
              ? "h-[3.75rem] max-w-[37.5rem] rounded-[1.2rem]"
              : "h-12 max-w-[489px] rounded-2xl border-slate-300/40 bg-white/55 shadow-sm"
          }`}
          role="tablist"
          aria-label={t("billingToggleAria")}
        >
          <button
            type="button"
            role="tab"
            aria-selected={billingInterval === "monthly"}
            disabled={redirecting}
            className={`flex min-w-0 flex-1 items-center justify-center font-app-body text-base font-semibold leading-6 transition ${
              isLanding ? "h-[3.125rem] rounded-[1rem] px-4" : "h-10 rounded-2xl px-6 sm:px-10"
            } ${
              billingInterval === "monthly"
                ? "bg-gradient-to-r from-sky-700 to-blue-600 text-white shadow-md"
                : "text-sky-700 hover:text-sky-900"
            } disabled:cursor-not-allowed disabled:opacity-60`}
            onClick={() => onBillingIntervalChange("monthly")}
          >
            {t("billingMonthly")}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={billingInterval === "annual"}
            disabled={redirecting}
            className={`flex min-w-0 flex-1 items-center justify-center font-app-body text-base font-semibold leading-6 transition ${
              isLanding ? "h-[3.125rem] rounded-[1rem] px-4" : "h-10 rounded-2xl px-6 sm:px-10"
            } ${
              billingInterval === "annual"
                ? "bg-gradient-to-r from-sky-700 to-blue-600 text-white shadow-md"
                : "text-sky-700 hover:text-sky-900"
            } disabled:cursor-not-allowed disabled:opacity-60`}
            onClick={() => onBillingIntervalChange("annual")}
          >
            {t("billingAnnually")}
          </button>
        </div>
      </div>

      <div
        className={`grid ${
          isLanding ? "grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 lg:gap-20" : "gap-4 md:grid-cols-3 lg:gap-6"
        }`}
      >
        {planConfigs.map((plan) => {
          const styles = (isLanding ? landingPlanStyles : planStyles)[plan.key];
          const isCurrent =
            !isLanding &&
            currentPlan === plan.key &&
            (plan.key === "free" || currentBillingInterval === billingInterval);
          const isFreePreview = plan.key === "free" && currentPlan !== "free";
          const price = planDisplayPrices[plan.key][billingInterval === "annual" ? "annual" : "monthly"];
          const regularAnnualPrice = annualRegularPrices[plan.key];
          const showAnnualPriceComparison = billingInterval === "annual" && regularAnnualPrice !== null;
          const periodDateLabel = membershipPeriodEndIso ? formatMembershipPeriodDate(membershipPeriodEndIso, locale) : "";
          let buttonLabel: string | null;
          let buttonDisabled = redirecting;
          let handleClick: (event: MouseEvent<HTMLButtonElement>) => void = () => void onPlanAction(plan.key);
          const pendingMatches =
            pendingPlan === plan.key && pendingBillingInterval === billingInterval && Boolean(pendingDateLabel);
          const isPaidPlan = plan.key === "plus" || plan.key === "premium";
          const isTrialingCurrentPlan =
            isCurrent && subscriptionStatus === "trialing" && (plan.key === "plus" || plan.key === "premium");
          const trialEndDateLabel = trialEndAtIso ? formatMembershipPeriodDate(trialEndAtIso, locale) : "";
          const showCurrentStatusRow =
            isCurrent &&
            (plan.key === "plus" || plan.key === "premium") &&
            Boolean(periodDateLabel || trialEndDateLabel || isCanceledAtPeriodEnd || hasScheduledPlanChange);
          const showPendingStatusRow = pendingMatches;
          const showStatusRow = !isLanding && (showCurrentStatusRow || showPendingStatusRow);
          const paidPlanChangeTiming = isPaidPlan
            ? getPaidPlanChangeTiming(currentPlan, currentBillingInterval, plan.key, billingInterval)
            : "scheduled";
          const showFreeTrialRow = isLanding ? isPaidPlan : isPaidPlan && !hasStripeSubscription && trialEligible;

          if (hasStripeSubscription) {
            if (plan.key === "free") {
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
                  setCancelDialogPlan(plan.key as "plus" | "premium");
                };
              }
            } else if (pendingMatches) {
              buttonLabel = t("cancelScheduledPlanChange");
              handleClick = () => void onCancelScheduledPlanChange();
            } else {
              buttonLabel = t(paidPlanChangeTiming === "immediate" ? "changeNow" : "scheduleChange", {
                plan: t(`plans.${plan.key}`),
              });
              handleClick = () => void onPlanAction(plan.key);
            }
          } else if (plan.key === "free" || isFreePreview) {
            buttonLabel = t("freePlan");
            buttonDisabled = true;
          } else {
            buttonLabel = trialEligible
              ? t("startFreeTrial")
              : billingInterval === "annual"
                ? t("switchPlanAnnual", { plan: t(`plans.${plan.key}`) })
                : t("switchPlan", { plan: t(`plans.${plan.key}`) });
            buttonDisabled = buttonDisabled || !checkoutEnabled;
            handleClick = () => void onSubscribe(plan.key as "plus" | "premium");
          }

          if (isLanding) {
            buttonLabel = null;
          }

          const showLoadingOnButton = redirecting && !buttonDisabled;

          return (
            <article
              key={plan.key}
              className={`relative flex flex-col font-app-body ${
                isLanding
                  ? "min-h-[34rem] rounded-[1.8rem] border-2 p-6 sm:min-h-[36.25rem] sm:p-7"
                  : "min-h-[34rem] rounded-3xl border-2 p-5 sm:p-6"
              } ${styles.card}`}
            >
              {plan.bestValue ? (
                <div className="absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-yellow-600 bg-amber-400 px-5 py-1.5 text-xs font-bold leading-4 text-yellow-900">
                  {t("bestValue")}
                </div>
              ) : null}

              <div>
                <h2 className={`${isLanding ? "text-[1.8rem] leading-[2.4rem]" : "text-2xl leading-8"} font-semibold ${styles.title}`}>
                  {t(`plans.${plan.key}`)}
                </h2>
                <div className="mt-3 flex flex-col items-start">
                  <div className="flex items-end gap-2">
                    {showAnnualPriceComparison ? (
                      <span
                        className={`${isLanding ? "h-[2.125rem] text-[1.35rem] leading-[2.1rem]" : "h-7 text-lg leading-7"} shrink-0 font-app-body font-semibold ${styles.subtext} line-through decoration-2`}
                      >
                        {regularAnnualPrice}
                      </span>
                    ) : null}
                    <span className={`${isLanding ? "text-[2.7rem] leading-[3rem]" : "text-4xl leading-10"} font-app-body font-bold ${styles.price}`}>
                      {price}
                    </span>
                    <span className={`${isLanding ? "pb-0.5 text-[1.35rem] leading-[2.1rem]" : "pb-1 text-sm leading-6 sm:text-base"} font-app-body font-normal ${styles.subtext}`}>
                      {t(periodKey)}
                    </span>
                  </div>
                  {showAnnualPriceComparison ? (
                    <span className={`${isLanding ? "text-base leading-[2.1rem]" : "text-sm leading-6"} mt-1 font-app-body font-normal ${styles.subtext}`}>
                      {t("annualDiscount")}
                    </span>
                  ) : null}
                </div>
              </div>

              <div className={`${isLanding ? "mt-7 gap-[1.2rem]" : "mt-7 gap-4"} flex flex-1 flex-col`}>
                {plan.features.map((feature) => (
                  <div key={feature.titleKey} className="flex gap-3">
                    <span className="relative mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center" aria-hidden>
                      {feature.marker === "lock" ? (
                        isLanding ? (
                          <>
                            <Image src="/landing/pricing/lock.svg" alt="" width={20} height={13} className="absolute bottom-0 h-[0.8rem] w-5" />
                            <Image src="/landing/pricing/lock-shackle.svg" alt="" width={12} height={11} className="absolute top-0 h-[0.7rem] w-3" />
                          </>
                        ) : (
                          <Image src="/membership/lock.svg" alt="" width={16} height={16} className="h-4 w-4" />
                        )
                      ) : feature.enabled ? (
                        <Image
                          src={isLanding ? "/landing/pricing/check.svg" : "/membership/include.svg"}
                          alt=""
                          width={isLanding ? 19 : 16}
                          height={isLanding ? 14 : 16}
                          className={isLanding ? "h-3.5 w-5" : "h-4 w-4"}
                        />
                      ) : (
                        isLanding ? (
                          <>
                            <Image src="/landing/pricing/not-included.svg" alt="" width={14} height={14} className="absolute h-3.5 w-3.5" />
                            <Image src="/landing/pricing/not-included-fill.svg" alt="" width={14} height={14} className="absolute h-3.5 w-3.5" />
                          </>
                        ) : (
                          <Image src="/membership/notinclude.svg" alt="" width={16} height={16} className="h-4 w-4" />
                        )
                      )}
                    </span>
                    <div className="min-w-0">
                      <div
                        className={`flex flex-wrap items-center gap-1.5 font-app-body ${
                          isLanding ? "text-[1.2rem] leading-[1.8rem]" : "text-base leading-6"
                        } font-semibold ${styles.featureTitle}`}
                      >
                        {feature.icon ? (
                          <Image
                            src={feature.icon === "coin"
                              ? isLanding ? "/landing/pricing/coin.svg" : "/dashboard/coin.svg"
                              : isLanding ? "/landing/pricing/diamond.svg" : "/dashboard/dimond.svg"}
                            alt=""
                            width={16}
                            height={16}
                            className="h-4 w-4 shrink-0"
                          />
                        ) : null}
                        <span>{t(feature.titleKey)}</span>
                        {feature.titleKey === "features.premiumRewards.title" ? (
                          <>
                            <Image
                              src={isLanding ? "/landing/pricing/coin.svg" : "/dashboard/coin.svg"}
                              alt=""
                              width={16}
                              height={16}
                              className="h-4 w-4 shrink-0"
                            />
                            <span>{t("features.premiumRewards.coins")}</span>
                          </>
                        ) : null}
                      </div>
                      {feature.descriptionKey ? (
                        <p className={`mt-1 font-app-body ${isLanding ? "text-[1.05rem] leading-6" : "text-sm leading-5"} font-normal ${styles.featureDescription}`}>
                          {t(feature.descriptionKey)}
                        </p>
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>

              <div
                className={`mt-auto flex w-full flex-col gap-3 ${isLanding ? "pt-8" : "pt-8"} ${
                  showStatusRow || isCurrent ? "min-h-[9rem]" : isLanding ? "min-h-[4rem]" : "min-h-[6.25rem]"
                } justify-end`}
              >
                {showStatusRow ? (
                  <div className="text-center font-['Outfit'] text-base font-normal leading-6 text-amber-300">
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
                      <p className="mt-1.5 px-1 font-app-body text-xs font-normal leading-5 text-amber-200/90">
                        {t("portalCancelHint")}
                      </p>
                    ) : null}
                  </div>
                ) : null}
                {isCurrent ? (
                  <div
                    className={`relative mx-auto flex h-14 w-80 max-w-full shrink-0 items-center justify-center rounded-[100px] font-['Outfit'] text-base font-semibold leading-6 ${
                      plan.key === "free"
                        ? "border border-slate-200 bg-indigo-50/90 text-sky-800"
                        : "bg-white/20 text-white"
                    }`}
                    role="status"
                  >
                    {t("currentPlan")}
                  </div>
                ) : null}
                {showFreeTrialRow ? (
                  <div className="flex items-center justify-center gap-2">
                    <Image
                      src={isLanding ? "/landing/pricing/gift.svg" : "/membership/freetrial.svg"}
                      alt=""
                      width={isLanding ? 29 : 24}
                      height={isLanding ? 29 : 24}
                      className={isLanding ? "h-7 w-7 shrink-0" : "h-6 w-6 shrink-0"}
                    />
                    <span className={`font-app-body font-semibold leading-6 text-[#FFDD65] ${isLanding ? "text-[1.2rem]" : "text-base"}`}>
                      {t("freeTrialBadge")}
                    </span>
                  </div>
                ) : null}
                {buttonLabel ? (
                  <button
                    type="button"
                    onClick={handleClick}
                    disabled={buttonDisabled}
                    className={`h-12 w-full rounded-full font-app-body text-base font-semibold leading-6 transition ${
                      buttonDisabled
                        ? plan.key === "free"
                          ? "cursor-default bg-indigo-50 text-sky-700 opacity-95"
                          : "cursor-default bg-white/20 text-white disabled:cursor-not-allowed disabled:opacity-55"
                        : `${styles.button} hover:-translate-y-0.5 hover:shadow-xl`
                    }`}
                  >
                    {showLoadingOnButton ? tCommon("loading") : buttonLabel}
                  </button>
                ) : null}
              </div>
            </article>
          );
        })}
      </div>

      {cancelDialogPlan ? (
        <Modal
          labelledBy={cancelDialogTitleId}
          describedBy={cancelDialogDescriptionId}
          busy={redirecting}
          dismissOnBackdrop={false}
          onClose={() => setCancelDialogPlan(null)}
          className="max-w-[32.75rem] rounded-3xl font-app-body shadow-lg outline outline-2 outline-offset-[-2px] outline-slate-200"
          backdropClassName="backdrop:bg-slate-950/45"
        >
          <div className="relative flex w-full flex-col md:min-h-[34.3125rem]">
            <button
              type="button"
              className="absolute right-[19px] top-[19px] inline-flex cursor-pointer flex-col items-start justify-start rounded-sm p-0 text-neutral-950 opacity-70 transition hover:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 disabled:pointer-events-none disabled:opacity-40"
              onClick={() => setCancelDialogPlan(null)}
              disabled={redirecting}
              aria-label={t("cancelDialog.closeAria")}
            >
              <CancelDialogCloseGlyph />
            </button>

            <div className="flex flex-col items-center px-8 pb-0 pt-8">
              <CancelDialogWarningIcon />
              <h2 id={cancelDialogTitleId} className="mt-6 w-full max-w-[460px] text-center text-2xl font-bold leading-8 text-cyan-950">
                {t("cancelDialog.title")}
              </h2>
              <p id={cancelDialogDescriptionId} className="mt-2 w-full max-w-[460px] text-center text-base font-normal leading-6 text-sky-700">
                {t("cancelDialog.description", { plan: t(`plans.${cancelDialogPlan}`) })}
              </p>
            </div>

            <div className="mx-8 mt-6 inline-flex w-[calc(100%-4rem)] max-w-[460px] flex-col items-start justify-start gap-2 rounded-2xl bg-orange-50 px-4 pb-px pt-4 outline outline-2 outline-offset-[-2px] outline-amber-400/30 max-sm:mx-4 max-sm:w-[calc(100%-2rem)]">
              <div className="relative h-5 self-stretch">
                <p className="text-sm font-medium leading-5 text-sky-700">{t("cancelDialog.loseHeading")}</p>
              </div>
              <div className="flex h-auto min-h-20 flex-col justify-start gap-2 self-stretch pb-4">
                {cancelLoseKeys.map((key) => (
                  <div key={key} className="inline-flex h-5 items-center justify-start gap-2 self-stretch">
                    <CancelDialogLoseRowGlyph />
                    <span className="text-sm font-normal leading-5 text-sky-700">{t(`cancelDialog.${key}`)}</span>
                  </div>
                ))}
              </div>
            </div>

            <div className="mx-8 mb-8 mt-6 inline-flex w-[calc(100%-4rem)] max-w-[460px] flex-col items-start justify-end gap-3 max-sm:mx-4 max-sm:w-[calc(100%-2rem)] md:mt-auto md:pt-2">
              <button
                type="button"
                data-modal-autofocus
                className="relative h-14 w-full rounded-[100px] bg-gradient-to-r from-sky-700 from-0% via-sky-700 via-[8%] to-blue-600 to-100% text-center text-base font-bold leading-6 text-white transition hover:brightness-105 disabled:opacity-60"
                onClick={() => setCancelDialogPlan(null)}
                disabled={redirecting}
              >
                {t("cancelDialog.keepPlan", { plan: t(`plans.${cancelDialogPlan}`) })}
              </button>
              <button
                type="button"
                className="relative flex h-12 w-full items-center justify-center rounded-[100px] bg-indigo-50 text-center text-base font-semibold leading-6 text-sky-700 transition hover:bg-indigo-100 disabled:opacity-60"
                onClick={() => {
                  void onManageBilling();
                  setCancelDialogPlan(null);
                }}
                disabled={redirecting}
              >
                {redirecting ? tCommon("loading") : t("cancelDialog.confirmCancel")}
              </button>
            </div>
          </div>
        </Modal>
      ) : null}
    </section>
  );
}
