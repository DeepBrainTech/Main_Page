"use client";

import ResultCard from "../test-ui/ResultCard";

import { QuestRunContext } from "../quest/QuestRunContext";

import { useContext } from "react";
import { useFormatter, useTranslations } from "next-intl";
import {
  SET_SIZES,
  STERNBERG_LEVELS,
  TRIAL_COUNT,
  type SternbergLevel,
  type SternbergResult,
  type SternbergResults,
} from "./sternbergMemoryMetrics";

interface SternbergResultPanelProps {
  level: SternbergLevel;
  result: SternbergResult;
  results: SternbergResults;
  onStartLevel: (level: SternbergLevel) => void;
  onClose: () => void;
}

export default function SternbergResultPanel({
  level,
  result,
  results,
  onStartLevel,
  onClose,
}: SternbergResultPanelProps) {
  const quest = useContext(QuestRunContext);
  const t = useTranslations("test.memory");
  const format = useFormatter();
  const nextLevel = STERNBERG_LEVELS.find((option) => option !== level && !results[option]?.valid);
  const levelLabel = (option: SternbergLevel) => t("sternbergLevelTitle", { level: option, size: SET_SIZES[option] });
  const formattedTime = (value: number) => format.number(value, { maximumFractionDigits: 0 });
  const typical = result.typicalRt === null
    ? t("sternbergUnavailable")
    : t("sternbergMs", { value: formattedTime(result.typicalRt) });


  const summary = [
    [t("sternbergAccuracyLabel"), format.number(result.accuracy / 100, { style: "percent" })],
    [t("sternbergIncorrect"), TRIAL_COUNT - result.correct],
    [t("sternbergTypicalRt"), typical],
  ];
  const details = [
    [t("sternbergCorrect"), t("sternbergOutOf", { correct: result.correct, total: TRIAL_COUNT })],
    [t("sternbergAnswered"), t("sternbergOutOf", { correct: result.answered, total: TRIAL_COUNT })],
    [t("sternbergMisses"), result.misses],
    [t("sternbergFalseAlarms"), result.falseAlarms],
    [t("sternbergFalseAlarmRate"), format.number(result.falseAlarmRate, { style: "percent" })],
    [t("sternbergTypicalRt"), typical],
  ];

  return (
    <ResultCard questScore={result.valid ? { ...result, total: TRIAL_COUNT, averageMs: result.meanRt } : null}
      title={levelLabel(level)} stars={result.stars} notice={!result.valid && t("sternbergInvalid")}
      summary={summary} details={details}>
      <button type="button" onClick={onClose}>
        {t("sternbergDone")}
      </button>
      <button type="button" onClick={() => onStartLevel(level)}>
        {t("sternbergRetry")}
      </button>
      {!quest && nextLevel && (
        <button type="button" onClick={() => onStartLevel(nextLevel)}>
          {t("sternbergPlayLevel", { level: nextLevel })}
        </button>
      )}
    </ResultCard>
  );
}
