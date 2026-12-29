"use client";

import ResultCard from "../test-ui/ResultCard";


import { useFormatter, useTranslations } from "next-intl";
import type { TestLevel } from "../testGames";
import { CHANGE_DETECTION_TRIALS, type ChangeDetectionResult } from "./changeDetectionMetrics";

interface ChangeDetectionResultPanelProps {
  level: TestLevel;
  result: ChangeDetectionResult;
  onRetry: () => void;
  onClose: () => void;
}

export default function ChangeDetectionResultPanel({ level, result, onRetry, onClose }: ChangeDetectionResultPanelProps) {
  const t = useTranslations("test.memory");
  const format = useFormatter();
  const percent = (value: number) => format.number(value, { style: "percent" });
  const outOf = (value: number) => t("cdOutOf", { value, total: CHANGE_DETECTION_TRIALS });
  const typicalTime = result.medianRt === null
    ? t("cdUnavailable")
    : t("cdMilliseconds", { value: format.number(result.medianRt, { maximumFractionDigits: 0 }) });
  const task = t(level === 1 ? "cdColorChange" : level === 2 ? "cdPositionChange" : "cdBindingChange");


  const summary = [
    [t("cdAccuracy"), percent(result.accuracy)],
    [t("cdIncorrect"), CHANGE_DETECTION_TRIALS - result.correct],
    [t("cdMedianRt"), typicalTime],
  ];
  const details = [
    [t("cdCorrect"), outOf(result.correct)],
    [t("cdAnswered"), outOf(result.answered)],
    [t("cdMisses"), result.misses],
    [t("cdFalseAlarms"), result.falseAlarms],
    [t("cdHitRate"), percent(result.hitRate)],
    [t("cdFalseAlarmRate"), percent(result.falseAlarmRate)],
    [t("cdKScore"), format.number(result.k, { maximumFractionDigits: 2 })],
    [t("cdMedianRt"), typicalTime],
  ];

  return (
    <ResultCard questScore={result.valid ? { ...result, total: CHANGE_DETECTION_TRIALS } : null}
      title={t("cdLevelTitle", { level, task })} stars={result.stars} notice={!result.valid && t("cdInvalid")}
      summary={summary} details={details}>
      <button type="button" onClick={onClose}>{t("cdDone")}</button>
      <button type="button" onClick={onRetry}>{t("cdRetry")}</button>
    </ResultCard>
  );
}
