import ResultCard from "./ResultCard";

import { useContext, type ReactNode } from "react";
import { QuestRunContext } from "../quest/QuestRunContext";
import { useFormatter, useTranslations } from "next-intl";
import type { TestLevel } from "../testGames";
import type { reasoningReport } from "./reasoningMetrics";

export default function ReasoningResult({ report, level, title, difficulty, onClose, children, metrics }: {
  metrics?: ReactNode;
  children?: ReactNode;
  title: string;
  difficulty: string;
  report: Pick<ReturnType<typeof reasoningReport>, "valid" | "stars" | "ageBand" | "median" | "accuracy" | "averageMs"> & { correct?: number };
  level: TestLevel;
  onClose: () => void;
}) {
  const t = useTranslations("test.logic");
  const test = useTranslations("test");
  const format = useFormatter();
  const quest = useContext(QuestRunContext);

  const time = (value: number | null) => value === null ? test("quest.result.unavailable")
    : format.number(value, { style: "unit", unit: "millisecond", maximumFractionDigits: 0 });
  return (
    <ResultCard questScore={report.valid ? {
        ...report,
        correct: report.correct ?? Math.round(report.accuracy * 10),
        total: 10,
      } : null}
      title={title} stars={report.stars}
      subtitle={!quest && <p className="text-center">{test("gameHub.level", { level })} {difficulty}</p>}
      notice={report.stars === null && (report.valid ? test("reaction.ageUnavailable") : t("incomplete"))}
      summary={[
        [test("reaction.choiceAccuracy"), format.number(report.accuracy, { style: "percent" })],
        ...(report.correct === undefined ? [] : [[test("reaction.choiceCorrectResponses"), report.correct + "/10"]]),
        [t("median"), time(report.median)],
      ]}
      details={[[test("quest.result.averageTime"), time(report.averageMs)]]}
      extra={<>
        {report.ageBand && <p>{test("focus.conflictAgeBand", { band: report.ageBand })}</p>}
        {metrics}
        {children}
      </>}>
      <button type="button" onClick={onClose}>{test("reaction.done")}</button>
    </ResultCard>
  );
}
