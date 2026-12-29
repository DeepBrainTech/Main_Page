"use client";

import { useMixedQuestion } from "../quest/QuestRunContext";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { TestLevel } from "../testGames";
import CognitiveTestFrame from "../test-ui/CognitiveTestFrame";
import CognitiveTestReadyButton from "../test-ui/CognitiveTestReadyButton";
import PracticeResetButton from "../test-ui/PracticeResetButton";
import { fullScreenChoiceButtonClass, fullScreenGoldButtonClass, fullScreenMainButtonClass } from "../test-ui/testTheme";
import NBackResultPanel from "./NBackResultPanel";
import {
  buildChallengeTrials,
  challengeNBackScore,
  buildNBackTrials,
  continueNBackPractice,
  exceedsNBackFalseAlarmLimit,
  NBACK_GRID_SIDE,
  NBACK_MIN_RESPONSE_MS,
  NBACK_RESPONSE_MS,
  NBACK_STIMULUS_MS,
  NBACK_TOTAL_TRIALS,
  scoreNBack,
  type NBackResponse,
  type NBackTrial,
} from "./nBackMetrics";
import styles from "./MemoryNBack.module.css";

interface MemoryNBackProps {
  onComplete: () => void;
  dateOfBirth?: string | null;
  level?: TestLevel;
}

type Phase = "intro" | "practice" | "formal" | "result";
type PracticeFeedback = "correct" | "wrong" | "wait";

function Stimulus({ value }: { value: number | null }) {
  const t = useTranslations("test.memory");
  const label = value === null ? t("nBackEmptyGrid") : t("nBackGridPosition", {
    row: Math.floor(value / NBACK_GRID_SIDE) + 1,
    column: value % NBACK_GRID_SIDE + 1,
  });

  return (
    <div
      className={styles.grid}
      role="img"
      aria-label={label}
      data-nback-stimulus={value ?? ""}
    >
      {Array.from({ length: NBACK_GRID_SIDE ** 2 }, (_, index) => (
        <span key={index} className={styles.cell} data-highlighted={index === value} />
      ))}
    </div>
  );
}

