"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import type { TestLevel } from "../testGames";
import CognitiveTestFrame from "../test-ui/CognitiveTestFrame";
import CognitiveTestReadyButton from "../test-ui/CognitiveTestReadyButton";
import PracticeResetButton from "../test-ui/PracticeResetButton";
import { fullScreenChoiceButtonClass } from "../test-ui/testTheme";
import ConflictResultPanel from "./ConflictResultPanel";
import { useConflictTrials } from "./useConflictTrials";
import { trialCount } from "./conflictMetrics";
import shared from "./ConflictTask.module.css";
import {
  colors, practiceTrials, scoredTrials, flankerReport,
  type Target,
} from "./flankerMetrics";
import styles from "./FlankerTask.module.css";

const directions = ["left", "right"] as const;

function SymbolSlot({ target }: { target: Target | "—" | null }) {
  const t = useTranslations("test.focus");
  if (target === "left" || target === "right") {
    return (
      <span className={`${styles.symbol} ${styles.arrow} ${target === "left" ? styles.left : ""}`}
        role="img" aria-label={t(target === "left" ? "flankerLeft" : "flankerRight")} />
    );
  }
  if (target === null || target in colors) {
    const color = (target ?? "gray") as keyof typeof colors | "gray";
    return (
      <span className={styles.symbol}>
        <span className={styles.color}
          style={{ backgroundColor: color === "gray" ? "#8c919c" : colors[color] }}
          role="img" aria-label={t(`flankerColors.${color}`)} />
      </span>
    );
  }
  return <span className={styles.symbol}>{target}</span>;
}

export default function FlankerTask({ onComplete, dateOfBirth, level = 1 }: {
  onComplete: () => void;
  dateOfBirth?: string | null;
  level?: TestLevel;
}) {
  const t = useTranslations("test.focus");
  const game = useTranslations("gameDetails");
  const test = useTranslations("test");
  const { practice, trials, responses, trial, finished, between, correct, passed, last, practiceHeading, retry, respond, start } =
    useConflictTrials(() => practiceTrials(level), () => scoredTrials(level), level === 1 ? 0 : 3);

  const prompt = level === 1 ? t("flankerInstruction") : t(`flankerPrompts.${level}`);

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey || finished) return;
      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      event.preventDefault();
      if (!event.repeat) respond(event.key === "ArrowLeft" ? "left" : "right");
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [finished, respond]);

  return (
    <CognitiveTestFrame title={t("flankerTitle")} current={practice ? 0 : responses.length}
      total={trialCount} practice={practice} onClose={onComplete}>
      {!practice && finished ? (
        <ConflictResultPanel game="flanker" level={level} report={flankerReport(level, responses, dateOfBirth)} onClose={onComplete} />
      ) : (
        <div className={`${shared.task} flex flex-col items-center justify-between gap-8`}>
          <div className="flex w-full flex-col items-center">
            <div className="mt-2 w-full space-y-3">
              <h2 ref={practiceHeading} tabIndex={-1} className="text-xl font-medium outline-none">{practice ? game("howToPlay") : prompt}</h2>
              {practice && <p>{level === 1 ? t("flankerDesc") : t(`flankerMappings.${level}`)}</p>}
            </div>
            <div className={shared.board} data-practice={practice}
              data-aligned={level === 1 && !between && trial?.condition === "congruent"}
              data-direction={trial?.center}>
              {trial && !between && [trial.flank, trial.flank, trial.center, trial.flank, trial.flank].map((target, index) => (
                <SymbolSlot key={index} target={target ?? (level === 3 ? null : "—")} />
              ))}
              {practice && (between || finished) && (
                <p role="status" className={last.correct ? "text-emerald-700" : "text-red-700"}>
                  {t(last.correct ? "practiceFeedbackCorrect" : "practiceFeedbackWrong")}
                </p>
              )}
            </div>
            {practice && (
              <div className="mt-6 text-center">
                <p>{prompt}</p>
                {finished && <p className="mt-2">{t("conflictPracticeScore", { correct, total: trials.length })}</p>}
                {finished && !passed && <p className="mt-2">{t("conflictRetry")}</p>}
              </div>
            )}
          </div>
          <div className={`${shared.controls} flex w-full max-w-[34.5rem] flex-col items-center justify-between`}>
            <div className="flex flex-col items-center gap-3">
              <div className="flex gap-10">
                {directions.map(direction => (
                  <button key={direction} type="button" disabled={between || finished}
                    className={`${fullScreenChoiceButtonClass} ${shared.choice}`} onClick={() => respond(direction)}>
                    {t(direction === "left" ? "flankerLeft" : "flankerRight")}
                  </button>
                ))}
              </div>
              <p className="text-center text-[#8c919c]">{t("flankerShortcutHint")}</p>
            </div>
            {practice && finished && !passed && (
              <div ref={retry}><PracticeResetButton onReset={() => start(true)} /></div>
            )}
            {practice && (
              <CognitiveTestReadyButton disabled={!finished || !passed} onClick={() => start(false)}>
                {test("reaction.readyButton")}
              </CognitiveTestReadyButton>
            )}
          </div>
        </div>
      )}
    </CognitiveTestFrame>
  );
}
