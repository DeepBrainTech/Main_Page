import Image from "next/image";
import type { MouseEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { MembershipPlan, MembershipPlansProps } from "@/types/membership";
import { formatMembershipPeriodDate, getPaidPlanChangeTiming } from "@/lib/membershipPlans";
import { annualRegularPrices, landingPlanStyles, planDisplayPrices, planStyles, type PlanConfig } from "./membershipPlansConfig";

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
  const tCommon = useTranslations("common");
  const isLanding = variant === "landing";
  const periodKey = billingInterval === "annual" ? "perYear" : "perMonth";

  const isCanceledAtPeriodEnd = subscriptionCancelAtPeriodEnd === true;
  const pendingDateLabel = pendingEffectiveAtIso ? formatMembershipPeriodDate(pendingEffectiveAtIso, locale) : "";
  const hasScheduledPlanChange = Boolean(pendingPlan && pendingBillingInterval && pendingDateLabel);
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
          onCancelPlan(plan.key as "plus" | "premium");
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
}
