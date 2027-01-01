"use client";

import { useMixedQuestion } from "../quest/QuestRunContext";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { preload } from "react-dom";
import { useTranslations } from "next-intl";
import CognitiveTestFrame from "../test-ui/CognitiveTestFrame";
import CognitiveTestReadyButton from "../test-ui/CognitiveTestReadyButton";
import MemoryAnswerOptions from "../test-ui/MemoryAnswerOptions";
import StimulusShapeIcon from "../test-ui/StimulusShapeIcon";
import { sternbergShapes } from "../test-ui/stimulusShapes";
import { formatTimerMmSs } from "../test-ui";
import { fullScreenChoiceButtonClass, fullScreenGoldButtonClass, fullScreenMainButtonClass } from "../test-ui/testTheme";
import SternbergResultPanel from "./SternbergResultPanel";
import { useSternbergResults } from "./SternbergResultsContext";
import {
  buildSternbergTrials,
  DELAY_MS,
  ITEM_MS,
  scoreSternbergLevel,
  TRIAL_COUNT,
  type SternbergLevel,
  type SternbergResponse,
  type SternbergResult,
  type SternbergShape,
} from "./sternbergMemoryMetrics";
import styles from "./SternbergMemoryScanning.module.css";

interface SternbergMemoryScanningProps {
  onComplete: () => void;
  dateOfBirth?: string | null;
  level?: SternbergLevel;
}

type Stage = "intro" | "memorize" | "delay" | "probe" | "answered" | "result";

const FRAME_PREVIEW_MS = 200;

function StimulusIcon({ symbol }: { symbol?: SternbergShape }) {
  return (
    <span className={styles.icon} data-sternberg-frame="" aria-hidden={symbol === undefined ? true : undefined}>
      {symbol !== undefined && (
        <>
          <StimulusShapeIcon shape={symbol} />
          <span className="sr-only">{symbol}</span>
        </>
      )}
    </span>
  );
}

