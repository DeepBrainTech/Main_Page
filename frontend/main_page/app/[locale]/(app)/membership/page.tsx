"use client";

import { useTranslations } from "next-intl";
import MembershipPlans from "@/components/features/membership/MembershipPlans";
import PlanChangeDialog from "@/components/features/membership/PlanChangeDialog";
import { useMembership } from "@/hooks/useMembership";

export default function MembershipPage() {
  const t = useTranslations("membership");
  const { successMessage, loadError, plans, dialog } = useMembership();
  const { hasStripeSubscription, portalEnabled } = plans;
  const hasNotice = Boolean(successMessage || loadError || (hasStripeSubscription && !portalEnabled));
  const notice = hasNotice ? (
    <div className="space-y-2">
      {successMessage ? (
        <p className="mx-auto max-w-2xl rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-center text-sm font-medium text-emerald-700" role="status">
          {t(successMessage)}
        </p>
      ) : null}
      {loadError ? (
        <p className="mx-auto max-w-2xl rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-center text-sm text-red-600" role="alert">
          {t(`errors.${loadError}`)}
        </p>
      ) : null}
      {hasStripeSubscription && !portalEnabled ? (
        <p className="mx-auto max-w-2xl rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-center text-sm text-amber-700" role="status">
          {t("portalNotAvailable")}
        </p>
      ) : null}
    </div>
  ) : null;

  return (
    <div className="space-y-4">
      {dialog && <PlanChangeDialog {...dialog} />}
      <MembershipPlans {...plans} notice={notice} />
    </div>
  );
}
