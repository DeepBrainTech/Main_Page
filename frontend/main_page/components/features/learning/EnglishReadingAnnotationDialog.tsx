"use client";

import Image from "next/image";
import { useId } from "react";
import { useTranslations } from "next-intl";
import Modal from "@/components/ui/Modal";

export default function EnglishReadingAnnotationDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations("learning.home");
  const common = useTranslations("common");
  const titleId = useId();
  const descriptionId = useId();

  return (
    <Modal
      labelledBy={titleId}
      describedBy={descriptionId}
      onClose={onClose}
      className="max-w-[34rem] rounded-3xl font-app-body shadow-[0_20px_20px_rgba(0,0,0,0.2)]"
      backdropClassName="backdrop:bg-black/30 backdrop:shadow-[inset_0_0_0_0.625rem_#ff0000]"
    >
      <div className="relative space-y-6 p-6 sm:p-8">
        <button type="button" aria-label={common("close")} onClick={onClose} className="absolute top-2 right-2 grid size-10 place-items-center rounded-full hover:bg-[#EDF4FC] focus-visible:outline-2 focus-visible:outline-[#045E96]">
          <Image src="/learning/english-reading-writing/reading-dialog-close.svg" alt="" width={13.4142} height={13.4142} />
        </button>
        <h2 id={titleId} className="pr-6 text-2xl leading-tight font-semibold sm:text-[1.75rem]">
          {t("lessonAnnotationsRequiredTitle")}
        </h2>
        <p id={descriptionId} className="text-lg leading-8 text-[#333]">
          {t.rich("lessonAnnotationsRequiredMessage", {
            highlight: (text) => <mark className="bg-[#FEF08A] text-inherit">{text}</mark>,
            underline: (text) => <span className="font-medium underline [text-underline-position:from-font]">{text}</span>,
          })}
        </p>
        <button type="button" data-modal-autofocus onClick={onClose} className="min-h-12 w-full rounded-full border-2 border-[#BFD7EB] px-4 py-2 text-xl font-medium hover:bg-[#F2F7FC] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#045E96]">
          {t("lessonBackToArticle")}
        </button>
      </div>
    </Modal>
  );
}
