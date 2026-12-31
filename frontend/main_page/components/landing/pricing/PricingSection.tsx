"use client";

import { useState } from "react";
import MembershipPlans, { type MembershipBillingInterval } from "@/components/features/membership/MembershipPlans";
import PricingBackground from "./PricingBackground";

export default function PricingSection() {
  const [annual, setAnnual] = useState(true);
  const billingInterval: MembershipBillingInterval = annual ? "annual" : "monthly";

  return (
    <section id="plans" className="relative overflow-hidden bg-white px-5 pt-12 pb-20 sm:px-8 lg:pb-40">
      <PricingBackground />
      <div className="relative mx-auto w-full max-w-[92.5rem]">
        <MembershipPlans
          variant="landing"
          currentPlan="free"
          currentBillingInterval={null}
          billingInterval={billingInterval}
          onBillingIntervalChange={(interval) => setAnnual(interval === "annual")}
          onSubscribe={() => undefined}
          onManageBilling={() => undefined}
          onPlanAction={() => undefined}
          onCancelScheduledPlanChange={() => undefined}
          hasStripeSubscription={false}
          portalEnabled={false}
          checkoutEnabled={false}
          trialEligible
          className="relative z-10"
        />
      </div>
    </section>
  );
}
