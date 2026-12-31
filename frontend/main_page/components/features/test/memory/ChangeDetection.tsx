"use client";

import { useMixedQuestion } from "../quest/QuestRunContext";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { TestLevel } from "../testGames";
import { formatTimerMmSs } from "../test-ui";
import CognitiveTestFrame from "../test-ui/CognitiveTestFrame";
import CognitiveTestReadyButton from "../test-ui/CognitiveTestReadyButton";
import MemoryAnswerOptions from "../test-ui/MemoryAnswerOptions";
import {
  fullScreenChoiceButtonClass,
  fullScreenGoldButtonClass,
  fullScreenMainButtonClass,
} from "../test-ui/testTheme";
import ChangeDetectionResultPanel from "./ChangeDetectionResultPanel";
import {
  buildChangeDetectionTrials,
  CHANGE_DELAY_MS,
  CHANGE_DETECTION_TRIALS,
  CHANGE_PRACTICE_TRIALS,
  CHANGE_SAMPLE_MS,
  scoreChangeDetection,
  type ChangeDetectionResult,
  type ChangeResponse,
  type ChangeTrial,
} from "./changeDetectionMetrics";
import styles from "./ChangeDetection.module.css";

interface ChangeDetectionProps {
  onComplete: () => void;
  dateOfBirth?: string | null;
  level?: TestLevel;
}

type Stage = "intro" | "sample" | "delay" | "probe" | "feedback" | "result";

const COLORS = [
  "#cb0b0a", "#f588c8", "#ff9100", "#ffcf63", "#21873e",
  "#a3d571", "#3487d9", "#73d8ee", "#9677be", "#d1c4ff",
];

function ChangeBoard({ board, label }: { board: ChangeTrial["sample"]; label: string }) {
  return (
    <div role="img" aria-label={label} className={styles.board} data-change-board="colors">
      {board.map((token, index) => (
        <div className={styles.cell} key={index} data-change-cell={token ?? ""}>
          {token !== null && <span className={styles.token} style={{ backgroundColor: COLORS[token] }} />}
        </div>
      ))}
    </div>
  );
}

