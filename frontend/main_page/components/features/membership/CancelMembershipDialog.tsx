import Image from "next/image";
import { useId } from "react";
import { useTranslations } from "next-intl";
import type { MembershipPlan, MembershipPlansProps } from "@/types/membership";
import Modal from "@/components/ui/Modal";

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

type Props = Pick<MembershipPlansProps, "redirecting" | "onManageBilling"> & {
  plan: Exclude<MembershipPlan, "free">;
  onClose: () => void;
};

export default function CancelMembershipDialog({ plan, onClose, redirecting, onManageBilling }: Props) {
  const t = useTranslations("membership");
  const tCommon = useTranslations("common");
  const cancelDialogTitleId = useId();
  const cancelDialogDescriptionId = useId();

  const cancelLoseKeys = plan === "premium" || plan === "elite"
    ? (["losePremium1", "losePremium2", "losePremium3"] as const)
    : (["losePlus1", "losePlus2"] as const);

  return (
    <Modal
      labelledBy={cancelDialogTitleId}
      describedBy={cancelDialogDescriptionId}
      busy={redirecting}
      dismissOnBackdrop={false}
      onClose={onClose}
      className="max-w-[32.75rem] rounded-3xl font-app-body shadow-lg outline outline-2 outline-offset-[-2px] outline-slate-200"
      backdropClassName="backdrop:bg-slate-950/45"
    >
      <div className="relative flex w-full flex-col md:min-h-[34.3125rem]">
        <button
          type="button"
          className="absolute right-[19px] top-[19px] inline-flex cursor-pointer flex-col items-start justify-start rounded-sm p-0 text-neutral-950 opacity-70 transition hover:opacity-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 disabled:pointer-events-none disabled:opacity-40"
          onClick={onClose}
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
            {t("cancelDialog.description", { plan: t(`plans.${plan}`) })}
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
            onClick={onClose}
            disabled={redirecting}
          >
            {t("cancelDialog.keepPlan", { plan: t(`plans.${plan}`) })}
          </button>
          <button
            type="button"
            className="relative flex h-12 w-full items-center justify-center rounded-[100px] bg-indigo-50 text-center text-base font-semibold leading-6 text-sky-700 transition hover:bg-indigo-100 disabled:opacity-60"
            onClick={() => {
              void onManageBilling();
              onClose();
            }}
            disabled={redirecting}
          >
            {redirecting ? tCommon("loading") : t("cancelDialog.confirmCancel")}
          </button>
        </div>
      </div>
    </Modal>
  );
}
