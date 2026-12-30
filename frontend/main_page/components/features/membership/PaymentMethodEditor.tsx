import { useState } from "react";
import { CardElement, useElements, useStripe } from "@stripe/react-stripe-js";
import { useTranslations } from "next-intl";

interface PaymentMethodEditorProps {
  clientSecret: string;
  disabled?: boolean;
  onCancel: () => void;
  onSaved: (paymentMethodId: string) => void | Promise<void>;
}

export default function PaymentMethodEditor({ clientSecret, disabled = false, onCancel, onSaved }: PaymentMethodEditorProps) {
  const stripe = useStripe();
  const elements = useElements();
  const t = useTranslations("membership");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async () => {
    if (!stripe || !elements || saving || disabled) return;
    const card = elements.getElement(CardElement);
    if (!card) {
      setError(t("planChangePaymentEditFailed"));
      return;
    }

    setSaving(true);
    setError(null);
    const result = await stripe.confirmCardSetup(clientSecret, {
      payment_method: { card },
    });
    if (result.error) {
      setError(result.error.message || t("planChangePaymentEditFailed"));
      setSaving(false);
      return;
    }

    const paymentMethod = result.setupIntent.payment_method;
    const paymentMethodId = typeof paymentMethod === "string" ? paymentMethod : paymentMethod?.id;
    if (!paymentMethodId) {
      setError(t("planChangePaymentEditFailed"));
      setSaving(false);
      return;
    }

    try {
      await onSaved(paymentMethodId);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mt-4 rounded-lg border border-sky-200 bg-sky-50/60 p-3 text-xs">
      <div className="rounded-md border border-slate-200 bg-white p-3">
        <CardElement
          options={{
            hidePostalCode: true,
            style: {
              base: {
                color: "#0f172a",
                fontFamily: "Arial, sans-serif",
                fontSize: "14px",
                "::placeholder": { color: "#94a3b8" },
              },
              invalid: { color: "#dc2626" },
            },
          }}
        />
      </div>
      <p className="mt-2 leading-5 text-slate-500">{t("planChangePaymentSecurityNote")}</p>
      {error ? <p className="mt-2 leading-5 text-red-600">{error}</p> : null}
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          className="h-9 flex-1 rounded-full border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
          onClick={onCancel}
          disabled={saving || disabled}
        >
          {t("changeCancel")}
        </button>
        <button
          type="button"
          className="h-9 flex-1 rounded-full bg-sky-700 text-xs font-semibold text-white hover:bg-sky-800 disabled:opacity-60"
          onClick={() => void handleSave()}
          disabled={!stripe || saving || disabled}
        >
          {saving ? t("planChangeSavingPaymentMethod") : t("planChangeSavePaymentMethod")}
        </button>
      </div>
    </div>
  );
}
