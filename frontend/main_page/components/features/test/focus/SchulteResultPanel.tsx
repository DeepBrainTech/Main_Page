import ResultCard from "../test-ui/ResultCard";
import { useFormatter, useTranslations } from "next-intl";
import type { TestLevel } from "../testGames";
import { gridSizes, type schulteReport } from "./schulteMetrics";

export default function SchulteResultPanel({ level, report, onClose }: {
  level: TestLevel;
  report: ReturnType<typeof schulteReport>;
  onClose: () => void;
}) {
  const size = gridSizes[level];
  const t = useTranslations("test.focus");
  const test = useTranslations("test");
  const format = useFormatter();
  const time = (value: number) => format.number(value, { style: "unit", unit: "second", maximumFractionDigits: 2 });

  return (
    <ResultCard questScore={report.accuracy >= 0.8 ? { stars: report.stars, correct: size * size * report.times.length, total: size * size * report.times.length + report.errors, averageMs: report.average * 1000 } : null}
      title={t("schulteResult")} stars={report.stars}
      notice={report.stars === null && (report.accuracy < 0.8 ? t("schulteLowAccuracy") : test("reaction.ageUnavailable"))}
      subtitle={<p>{t("schulteLevel", { level, size: size + "\u00d7" + size })}</p>}
      summary={[
        [t("schulteAverage"), time(report.average)],
        [test("reaction.choiceAccuracy"), format.number(report.accuracy, { style: "percent", maximumFractionDigits: 1 })],
        [t("schulteErrors"), report.errors],
      ]}
      details={[
        ...report.times.map((seconds, index) => [t("schulteTrial", { count: index + 1 }), time(seconds)]),
        [t("schulteEfficiency"), t("schulteRate", { value: format.number(report.efficiency, { maximumFractionDigits: 2 }) })],
        [t("schulteStability"), time(report.stability)],
      ]}
      extra={report.ageBand && t("conflictAgeBand", { band: report.ageBand })}>
      <button type="button" onClick={onClose}>{test("reaction.done")}</button>
    </ResultCard>
  );
}
