import ResultCard from "../test-ui/ResultCard";
import { useFormatter, useTranslations } from "next-intl";
import type { TestLevel } from "../testGames";
import { trialCount, type conflictReport } from "./conflictMetrics";

export default function ConflictResultPanel({ game, level, report, onClose }: {
  level: TestLevel;
  game: "flanker" | "stroop";
  report: ReturnType<typeof conflictReport>;
  onClose: () => void;
}) {
  const t = useTranslations("test.focus");
  const test = useTranslations("test");
  const format = useFormatter();
  const percent = (value: number) => format.number(value, { style: "percent", maximumFractionDigits: 1 });
  const time = (value: number | null) => value === null ? "—" : format.number(value, { style: "unit", unit: "millisecond", maximumFractionDigits: 0 });

  return (
    <ResultCard questScore={report.valid ? {
        ...report.overall,
        total: trialCount,
        stars: report.stars,
      } : null} title={t(game === "stroop" ? "stroopResult" : "flankerResult")} stars={report.stars}
      notice={report.stars === null && (report.valid ? test("reaction.ageUnavailable") : t("conflictInvalid"))}
      subtitle={<div className="text-center">
        <p>{test("gameHub.level", { level })} {t(game + "Levels." + level)}</p>
        {report.ageBand && <p>{t("conflictAgeBand", { band: report.ageBand })}</p>}
      </div>}
      summary={[
        [test("reaction.choiceCorrectResponses"), report.overall.correct + "/" + trialCount],
        [test("reaction.choiceAccuracy"), percent(report.overall.accuracy)],
      ]}
      details={[
        ...report.byCondition.flatMap(row => {
          const condition = t(`conflictType.${row.condition}`);
          return [
            [condition + " / " + test("reaction.choiceAccuracy"), percent(row.accuracy)],
            [condition + " / " + t("conflictMedian"), time(row.median)],
          ];
        }),
        [t("conflictAccuracyEffect"), t("conflictPoints", { value: Math.round(report.accuracyInterference * 100) })],
        ...Object.entries(report.effects ?? {}).map(([key, value]) => [
          t(key === "totalEffect" ? game + "TotalEffect" : "conflictEffects." + key), time(value),
        ]),
      ]}
      extra={<>
        <p>{t("conflictOmissions", { count: report.omissions })}</p>
        {!report.effects && <p>{t("conflictInsufficient")}</p>}
      </>}>
      <button type="button" onClick={onClose}>{test("reaction.done")}</button>
    </ResultCard>
  );
}
