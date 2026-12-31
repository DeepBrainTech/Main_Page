import { useLayoutEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { checkShortAnswer, type ShortAnswerResult } from "@/services/englishReadingWritingApi";
import { EnglishReadingCheckButton } from "./EnglishReadingQuestionFields";

export default function EnglishShortAnswerCheck({ lesson, path, question, answer, range, id, result, onResult }: {
  lesson: string;
  path: "A" | "B";
  question: string;
  answer: string;
  range: string;
  id: string;
  result?: ShortAnswerResult;
  onResult: (result: ShortAnswerResult) => void;
}) {
  const t = useTranslations("learning.home.shortAnswer");
  const locale = useLocale();
  const request = useRef<AbortController | null>(null);
  const [status, setStatus] = useState<"idle" | "checking" | "unavailable">("idle");
  const [submitted, setSubmitted] = useState<string>();
  const currentStatus = submitted === answer ? status : "idle";

  useLayoutEffect(() => () => {
    request.current?.abort();
    request.current = null;
  }, [answer]);

  const submit = async () => {
    if (request.current) return;
    const controller = new AbortController();
    request.current = controller;
    setSubmitted(answer);
    setStatus("checking");
    try {
      const feedback = await checkShortAnswer(lesson, path, question, answer, locale, controller.signal);
      if (!controller.signal.aborted) {
        onResult(feedback);
        setStatus("idle");
      }
    } catch {
      if (!controller.signal.aborted) setStatus("unavailable");
    } finally {
      if (controller.signal.aborted && !request.current) setStatus("idle");
      if (request.current === controller) request.current = null;
    }
  };

  return (
    <>
      {!result?.passed && (
        <EnglishReadingCheckButton
          ready={Boolean(answer.trim()) && currentStatus !== "checking"}
          label={currentStatus === "checking" ? t("checking") : submitted !== undefined ? t("again") : undefined}
          onCheck={submit}
          feedback={{ id }}
        />
      )}
      <div id={id} role="status" className="text-base">
        {currentStatus === "unavailable" && <p className="mt-3 text-center">{t("unavailable")}</p>}
        {currentStatus === "idle" && result && (
          <div className="mt-4 space-y-2 rounded-2xl bg-[#EDF4FC] p-4">
            <p className="font-semibold text-[#045E96]">
              {result.issue ? t(result.issue, { range }) : t(result.passed ? "passed" : "revise")}
            </p>
            {result.criteria && (
              <ul className="space-y-1">
                {Object.entries(result.criteria).map(([key, met]) => (
                  <li key={key} className="flex gap-2">
                    <span aria-hidden className={met ? "text-green-800" : "text-amber-900"}>{met ? "✓" : "○"}</span>
                    <span><span className="sr-only">{t(met ? "met" : "missing")} </span>{t(key)}</span>
                  </li>
                ))}
              </ul>
            )}
            {result.hint && <p className="font-medium">{result.hint}</p>}
          </div>
        )}
      </div>
    </>
  );
}