export default function MemoryNBack({ onComplete, dateOfBirth, level = 1 }: MemoryNBackProps) {
  const mixed = useMixedQuestion();
  const challenge = useTranslations("test.quest.challenge");
  const t = useTranslations("test.memory");
  const game = useTranslations("gameDetails");
  const [phase, setPhase] = useState<Phase>(mixed ? "formal" : "intro");
  const [trials, setTrials] = useState<NBackTrial[]>(() => mixed ? buildChallengeTrials(level, mixed.rounds) : []);
  const [index, setIndex] = useState(0);
  const [visible, setVisible] = useState(!!mixed);
  const [marked, setMarked] = useState(false);
  const [practicePassed, setPracticePassed] = useState(false);
  const [feedback, setFeedback] = useState<PracticeFeedback | null>(null);
  const [finishedResponses, setFinishedResponses] = useState<NBackResponse[]>([]);
  const responses = useRef<NBackResponse[]>([]);
  const onset = useRef<number | null>(null);
  const responseTime = useRef<number | null>(null);
  const instructions = useRef<HTMLHeadingElement>(null);
  const action = useRef<HTMLButtonElement>(null);
  const intro = phase === "intro";
  const practice = phase === "practice";
  const trial = trials[index];

  const begin = (isPractice: boolean) => {
    responses.current = [];
    setFinishedResponses([]);
    setTrials(buildNBackTrials(level, isPractice));
    setIndex(0);
    setPracticePassed(false);
    setFeedback(null);
    setMarked(false);
    setVisible(true);
    setPhase(isPractice ? "practice" : "formal");
  };

  const completeTrial = useCallback(() => {
    onset.current = null;
    if (mixed) {
      if (index >= level) responses.current.push({ trial, rtMs: responseTime.current });
      if (index + 1 === trials.length) return mixed.finish(challengeNBackScore(responses.current));
    } else if (!practice) {
      responses.current.push({ trial, rtMs: responseTime.current });
      if (exceedsNBackFalseAlarmLimit(responses.current) || index + 1 === trials.length) {
        setFinishedResponses([...responses.current]);
        setPhase("result");
        return;
      }
    }

    setFeedback(null);
    setMarked(false);
    setVisible(true);
    if (practice && index + 1 === trials.length) {
      setTrials(continueNBackPractice(level, trials));
      setIndex(level);
    } else {
      setIndex(index + 1);
    }
  }, [index, level, mixed, practice, trial, trials]);

  const markMatch = useCallback(() => {
    const started = onset.current;
    if ((mixed && index < level) || started === null || responseTime.current !== null) return;
    const elapsed = performance.now() - started;
    if (elapsed > NBACK_RESPONSE_MS) return;
    if (!practice && elapsed < NBACK_MIN_RESPONSE_MS) return;

    responseTime.current = elapsed;
    setMarked(true);
    if (practice) {
      setFeedback(index < level ? "wait" : trial.target ? "correct" : "wrong");
      if (trial.target) {
        setVisible(true);
        setPracticePassed(true);
      }
    } else if (!mixed && !trial.target && exceedsNBackFalseAlarmLimit([...responses.current, { trial, rtMs: elapsed }])) {
      completeTrial();
    }
  }, [completeTrial, index, level, mixed, practice, trial]);

  useLayoutEffect(() => {
    if ((phase !== "practice" && phase !== "formal") || !trial || practicePassed) return;

    let hideTimer: number | undefined;
    let finishTimer: number | undefined;
    responseTime.current = null;
    const frame = window.requestAnimationFrame(() => {
      onset.current = performance.now();
      hideTimer = window.setTimeout(() => setVisible(false), NBACK_STIMULUS_MS);
      finishTimer = window.setTimeout(completeTrial, NBACK_RESPONSE_MS);
    });
    return () => {
      window.cancelAnimationFrame(frame);
      window.clearTimeout(hideTimer);
      window.clearTimeout(finishTimer);
      onset.current = null;
    };
  }, [completeTrial, phase, practicePassed, trial]);

  useEffect(() => {
    if (phase === "practice") {
      instructions.current?.focus({ preventScroll: true });
    }
    if (phase === "formal") action.current?.focus({ preventScroll: true });
  }, [phase, practicePassed]);

  useEffect(() => {
    if (phase !== "practice" && phase !== "formal") return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
      if (event.target instanceof HTMLElement && event.target.closest("button, input, select, textarea, a, [contenteditable]") && event.target !== action.current) return;
      if (event.code !== "Space" && !(event.key === "Enter" && event.target === action.current)) return;
      event.preventDefault();
      if (!event.repeat) markMatch();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [markMatch, phase]);

  const feedbackKey = feedback === "correct" ? "practiceFeedbackCorrect"
    : feedback === "wrong" ? "practiceFeedbackWrong"
    : "practiceFeedbackWait";
  const primary = `${fullScreenMainButtonClass} ${fullScreenGoldButtonClass} ${styles.primary}`;
  const choice = `${fullScreenChoiceButtonClass} ${styles.choice}`;
  const stageValue = visible ? trial?.value ?? null : null;
  const result = phase === "result" ? scoreNBack(level, finishedResponses, dateOfBirth) : null;
  const progress = result?.completed ?? (phase === "formal" ? index + 1 : 0);

  return (
    <CognitiveTestFrame title={t("nBackTitle")} current={progress} challengeRound={Math.max(0, index - level + 1)} total={NBACK_TOTAL_TRIALS} practice={intro || practice} onClose={onComplete}>
      {intro && (
        <>
          <div className="mt-3 space-y-3 leading-[normal]">
            <h2 className="text-xl font-medium">{game("howToPlay")}</h2>
            <p>{t("nBackHowToPlaySequence")}</p>
            <p>{t("nBackIntroRule")}</p>
            <p className={styles.muted}>{t("nBackFixedLevelHint", { level })}</p>
          </div>
          <button type="button" data-modal-autofocus className={`${primary} ${styles.practiceStart} self-center`} onClick={() => begin(true)}>
            {t("nBackPracticeNow")}
          </button>
        </>
      )}

      {(practice || phase === "formal") && (
        <>
          <h2 ref={instructions} tabIndex={-1} className="mt-3 leading-[normal] outline-none">
            {t("nBackHintGrid", { level })}
          </h2>
          <div className={styles.sequence} data-nback-stage={phase}>
            <Stimulus value={stageValue} />
            <p className="font-medium">{t("nBackQuestion", { level })}</p>
            <p className={styles.muted}>{mixed && index < level
              ? challenge("memorize", { current: index + 1, total: level })
              : t("practiceStreamHint")}</p>
            <div className={styles.controls}>
              {practice && (
                <PracticeResetButton className="col-start-1 justify-self-end" onReset={() => begin(true)} />
              )}
              <button
                ref={action}
                type="button"
                className={choice}
                aria-disabled={!!mixed && index < level}
                aria-pressed={marked}
                data-feedback={practice ? feedback ?? undefined : undefined}
                onClick={markMatch}
              >
                {t("answerSame")}
              </button>
            </div>
            {practice && <p className={styles.feedback} role="status">{feedback && t(feedbackKey)}</p>}
          </div>
        </>
      )}

      {(intro || practice) && (
        <div className={styles.footer}>
          <CognitiveTestReadyButton disabled={!practicePassed} onClick={() => begin(false)}>
            {t("cdReady")}
          </CognitiveTestReadyButton>
        </div>
      )}

      {result && <NBackResultPanel level={level} result={result} onClose={onComplete} onRetry={() => begin(true)} />}
    </CognitiveTestFrame>
  );
}