export default function SternbergMemoryScanning({
  onComplete,
  dateOfBirth,
  level: initialLevel = 1,
}: SternbergMemoryScanningProps) {
  const mixed = useMixedQuestion();
  const t = useTranslations("test.memory");
  const tTest = useTranslations("test");
  const gameDetails = useTranslations("gameDetails");
  const promptRef = useRef<HTMLParagraphElement>(null);
  const practiceHeading = useRef<HTMLHeadingElement>(null);
  const continueRef = useRef<HTMLButtonElement>(null);
  const [level, setLevel] = useState(initialLevel);
  const [practice, setPractice] = useState(!mixed);
  const [stage, setStage] = useState<Stage>(mixed ? "memorize" : "intro");
  const [trials, setTrials] = useState<ReturnType<typeof buildSternbergTrials>>(() => mixed ? buildSternbergTrials(level) : []);
  const [trialIndex, setTrialIndex] = useState(0);
  const [itemIndex, setItemIndex] = useState<number | null>(null);
  const [response, setResponse] = useState<SternbergResponse | null>(null);
  const [result, setResult] = useState<SternbergResult | null>(null);
  const responses = useRef<SternbergResponse[]>([]);
  const probeStartedAt = useRef<number | null>(null);
  const roundAdvanced = useRef(false);
  const trial = trials[trialIndex];
  const isAnswered = stage === "answered";
  const showProbe = stage === "probe" || isAnswered;
  const storedResults = useSternbergResults();
  const recordResult = storedResults?.recordResult;

  useEffect(() => {
    Object.values(sternbergShapes).forEach((src) => preload(src, { as: "image", crossOrigin: "anonymous" }));
  }, []);

  const start = (nextLevel: SternbergLevel, isPractice = false) => {
    responses.current = [];
    roundAdvanced.current = false;
    setLevel(nextLevel);
    setPractice(isPractice);
    // Use a present trial for the guided example, regardless of the chosen level.
    const nextTrials = buildSternbergTrials(nextLevel);
    setTrials(isPractice ? nextTrials.filter(({ isTarget }) => isTarget).slice(0, 1) : nextTrials);
    setTrialIndex(0);
    setItemIndex(null);
    setResponse(null);
    setResult(null);
    setStage("memorize");
  };

  const prepareLevel = (nextLevel: SternbergLevel) => {
    setLevel(nextLevel);
    setResult(null);
    setTrials([]);
    setPractice(true);
    setStage("intro");
  };

  const selectAnswer = (answer: boolean) => {
    const startedAt = probeStartedAt.current;
    const rtMs = startedAt === null ? null : performance.now() - startedAt;
    setResponse((current) => {
      if (current?.answer === answer) return current;
      return { isTarget: trial.isTarget, answer, rtMs };
    });
    setStage("answered");
  };

  const advanceRound = () => {
    if (!isAnswered || !response || roundAdvanced.current) return;
    roundAdvanced.current = true;
    if (mixed?.answer(response.answer === trial.isTarget)) return;
    responses.current.push(response);
    if (trialIndex + 1 === TRIAL_COUNT) {
      const completed = scoreSternbergLevel(level, responses.current, dateOfBirth);
      recordResult?.(level, completed);
      setResult(completed);
      setStage("result");
      return;
    }

    setTrialIndex(trialIndex + 1);
    setItemIndex(null);
    setResponse(null);
    setStage("memorize");
  };

  useLayoutEffect(() => {
    if (stage === "memorize") {
      const nextIndex = itemIndex === null ? 0 : itemIndex + 1;
      const timer = window.setTimeout(() => {
        if (nextIndex === trial.memorySet.length) setStage("delay");
        else setItemIndex(nextIndex);
      }, itemIndex === null ? FRAME_PREVIEW_MS : ITEM_MS);
      return () => window.clearTimeout(timer);
    }

    if (stage === "delay") {
      const timer = window.setTimeout(() => setStage("probe"), DELAY_MS);
      return () => window.clearTimeout(timer);
    }
  }, [itemIndex, stage, trial]);

  useLayoutEffect(() => {
    if (!showProbe || practice) return;
    roundAdvanced.current = false;
    const frame = window.requestAnimationFrame(() => {
      probeStartedAt.current = performance.now();
    });
    return () => {
      window.cancelAnimationFrame(frame);
      probeStartedAt.current = null;
    };
  }, [practice, showProbe]);

  useEffect(() => {
    if (stage === "intro" && document.activeElement === document.body) practiceHeading.current?.focus();
    if (stage === "memorize" || stage === "probe") promptRef.current?.focus();
    if (stage === "answered") (practice ? practiceHeading : continueRef).current?.focus();
  }, [practice, stage]);

  const progress = practice ? 0 : Math.min(TRIAL_COUNT, trialIndex + 1);
  const selectedChoiceClass = practice ? "border-[#d25244] bg-[#fdefed]" : "border-[#ffb42380] bg-[#fff0b6]";
  const answerOptions = (
    <MemoryAnswerOptions onReset={practice ? () => start(level, true) : undefined}>
      {[true, false].map((answer) => {
        const selected = isAnswered && response?.answer === answer;
        const correctChoice = practice && selected && trial.isTarget === answer;
        const selectedClass = correctChoice
          ? "border-[#7ccf00] bg-[#7ccf001a] shadow-[0_2px_2px_2px_#7ccf0080]"
          : selected
            ? selectedChoiceClass
            : "border-[#ffb42380] bg-white shadow-[0_4px_4px_#ffb42340] enabled:hover:bg-[#fff7dd]";
        return (
          <button
            key={String(answer)}
            type="button"
            aria-pressed={selected}
            className={`${fullScreenChoiceButtonClass} ${selectedClass}`}
            onClick={() => selectAnswer(answer)}
          >
            {t(answer ? "sternbergAnswerYes" : "sternbergAnswerNo")}
          </button>
        );
      })}
    </MemoryAnswerOptions>
  );

  return (
    <CognitiveTestFrame title={t("sternbergTitle")} current={progress} total={TRIAL_COUNT} practice={practice} onClose={onComplete}>
      {practice && (
        <div className="mt-3 space-y-3">
          <h2 ref={practiceHeading} tabIndex={-1} className="text-xl font-medium outline-none">{gameDetails("howToPlay")}</h2>
          <p>{t("sternbergIntro")}</p>
        </div>
      )}

      {stage === "intro" && (
        <button
          type="button"
          data-modal-autofocus
          className={`${fullScreenMainButtonClass} ${fullScreenGoldButtonClass} ${styles.practiceGap} self-center`}
          onClick={() => start(level, true)}
        >
          {tTest("startPractice")}
        </button>
      )}

      {trial && stage !== "result" && (
        <div
          className={`${practice ? styles.practiceGap : styles.formalGap} grid justify-items-center gap-6 text-center`}
          data-sternberg-stimulus={stage === "delay" ? "delay" : undefined}
        >
          {stage !== "delay" && (
            <p ref={promptRef} tabIndex={-1} className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 font-medium outline-none">
              {t(showProbe ? "sternbergProbeQuestion" : "sternbergMemorizeLabel")}
              {stage === "memorize" && (
                <span className="min-w-[4.125rem] rounded-full bg-[#2478dc] px-3 py-0.5 font-semibold tabular-nums text-white">
                  {formatTimerMmSs(itemIndex === null
                    ? trial.memorySet.length * ITEM_MS + FRAME_PREVIEW_MS
                    : (trial.memorySet.length - itemIndex) * ITEM_MS)}
                </span>
              )}
            </p>
          )}

          {stage === "memorize" && (
            <div className={styles.iconRow}>
              {trial.memorySet.map((symbol, index) => (
                <div key={index} data-sternberg-stimulus={index === itemIndex ? "memorize" : undefined}>
                  <StimulusIcon symbol={index === itemIndex ? symbol : undefined} />
                </div>
              ))}
            </div>
          )}
          {showProbe && (
            <div data-sternberg-stimulus={stage === "probe" ? "probe" : "answered"}>
              <StimulusIcon symbol={trial.probe} />
            </div>
          )}
          {practice && showProbe && (
            <div className="mt-8 space-y-3">
              {answerOptions}
              {response && (
                <p role="status" className="text-sm">
                  {t(response.answer === response.isTarget ? "practiceFeedbackCorrect" : "practiceFeedbackWrong")}
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {practice && (
        <div className="mt-auto pt-8 text-center">
          <CognitiveTestReadyButton
            disabled={!isAnswered}
            onClick={() => start(level)}
          >
            {t("sternbergReady")}
          </CognitiveTestReadyButton>
        </div>
      )}

      {!practice && showProbe && (
        <div className="mt-auto grid w-full justify-items-center gap-[clamp(2rem,9.88dvh,5rem)] pt-8">
          {answerOptions}
          <button
            ref={continueRef}
            type="button"
            className={`${fullScreenMainButtonClass} ${fullScreenGoldButtonClass} text-base focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-[#1c65b5]`}
            disabled={!isAnswered}
            onClick={advanceRound}
          >
            {gameDetails("next")}
          </button>
        </div>
      )}

      {result && (
        <div className="mt-8">
          <SternbergResultPanel
            level={level}
            result={result}
            results={storedResults?.results ?? { [level]: result }}
            onStartLevel={prepareLevel}
            onClose={onComplete}
          />
        </div>
      )}
    </CognitiveTestFrame>
  );
}
