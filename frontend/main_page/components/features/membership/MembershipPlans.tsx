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
  const intervals = isLanding ? (["annual", "monthly"] as const) : (["monthly", "annual"] as const);
  const [cancelDialogPlan, setCancelDialogPlan] = useState<Exclude<MembershipPlan, "free"> | null>(null);

  return (
    <section className={`@container mx-auto w-full max-w-[92.5rem] font-app-body ${isLanding ? "" : "py-8 sm:pt-10"} ${className}`}>
      <div className={`mx-auto mb-8 max-w-4xl text-center ${isLanding ? "sm:mb-15" : ""}`}>
        <h1 className={isLanding
          ? "text-[clamp(2rem,2.5vw,3rem)] leading-tight font-bold text-black"
          : "bg-linear-to-r from-[#106faa] to-[#0075ff] bg-clip-text text-[clamp(2rem,8cqi,3rem)] leading-none font-bold text-transparent forced-colors:text-current"
        }>
          {isLanding ? tLanding("pricingTitle") : t("title")}
        </h1>
        <p className={isLanding
          ? "mt-3 text-[clamp(1rem,1.25vw,1.5rem)] leading-tight text-black"
          : "mt-3 text-lg leading-7 font-normal text-[#106faa]"
        }>
          {isLanding ? tLanding("pricingSubtitle") : t("subtitle")}
        </p>
      </div>
      {!isLanding && notice ? <div className="mb-5">{notice}</div> : null}

      <div
        className={`mx-auto mb-8 flex items-center justify-between ${isLanding
          ? "min-h-15 max-w-[37.5rem] rounded-[1.2rem] bg-[#f4f8fb] px-2 sm:mb-15"
          : "min-h-[52px] max-w-[489px] rounded-2xl border border-white/60 bg-white/80 px-[5px] backdrop-blur-[9px]"
        }`}
        role="tablist"
        aria-label={t("billingToggleAria")}
      >
        {intervals.map((interval) => (
          <button
            key={interval}
            type="button"
            role="tab"
            aria-selected={billingInterval === interval}
            disabled={redirecting}
            className={`font-semibold text-[#106faa] hover:bg-sky-100 aria-selected:bg-linear-to-r aria-selected:from-[#106faa] aria-selected:to-[#0075ff] aria-selected:text-white ${isLanding
              ? "min-h-[50px] w-[48%] rounded-2xl text-lg sm:text-xl aria-selected:shadow-lg"
              : "min-h-[42px] w-1/2 max-w-[225px] rounded-[14px] border border-transparent text-base aria-selected:border-white/60 aria-selected:shadow-[0_10px_15px_#0000001a,0_4px_6px_#0000001a]"
            }`}
            onClick={() => onBillingIntervalChange(interval)}
            onKeyDown={(event) => {
              if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
              event.preventDefault();
              const other = event.currentTarget.nextElementSibling ?? event.currentTarget.previousElementSibling;
              if (other instanceof HTMLButtonElement) {
                other.focus();
                other.click();
              }
            }}
          >
            {t(interval === "annual" ? "billingAnnually" : "billingMonthly")}
          </button>
        ))}
      </div>

      <div className="flex flex-wrap justify-center gap-5">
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
