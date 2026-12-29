import ResultCard from "./ResultCard";

import type { ReactNode } from "react";
import { useFormatter, useTranslations } from "next-intl";
import type { reasoningReport } from "./reasoningMetrics";

export default function ReasoningResult({ report, title, onClose, children, metrics }: {
  metrics?: ReactNode;
  children?: ReactNode;
  title: string;
  report: Pick<ReturnType<typeof reasoningReport>, "valid" | "stars" | "ageBand" | "median" | "accuracy" | "averageMs"> & { correct?: number };
  onClose: () => void;
}) {
  const t = useTranslations("test.logic");
  const test = useTranslations("test");
  const format = useFormatter();

  const time = (value: number | null) => value === null ? test("quest.result.unavailable")
    : format.number(value, { style: "unit", unit: "millisecond", maximumFractionDigits: 0 });
  return (
    <ResultCard questScore={report.valid ? {
        ...report,
        correct: report.correct ?? Math.round(report.accuracy * 10),
        total: 10,
      } : null}
      title={title} stars={report.stars} ageBand={report.ageBand}
      summary={[
        [test("reaction.choiceAccuracy"), format.number(report.accuracy, { style: "percent" })],
        ...(report.correct === undefined ? [] : [[test("reaction.choiceCorrectResponses"), report.correct + "/10"]]),
        [t("median"), time(report.median)],
      ]}
      details={[[test("quest.result.averageTime"), time(report.averageMs)]]}
      extra={metrics || children ? <>{metrics}{children}</> : undefined}>
      <button type="button" onClick={onClose}>{test("reaction.done")}</button>
    </ResultCard>
  );
}
