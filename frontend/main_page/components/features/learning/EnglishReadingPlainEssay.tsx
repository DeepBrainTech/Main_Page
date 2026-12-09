import type { ReactNode, Ref } from "react";
import { useTranslations } from "next-intl";
import { countEnglishReadingWords } from "@/lib/englishReadingQuestions";

type Props = {
  headingRef: Ref<HTMLHeadingElement>;
  intro: string;
  statement: string;
  examples: string;
  value: string;
  reviewFlag: ReactNode;
  responseField: ReactNode;
};

export default function EnglishReadingPlainEssay({
  headingRef, intro, statement, examples, value, reviewFlag, responseField,
}: Props) {
  const t = useTranslations("learning.home");
  const essayWords = countEnglishReadingWords(value);
  return (
    <div className="grid gap-8 xl:grid-cols-[0.95fr_1.05fr]">
      <section className="space-y-5">
        <p className="text-sm font-semibold uppercase tracking-wide text-[#106FAA]">{t("lessonBeforeReading")}</p>
        <h2 className="text-xl font-semibold text-[#045E96] sm:text-2xl">{t("lessonThinkAboutIt")}</h2>
        <p className="leading-7 text-[#333]">{intro}</p>
        <div className="rounded-xl bg-[#F2F7FC] p-5">
          <h3 className="font-semibold text-[#045E96]">{t("lessonEssayShouldInclude")}</h3>
          <ul className="mt-3 list-disc space-y-2 pl-5 leading-6 text-[#333]">
            {[t("lessonEssayPosition"), t("lessonEssayReasoning"), t("lessonEssayExamples"), t("lessonEssayConclusion")].map((item) => <li key={item}>{item}</li>)}
          </ul>
          <p className="mt-4 text-sm leading-6 text-[#555]">{t("lessonWritingSupport")}: {t("lessonWritingStarter")}</p>
        </div>
      </section>
      <section className="space-y-4 rounded-2xl border border-[#D7E4EE] p-5 sm:p-6">
        <div className="flex items-start justify-between gap-2">
          <h2 ref={headingRef} tabIndex={-1} className="text-xl font-semibold text-[#045E96] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#045E96]">{t("lessonDevelopYourArgument")}</h2>
          {reviewFlag}
        </div>
        <p className="leading-7 text-[#333]">{t("lessonEssayPrompt", { statement: statement })}</p>
        <p className="text-sm leading-6 text-[#555]">{t("lessonSpecificExamples", { examples: examples })}</p>
        {responseField}
        <p className={`text-right text-sm ${essayWords >= 300 && essayWords <= 350 ? "text-emerald-700" : "text-[#555]"}`}>
          {t("lessonEssayWordTarget", { count: essayWords })}
        </p>
      </section>
    </div>
  );
}
