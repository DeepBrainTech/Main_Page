import { createTranslator, useLocale } from "next-intl";
import english from "@/language/englishReadingWritingFeedback.en.json";
import chinese from "@/language/englishReadingWritingFeedback.zh.json";
import type { WritingFeedbackHistory } from "@/services/englishReadingWritingApi";

const feedbackTranslations = {
  en: createTranslator({ locale: "en", messages: english }),
  zh: createTranslator({ locale: "zh", messages: chinese }),
};

type Props = {
  id: string;
  history: WritingFeedbackHistory | null;
  submitting: boolean;
  isRevising: boolean;
  error: number | null;
  comparison?: boolean;
};

export default function EnglishReadingWritingFeedback({ id, history, submitting, isRevising, error, comparison = false }: Props) {
  const t = feedbackTranslations[useLocale() === "zh" ? "zh" : "en"];
  const latest = history?.latest;
  const original = history?.original;
  const maxScore = comparison ? 8 : 6;
  const score = latest ? t("score", {
    total: latest.total,
    max: maxScore,
    level: t(!comparison && latest.total === maxScore ? "levels.strong" : latest.mastered ? "levels.meets" : "levels.developing"),
  }) : null;
  const errorMessage = error === 401 || error === 403 ? t("signIn")
    : error === 409 ? t("pending") : t("retry");

  return (
    <div id={id}>
      <div role="status" className="text-base">
        {submitting ? <p className="mt-3 text-[#555]">{t("checking")}</p> : null}
        {error !== null ? <p className="mt-3 text-[#8B2B20]">{errorMessage}</p> : null}
        {score && !submitting && error === null ? (
          <span className="sr-only">{score}</span>
        ) : null}
      </div>
      {latest ? (
        <section className="mt-5 space-y-4 rounded-2xl bg-[#EDF4FC] p-5 text-base">
          <h3 className="text-lg font-semibold text-[#045E96]">{score}</h3>
          <p>{latest.feedback.overall_feedback}</p>
          {!latest.mastered && history ? (
            <p className="font-medium">
              {history.completed ? t("revisionComplete") : (
                <>{t(isRevising ? "revising" : "revise")}{" "}{t("revisionsRemaining", { count: history.revisions_remaining })}</>
              )}
            </p>
          ) : null}
          {original ? (
            <details>
              <summary className="cursor-pointer font-medium text-[#045E96] focus-visible:outline-2 focus-visible:outline-offset-2">
                {t(original.id === latest.id ? "original" : "compare")}
              </summary>
              <div className="mt-3 grid gap-4 break-words">
                <div>
                  <p className="font-semibold">{t("original")} · {original.total}/{maxScore}</p>
                  <p className="whitespace-pre-wrap" lang="en">{original.answer}</p>
                </div>
                {original.id !== latest.id ? (
                  <div>
                    <p className="font-semibold">{t("revision")} · {latest.total}/{maxScore}</p>
                    <p className="whitespace-pre-wrap" lang="en">{latest.answer}</p>
                  </div>
                ) : null}
              </div>
            </details>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
