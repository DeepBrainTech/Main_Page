"use client";

import type { Ref } from "react";
import { useTranslations } from "next-intl";
import type { EnglishReadingVocabulary } from "@/types/englishReadingWriting";

type Props = {
  entries: readonly EnglishReadingVocabulary[];
  headingRef: Ref<HTMLHeadingElement>;
};

export default function EnglishReadingWordBank({ entries, headingRef }: Props) {
  const t = useTranslations("learning.home");

  return (
    <section className="mx-auto w-full max-w-[55rem] text-[#333]">
      <h2 ref={headingRef} tabIndex={-1} className="mb-5 text-xl font-bold text-[#045E96] outline-offset-4 sm:text-2xl [@media(max-height:900px)]:mb-3">
        {t("lessonWordBankStepTitle")}
      </h2>
      <h3 className="mb-3 font-semibold text-[#045E96]">{t("lessonWordBank")}</h3>
      <p className="mb-4 leading-6">{t("lessonThinkAboutIt")}</p>
      <p className="mb-8 leading-6 [@media(max-height:900px)]:mb-4">{t("lessonWordBankHint")}</p>

      <div className="overflow-hidden rounded-2xl border border-[#BFD7EB]">
        <table className="w-full table-fixed border-collapse text-left text-sm leading-5 [overflow-wrap:anywhere]">
          <caption className="sr-only">{t("lessonWordBank")}</caption>
          <colgroup>
            <col className="w-[18%]" />
            <col className="w-[54%]" />
            <col className="w-[28%]" />
          </colgroup>
          <thead className="bg-[#EDF4FC] text-[#045E96]">
            <tr>
              <th scope="col" className="border-r border-[#BFD7EB] px-2 py-3 font-semibold sm:px-4">{t("lessonWordBankWord")}</th>
              <th scope="col" className="border-r border-[#BFD7EB] px-2 py-3 font-semibold sm:px-4">{t("lessonWordBankDefinition")}</th>
              <th scope="col" className="px-2 py-3 font-semibold sm:px-4">{t("lessonWordBankTranslation")}</th>
            </tr>
          </thead>
          <tbody>
            {entries.map(({ term, displayTerm, meaning, chinese }) => (
              <tr key={term} className="h-[4.5rem] border-t border-[#BFD7EB] [@media(max-height:900px)]:h-12">
                <th scope="row" lang="en" className="border-r border-[#BFD7EB] bg-[#EDF4FC] px-2 py-2 font-normal sm:px-4">{displayTerm ?? term}</th>
                <td lang="en" className="border-r border-[#BFD7EB] px-2 py-2 sm:px-4">{meaning}</td>
                <td lang="zh-CN" className="px-2 py-2 sm:px-4">{chinese}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}
