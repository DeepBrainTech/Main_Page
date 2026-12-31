import { activityHeadingClass } from "./englishReadingTypography";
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
    <div className="flex h-full flex-col gap-6 text-lg leading-6 text-[#333] 2xl:gap-10">
      <div className="shrink-0 space-y-4">
        <h2 ref={headingRef} tabIndex={-1} className={activityHeadingClass}>{t("lessonActivityTitle", { number: "7.1", title: t("lessonEssayRevisit.title") })}</h2>
        <h3 className="font-medium">{t("lessonEssayRevisit.heading")}</h3>
        <p>{t("lessonEssayRevisit.instructions")}</p>
      </div>
      <div className="grid shrink-0 gap-6 lg:min-h-0 lg:flex-1 lg:grid-rows-[minmax(12rem,1fr)_auto]">
        <div role="region" aria-label={t("lessonOriginalEssay")} tabIndex={0} className="h-60 min-h-0 overflow-y-auto rounded-3xl border-2 border-[#BFD7EB] bg-[#EDF4FC]/50 p-5 focus-visible:outline-2 focus-visible:outline-[#045E96] lg:h-full lg:[contain:size]">
          <EnglishReadingEssayPreview draft={draft} />
        </div>
        <p className="text-base">
          {t.rich("lessonEssayRevisit.note", { underline: (chunks) => <span className="underline">{chunks}</span> })}
        </p>
      </div>
    </div>
  );
}
