import ResultCard from "../test-ui/ResultCard";
import { useFormatter, useTranslations } from "next-intl";
import { SCORED_TRIALS, type scoreSimpleReaction } from "./simpleReactionMetrics";

export default function SimpleReactionResultPanel({
  result,
  onClose,
}: {
  result: ReturnType<typeof scoreSimpleReaction>;
  onClose: () => void;
}) {
  const t = useTranslations("test.reaction");
  const format = useFormatter();
  const time = (value: number | null) => value === null
    ? t("unavailable")
    : t("milliseconds", { value: format.number(value, { maximumFractionDigits: 0 }) });

  const summary = [
    [t("medianRt"), time(result.median)],
    [t("validTrials"), t("validTrialCount", { count: result.validCount, total: SCORED_TRIALS })],
    [t("falseStarts"), format.number(result.falseStarts)],
  ];
  const details = [
    [t("fastestRt"), time(result.fastest)],
    [t("slowestRt"), time(result.slowest)],
    [t("rtRange"), time(result.range)],
  ];

  return (
    <ResultCard questScore={!result.invalidReason ? { stars: result.stars, correct: result.validCount, total: SCORED_TRIALS, averageMs: result.averageMs } : null}
      title={t("resultTitle")} stars={result.stars}
      notice={(result.invalidReason || result.stars === null) && t(result.invalidReason ?? "ageUnavailable")}
      summary={summary} details={details}
      extra={result.ageBand && t("ageBand", { band: result.ageBand })}>
      <button type="button" onClick={onClose}>{t("done")}</button>
    </ResultCard>
  );
}
