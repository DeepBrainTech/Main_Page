"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import type { MembershipPlan, MembershipPlansProps } from "@/types/membership";
import CancelMembershipDialog from "./CancelMembershipDialog";
import MembershipPlanCard from "./MembershipPlanCard";
import { planConfigs } from "./membershipPlansConfig";

export type { MembershipPlan, MembershipBillingInterval, MembershipPlansVariant } from "@/types/membership";

export default function MembershipPlans({
  className = "", notice, onBillingIntervalChange, ...plans
}: MembershipPlansProps) {
  const { variant, billingInterval, redirecting, onManageBilling } = plans;
  const t = useTranslations("membership");
  const tLanding = useTranslations("figmaHome");
  const isLanding = variant === "landing";
  const [cancelDialogPlan, setCancelDialogPlan] = useState<Extract<MembershipPlan, "plus" | "premium"> | null>(null);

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
        {planConfigs.map((plan) => (
          <MembershipPlanCard key={plan.key} plan={plan} {...plans} onCancelPlan={setCancelDialogPlan} />
        ))}
      </div>

      {cancelDialogPlan && (
        <CancelMembershipDialog
          plan={cancelDialogPlan}
          redirecting={redirecting}
          onClose={() => setCancelDialogPlan(null)}
          onManageBilling={onManageBilling}
        />
      )}
    </section>
  );
}
