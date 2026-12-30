import { Elements } from "@stripe/react-stripe-js";
import { useTranslations } from "next-intl";
import type { StripeSubscriptionChangePreview } from "@/services/billingApi";
import PaymentMethodEditor from "./PaymentMethodEditor";
import { stripePromise } from "@/services/stripeClient";

interface Props {
  changePreview: StripeSubscriptionChangePreview;
  confirmingChange: boolean;
  paymentSetupClientSecret: string | null;
  updatingPaymentMethod: boolean;
  paymentMethodError: string | null;
  onClose: () => void;
  onCancelPayment: () => void;
  startEditingPaymentMethod: () => Promise<void>;
  savePaymentMethod: (paymentMethodId: string) => Promise<void>;
  confirmPlanChange: () => Promise<void>;
}

export default function PlanChangeDialog({
  changePreview, confirmingChange, paymentSetupClientSecret, updatingPaymentMethod, paymentMethodError,
  onClose, onCancelPayment, startEditingPaymentMethod, savePaymentMethod, confirmPlanChange,
}: Props) {
  const t = useTranslations("membership");
  const changeConfirmLabel =
    changePreview?.action === "immediate" && changePreview.amount_due > 0
      ? t("planChangePayNow")
      : t("changeConfirmButton");

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 px-4 py-6">
      <div className="w-full max-w-md rounded-lg bg-white p-5 font-app-body shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <div>
            <h2 className="text-xl font-semibold text-slate-950">{t("changeConfirmTitle")}</h2>
            <p className="mt-1 text-sm text-slate-600">
              {t("changeConfirmTarget", {
                plan: t(`plans.${changePreview.plan}`),
                interval: t(changePreview.billing_interval === "annual" ? "billingAnnually" : "billingMonthly"),
              })}
            </p>
          </div>
          <button
            type="button"
            className="rounded-md px-2 py-1 text-sm font-semibold text-slate-500 hover:bg-slate-100"
            onClick={onClose}
            disabled={confirmingChange}
            aria-label={t("planChangeCloseAria")}
          >
            X
          </button>
        </div>

        <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 p-4">
          {changePreview.action === "immediate" ? (
            <>
              <div className="text-sm text-slate-600">{t("changeDueToday")}</div>
              <div className="mt-1 text-3xl font-bold text-slate-950">{changePreview.amount_due_display}</div>
              <p className="mt-2 text-xs leading-5 text-slate-500">{t("changeImmediateHint")}</p>
            </>
          ) : (
            <>
              <div className="text-sm text-slate-600">{t("changeDueToday")}</div>
              <div className="mt-1 text-3xl font-bold text-slate-950">{changePreview.amount_due_display}</div>
              <p className="mt-2 text-xs leading-5 text-slate-500">
                {t("changeScheduledHint", { date: changePreview.effective_at ? new Date(changePreview.effective_at).toLocaleDateString() : "" })}
              </p>
            </>
          )}
        </div>

        {changePreview.action === "immediate" && changePreview.amount_due > 0 ? (
          <div className="mt-4 rounded-lg border border-slate-200 px-3 py-2 text-xs">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-slate-500">{t("planChangePaymentMethod")}</div>
                <div className="mt-1 truncate font-semibold text-slate-900">
                  {changePreview.payment_method_display || t("planChangePaymentMethodUnknown")}
                </div>
              </div>
              <button
                type="button"
                className="shrink-0 rounded-full border border-slate-300 px-3 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                onClick={() => void startEditingPaymentMethod()}
                disabled={confirmingChange || updatingPaymentMethod}
              >
                {updatingPaymentMethod && !paymentSetupClientSecret
                  ? t("planChangeLoadingPaymentMethod")
                  : t("planChangeEditPaymentMethod")}
              </button>
            </div>
            <p className="mt-2 leading-5 text-slate-500">{t("planChangePaymentSecurityNote")}</p>
            {paymentMethodError ? <p className="mt-2 leading-5 text-red-600">{paymentMethodError}</p> : null}
            {paymentSetupClientSecret && stripePromise ? (
              <Elements stripe={stripePromise}>
                <PaymentMethodEditor
                  clientSecret={paymentSetupClientSecret}
                  disabled={confirmingChange || updatingPaymentMethod}
                  onCancel={onCancelPayment}
                  onSaved={savePaymentMethod}
                />
              </Elements>
            ) : null}
          </div>
        ) : null}

        {changePreview.lines.length > 0 ? (
          <div className="mt-4 max-h-40 overflow-auto rounded-lg border border-slate-200">
            {changePreview.lines.map((line, index) => (
              <div key={`${line.description}-${index}`} className="flex justify-between gap-3 border-b border-slate-100 px-3 py-2 text-xs last:border-b-0">
                <span className="text-slate-600">{line.description || t("changeLineItem")}</span>
                <span className="shrink-0 font-semibold text-slate-900">{line.amount_display}</span>
              </div>
            ))}
          </div>
        ) : null}

        <div className="mt-5 flex gap-3">
          <button
            type="button"
            className="h-11 flex-1 rounded-full border border-slate-300 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
            onClick={onClose}
            disabled={confirmingChange}
          >
            {t("changeCancel")}
          </button>
          <button
            type="button"
            className="h-11 flex-1 rounded-full bg-sky-700 text-sm font-semibold text-white hover:bg-sky-800 disabled:opacity-60"
            onClick={() => void confirmPlanChange()}
            disabled={confirmingChange || Boolean(paymentSetupClientSecret)}
          >
            {confirmingChange ? t("changeConfirming") : changeConfirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
