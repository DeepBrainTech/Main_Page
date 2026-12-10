import type { Ref } from "react";
import { useTranslations } from "next-intl";
import { EnglishReadingEssayPreview, type InitialEssayDraft } from "./EnglishReadingInitialEssay";

type Props = {
  headingRef: Ref<HTMLHeadingElement>;
  draft: InitialEssayDraft;
};

export default function EnglishReadingEssayRevisit({ headingRef, draft }: Props) {
  const t = useTranslations("learning.home");

  return (
    <div className="space-y-6 text-base leading-6 text-[#333] lg:text-lg 2xl:space-y-10">
      <div className="space-y-4">
        <h2 ref={headingRef} tabIndex={-1} className="font-medium text-[#045E96] outline-offset-4">{t("lessonEssayRevisit.title")}</h2>
        <h3 className="font-medium">{t("lessonEssayRevisit.heading")}</h3>
        <p>{t("lessonEssayRevisit.instructions")}</p>
      </div>
      <div className="space-y-6">
        <div role="region" aria-label={t("lessonOriginalEssay")} className="min-h-[15rem] rounded-3xl border-2 border-[#BFD7EB] bg-[#EDF4FC]/50 p-5">
          <EnglishReadingEssayPreview draft={draft} />
        </div>
        <p className="text-base">
          {t.rich("lessonEssayRevisit.note", { underline: (chunks) => <span className="underline">{chunks}</span> })}
        </p>
      </div>
    </div>
  );
}