export default function ChangeDetection({ onComplete, dateOfBirth, level = 1 }: ChangeDetectionProps) {
  const mixed = useMixedQuestion();
  const t = useTranslations("test.memory");
  const tTest = useTranslations("test");
  const tGame = useTranslations("gameDetails");
  const promptRef = useRef<HTMLParagraphElement>(null);
  const practiceHeading = useRef<HTMLHeadingElement>(null);
  const nextRef = useRef<HTMLButtonElement>(null);
  const responseStart = useRef<number | null>(null);
  const roundAdvanced = useRef(false);
  const formalResponses = useRef<ChangeResponse[]>([]);
  const [practice, setPractice] = useState(!mixed);
  const [stage, setStage] = useState<Stage>(mixed ? "sample" : "intro");
  const [sampleRemainingMs, setSampleRemainingMs] = useState(CHANGE_SAMPLE_MS);
  const [trials, setTrials] = useState<ChangeTrial[]>(() => mixed ? buildChangeDetectionTrials(level, false, COLORS.length) : []);
  const [index, setIndex] = useState(0);
  const [selection, setSelection] = useState<ChangeResponse | null>(null);
  const [report, setReport] = useState<ChangeDetectionResult | null>(null);
  const trial = trials[index];
  const isFeedback = stage === "feedback";
  const practiceDone = practice && isFeedback && index + 1 === trials.length;
  const canAdvance = practice ? isFeedback && !practiceDone : stage === "probe" && selection !== null;

  const start = (isPractice: boolean) => {
    formalResponses.current = [];
    setPractice(isPractice);
    setTrials(buildChangeDetectionTrials(level, isPractice, COLORS.length));
    setIndex(0);
    setSelection(null);
    setReport(null);
    setSampleRemainingMs(CHANGE_SAMPLE_MS);
    setStage("sample");
  };

  const selectAnswer = (answer: boolean) => {
    if (stage !== "probe") return;
    const started = responseStart.current;
    const rtMs = started === null ? null : performance.now() - started;
    setSelection((current) => current?.answer === answer ? current : { trial, answer, rtMs });
    if (practice) setStage("feedback");
  };

  const advanceRound = () => {
    if (!canAdvance || !selection || roundAdvanced.current) return;
    roundAdvanced.current = true;
    if (!practice) {
      if (mixed?.answer(selection.answer === trial.hasChange)) return;
      formalResponses.current.push(selection);
      if (index + 1 === trials.length) {
        setReport(scoreChangeDetection(level, formalResponses.current, dateOfBirth));
        setStage("result");
        return;
      }
    }

    setIndex(index + 1);
    setSelection(null);
    setSampleRemainingMs(CHANGE_SAMPLE_MS);
    setStage("sample");
  };

  useLayoutEffect(() => {
    if (stage === "delay") {
      const timer = window.setTimeout(() => setStage("probe"), CHANGE_DELAY_MS);
      return () => window.clearTimeout(timer);
    }
    if (stage !== "sample") return;

    const deadline = performance.now() + CHANGE_SAMPLE_MS;
    const updateCountdown = () => {
      const remainingMs = deadline - performance.now();
      if (remainingMs <= 0) {
        setStage("delay");
        return;
      }
      setSampleRemainingMs(remainingMs);
      timer = window.setTimeout(updateCountdown, remainingMs % 1000 || 1000);
    };
    let timer = window.setTimeout(updateCountdown, CHANGE_SAMPLE_MS % 1000 || 1000);
    return () => window.clearTimeout(timer);
  }, [stage, trial]);

  useLayoutEffect(() => {
    if (stage !== "probe") return;
    roundAdvanced.current = false;
    if (practice) return;

    const frame = window.requestAnimationFrame(() => {
      responseStart.current = performance.now();
    });
    return () => {
      window.cancelAnimationFrame(frame);
      responseStart.current = null;
    };
  }, [practice, stage]);

  useEffect(() => {
    if (stage === "sample" || stage === "probe") promptRef.current?.focus();
    if (isFeedback) practiceHeading.current?.focus({ preventScroll: true });
  }, [isFeedback, stage]);

  useEffect(() => {
    if (!practice && canAdvance) nextRef.current?.focus();
  }, [canAdvance, practice]);

  const total = practice ? CHANGE_PRACTICE_TRIALS : CHANGE_DETECTION_TRIALS;
  const progress = practice ? index + Number(isFeedback) : index + 1;
  const isSample = stage === "sample";
  const isDelay = stage === "delay";
  const showProbe = stage === "probe" || isFeedback;

  return (
    <CognitiveTestFrame title={t("cdTitle")} current={progress} total={total} practice={practice} onClose={onComplete}>
      {practice && (
        <div className="mt-3 space-y-3 leading-[normal]">
          <h2 ref={practiceHeading} tabIndex={-1} className="text-xl leading-[normal] font-medium outline-none">{tGame("howToPlay")}</h2>
          <p>{t("cdIntro")}</p>
        </div>
      )}

      {stage === "intro" && (
        <button
          type="button"
          data-modal-autofocus
          className={`${fullScreenMainButtonClass} ${fullScreenGoldButtonClass} ${styles.start} self-center`}
          onClick={() => start(true)}
        >
          {tTest("startPractice")}
        </button>
      )}

      {(isSample || isDelay || showProbe) && (
        <div data-change-stage={stage} data-practice={practice} className={`${styles.stage} grid w-full justify-items-center gap-5 text-center`}>
          <p ref={promptRef} tabIndex={-1} className="grid items-center font-medium outline-none">
            <span className={`col-start-1 row-start-1 flex flex-wrap items-center justify-center gap-3 ${showProbe ? "invisible" : ""}`}>
              {t("cdMemorize")}
              <span role="timer" className={`min-w-[4.125rem] rounded-full bg-[#2478dc] px-3 py-0.5 font-semibold tabular-nums text-white ${isDelay ? "invisible" : ""}`}>
                {formatTimerMmSs(sampleRemainingMs)}
              </span>
            </span>
            <span className={`col-start-1 row-start-1 ${showProbe ? "" : "invisible"}`}>{t("cdPrompt")}</span>
          </p>
          <ChangeBoard
            board={isDelay ? trial.sample.map(() => null) : showProbe ? trial.probe : trial.sample}
            label={t("cdBoard")}
          />

          <MemoryAnswerOptions
            onReset={practice ? () => start(true) : undefined}
            className={showProbe ? "" : "invisible"}
          >
            {[true, false].map((answer) => {
              const selected = selection?.answer === answer;
              const correct = isFeedback && answer === trial.hasChange;
              const selectedStyle = isFeedback ? "border-[#d25244] bg-[#fdefed]" : "border-[#ffb42380] bg-[#fff0b6]";
              const style = correct
                ? "border-[#7ccf00] bg-[#7ccf001a] shadow-[0_2px_2px_2px_#7ccf0080]"
                : selected
                  ? selectedStyle
                  : "border-[#ffb42380] bg-white shadow-[0_4px_4px_#ffb42340] enabled:hover:bg-[#fff7dd]";
              return (
                <button
                  key={String(answer)}
                  type="button"
                  aria-pressed={selected}
                  className={`${fullScreenChoiceButtonClass} ${style}`}
                  disabled={stage !== "probe"}
                  onClick={() => selectAnswer(answer)}
                >
                  {t(answer ? "cdAnswerChanged" : "cdAnswerNoChange")}
                </button>
              );
            })}
          </MemoryAnswerOptions>

          {isFeedback && (
            <p role="status" className="text-sm">
              {t(selection?.answer === trial.hasChange ? "practiceFeedbackCorrect" : "practiceFeedbackWrong")}
            </p>
          )}
        </div>
      )}

      {practice && !canAdvance && (
        <div className="mt-auto pt-8 text-center">
          <CognitiveTestReadyButton
            disabled={!practiceDone}
            onClick={() => start(false)}
          >
            {t("cdReady")}
          </CognitiveTestReadyButton>
        </div>
      )}

      {(practice ? canAdvance : showProbe) && (
        <div className="mt-auto pt-8 text-center">
          <button
            ref={nextRef}
            type="button"
            className={`${fullScreenMainButtonClass} ${fullScreenGoldButtonClass} text-base focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#1c65b5]`}
            disabled={!canAdvance}
            onClick={advanceRound}
          >
            {tGame("next")}
          </button>
        </div>
      )}

      {report && (
        <ChangeDetectionResultPanel result={report} onRetry={() => start(true)} onClose={onComplete} />
      )}
    </CognitiveTestFrame>
  );
}
