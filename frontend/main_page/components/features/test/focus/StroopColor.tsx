"use client";

import { showStroopFruit, useStroopFruits } from "./stroopFruits";
import { useEffect } from "react";
import { useTranslations } from "next-intl";
import type { TestLevel } from "../testGames";
import CognitiveTestFrame from "../test-ui/CognitiveTestFrame";
import CognitiveTestReadyButton from "../test-ui/CognitiveTestReadyButton";
import PracticeResetButton from "../test-ui/PracticeResetButton";
import { fullScreenChoiceButtonClass } from "../test-ui/testTheme";
import ConflictResultPanel from "./ConflictResultPanel";
import { trialCount } from "./conflictMetrics";
import { useConflictTrials } from "./useConflictTrials";
import { arrows, ink, options, practiceTrials, scoredTrials, stroopReport, type Trial } from "./stroopMetrics";
import shared from "./ConflictTask.module.css";
import styles from "./StroopColor.module.css";

const keys = {
  apple: "a", banana: "b", orange: "o", lemon: "l",
  red: "r", blue: "b", green: "g", yellow: "y",
  up: "arrowup", down: "arrowdown", left: "arrowleft", right: "arrowright",
};

function Stimulus({ level, trial }: { level: TestLevel; trial: Trial }) {
  const t = useTranslations("test.focus");
  const { answer, distractor } = trial;
  const word = distractor ? t(`stroopWord.${distractor}`) : "STROOP";
  if (level === 1) {
    return (
      <div className={styles.fruit}>
        <span className="flex" ref={node => {
          if (node) showStroopFruit(node, answer, t(`stroopOption.${answer}`));
        }} />
        <span>{word}</span>
      </div>
    );
  }
  if (level === 2) {
    return <span className={styles.ink} style={{ color: ink[answer as keyof typeof ink] }}>{word}</span>;
  }
  return (
    <span className={styles.direction} data-position={distractor ?? "center"} style={{ gridArea: distractor ?? "center" }}>
      {t(`stroopWord.${answer}`)}
    </span>
  );
}

export default function StroopColor({ onComplete, dateOfBirth, level = 1 }: {
  onComplete: () => void;
  dateOfBirth?: string | null;
  level?: TestLevel;
}) {
  const t = useTranslations("test.focus");
  const game = useTranslations("gameDetails");
  const test = useTranslations("test");
  const fruit = useStroopFruits(level === 1);
  const {
    practice, trials, responses, trial, finished, between, correct, passed, last, practiceHeading, retry, respond, start,
  } = useConflictTrials(() => practiceTrials(level), () => scoredTrials(level), level === 1 ? 0 : 3, fruit.ready);

  const choices = options[level];

  useEffect(() => {
    if (finished) return;
    function handleKey(event: KeyboardEvent) {
      if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
      const choice = choices.find(option => keys[option] === event.key.toLowerCase());
      if (!choice) return;
      event.preventDefault();
      if (!event.repeat) respond(choice);
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [choices, finished, respond]);

  return (
    <CognitiveTestFrame title={t("stroopTitle")} current={practice ? 0 : responses.length}
      total={trialCount} practice={practice} onClose={onComplete}>
      {!practice && finished ? (
        <ConflictResultPanel game="stroop" report={stroopReport(level, responses, dateOfBirth)} onClose={onComplete} />
      ) : (
        <div className={`${shared.task} ${level === 3 ? styles.spatialTask : ""} flex flex-col items-center justify-between gap-8`}>
          <div className="flex w-full flex-col items-center">
            <div className="mt-2 w-full space-y-3">
              <h2 ref={practiceHeading} tabIndex={-1} className="text-xl font-medium outline-none">{practice ? game("howToPlay") : t(`stroopPrompts.${level}`)}</h2>
              {practice && <p>{t(`stroopRules.${level}`)}</p>}
            </div>
            <div className={`${shared.board} ${styles.board}`} data-practice={practice} data-level={level}>
              {level === 3 && options[3].map(position => (
                <span key={position} className={styles.directionFrame} style={{ gridArea: position }} aria-hidden="true" />
              ))}
              {!fruit.ready && (fruit.failed ? (
                <button type="button" className={fullScreenChoiceButtonClass} onClick={fruit.retry}>{t("stroopRetry")}</button>
              ) : <p role="status">{t("loading")}</p>)}
              {fruit.ready && trial && !between && <Stimulus level={level} trial={trial} />}
              {practice && (between || finished) && (
                <p role="status" className={last.correct ? "text-emerald-700" : "text-red-700"}>
                  {t(last.correct ? "practiceFeedbackCorrect" : "practiceFeedbackWrong")}
                </p>
              )}
            </div>
            {practice && finished && (
              <div className="mt-4 text-center">
                <p>{t("conflictPracticeScore", { correct, total: trials.length })}</p>
                {!passed && <p className="mt-2">{t("conflictRetry")}</p>}
              </div>
            )}
          </div>
          <div className={`${shared.controls} flex w-full max-w-[34.5rem] flex-col items-center justify-between`}>
            <div className={styles.choices}>
              {choices.map(choice => (
                <button key={choice} type="button" disabled={between || finished || !fruit.ready}
                  className={`${fullScreenChoiceButtonClass} ${shared.choice}`} onClick={() => respond(choice)}>
                  {choice in arrows && <span aria-hidden="true">{arrows[choice as keyof typeof arrows]} </span>}
                  {t(`stroopOption.${choice}`)}
                </button>
              ))}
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
