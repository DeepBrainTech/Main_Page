"use client";

import ResultCard from "../test-ui/ResultCard";


import { useFormatter, useTranslations } from "next-intl";
import type { TestLevel } from "../testGames";
import type { NBackResult } from "./nBackMetrics";

interface NBackResultPanelProps {
  level: TestLevel;
  result: NBackResult;
  onClose: () => void;
  onRetry: () => void;
}

export default function NBackResultPanel({ level, result, onClose, onRetry }: NBackResultPanelProps) {
  const t = useTranslations("test.memory");
  const format = useFormatter();
  const typicalTime = result.medianRt === null
    ? t("cdUnavailable")
    : t("cdMilliseconds", { value: format.number(result.medianRt, { maximumFractionDigits: 0 }) });
  const feedback = result.failedFalseAlarmLimit ? t("nBackFalseAlarmLimit")
    : result.valid ? t("cdFeedback", { stars: result.stars })
    : t("nBackCompletionLimit");
  const summary = [
    [t("cdAccuracy"), format.number(result.accuracy, { style: "percent", maximumFractionDigits: 0 })],
    [t("cdIncorrect"), result.misses + result.falseAlarms],
    [t("cdMedianRt"), typicalTime],
  ];
  const details = [
    [t("cdCorrect"), t("cdOutOf", { value: result.correct, total: result.completed })],
    [t("nBackMissedMatches"), result.misses],
    [t("nBackIncorrectClicks"), result.falseAlarms],
    [t("cdMedianRt"), typicalTime],
  ];

  return (
    <ResultCard questScore={result.valid ? { ...result, total: result.completed } : null}
      title={t("nBackReportTitle", { level })} stars={result.stars} notice={!result.valid && feedback}
      summary={summary} details={details} extra={t("nBackReportDisclaimer")}>
      <button type="button" onClick={onClose}>{t("cdDone")}</button>
      <button type="button" onClick={onRetry}>{t("cdRetry")}</button>
    </ResultCard>
  );
}
