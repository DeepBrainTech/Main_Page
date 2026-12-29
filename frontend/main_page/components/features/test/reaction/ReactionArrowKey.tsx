"use client";

import Countdown from "../test-ui/Countdown";
import ResultCard from "../test-ui/ResultCard";
import { useMixedQuestion } from "../quest/QuestRunContext";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { preload } from "react-dom";
import { useFormatter, useTranslations } from "next-intl";
import type { TestLevel } from "../testGames";
import CognitiveTestFrame from "../test-ui/CognitiveTestFrame";
import CognitiveTestReadyButton from "../test-ui/CognitiveTestReadyButton";
import StimulusShapeIcon from "../test-ui/StimulusShapeIcon";
import { stimulusShapes } from "../test-ui/stimulusShapes";
import { fullScreenGoldButtonClass, fullScreenMainButtonClass } from "../test-ui/testTheme";
import {
  buildChoiceTrials, CHOICE_TRIAL_COUNT, choiceColors, choiceKeys, choiceLevels, scoreChoiceReaction,
  type ChoiceResponse, type ChoiceTarget, type Direction,
} from "./choiceReactionMetrics";
import styles from "./ReactionArrowKey.module.css";

type Stage = "intro" | "countdown" | "waiting" | "target" | "feedback" | "practiceDone" | "result";
type Run = {
  stage: Stage;
  practice: boolean;
  trials: ChoiceTarget[];
  responses: ChoiceResponse[];
  falseStarts: number;
  feedback: "correct" | "incorrect" | "early" | null;
  lastTarget?: ChoiceTarget;
  seconds: number;
};
const initialRun: Run = { stage: "intro", practice: true, trials: [], responses: [], falseStarts: 0, feedback: null, seconds: 3 };

export default function ReactionArrowKey({ onComplete, dateOfBirth, level = 1 }: {
  onComplete: () => void;
  dateOfBirth?: string | null;
  level?: TestLevel;
}) {
  const mixed = useMixedQuestion();
  const t = useTranslations("test.reaction");
  const test = useTranslations("test");
  const game = useTranslations("gameDetails");
  const format = useFormatter();
  const [run, setRun] = useState<Run>(() => mixed ? { ...initialRun, stage: "waiting", practice: false, trials: buildChoiceTrials(level, false) } : initialRun);
  const [virtualKeyboard, setVirtualKeyboard] = useState(true);
  const onset = useRef<number | null>(null);
  const focusStage = useRef<HTMLDivElement>(null);
  const practiceHeading = useRef<HTMLHeadingElement>(null);
  const retry = useRef<HTMLButtonElement>(null);
  const { stage, practice, responses, seconds } = run;
  const { targets, prompt, practicePass } = choiceLevels[level];
  const target = run.trials[responses.length];
  const passed = responses.filter(({ correct }) => correct).length >= practicePass;
  const intro = stage === "intro";
  const active = stage === "waiting" || stage === "target";
  const done = stage === "practiceDone";
  const report = stage === "result" ? scoreChoiceReaction(level, responses, dateOfBirth) : null;
  const time = (value: number | null) => value === null ? t("unavailable")
    : t("milliseconds", { value: format.number(value, { maximumFractionDigits: 0 }) });
  const keyLabel = (item: ChoiceTarget) => t("choiceKeyLabel", {
    key: choiceKeys[item.direction].key.toUpperCase(), arrow: choiceKeys[item.direction].arrow, target: t(item.label),
  });

  useEffect(() => {
    const images = new Set(targets.map(({ shape }) => stimulusShapes[shape]));
    images.forEach((src) => preload(src, { as: "image", crossOrigin: "anonymous" }));
  }, [targets]);

  const start = useCallback((isPractice: boolean) => {
    setRun({ ...initialRun, stage: "countdown", practice: isPractice, trials: buildChoiceTrials(level, isPractice) });
  }, [level]);

  useLayoutEffect(() => {
    if (stage === "target") {
      // Start the measurement in the rendering frame after the target is committed.
      const frame = requestAnimationFrame(() => { onset.current = performance.now(); });
      return () => {
        cancelAnimationFrame(frame);
        onset.current = null;
      };
    }
    if (stage !== "countdown" && stage !== "waiting" && stage !== "feedback") return;
    const timer = window.setTimeout(() => {
      if (stage === "feedback" && mixed?.answer(run.feedback === "correct")) return;
      setRun((state) => {
        if (state.stage !== stage) return state;
        if (stage === "countdown") {
          return seconds > 1 ? { ...state, seconds: seconds - 1 } : { ...state, stage: "target" };
        }
        if (stage === "waiting") return { ...state, stage: "target" };
        const next = state.responses.length < state.trials.length ? "waiting"
          : state.practice ? "practiceDone" : "result";
        return { ...state, stage: next };
      });
    }, stage === "waiting" ? 1000 + Math.random() * 2000 : stage === "countdown" ? 1000 : 700);
    return () => window.clearTimeout(timer);
  }, [mixed, responses, run.feedback, stage, seconds]);

  const respond = useCallback((direction: Direction) => {
    if (document.hidden) return;
    const elapsed = onset.current === null ? -1 : performance.now() - onset.current;
    setRun((state) => {
      if (state.stage !== "waiting" && state.stage !== "target") return state;
      if (state.stage === "waiting" || elapsed < 0) {
        return { ...state, stage: "feedback", feedback: "early", falseStarts: state.falseStarts + 1 };
      }
      const trial = state.trials[state.responses.length];
      const correct = direction === trial.direction;
      return {
        ...state, stage: "feedback", feedback: correct ? "correct" : "incorrect", lastTarget: trial,
        responses: [...state.responses, { correct, rtMs: elapsed }],
      };
    });
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.isComposing || event.altKey || event.ctrlKey || event.metaKey) return;
      if (!active) return;
      const key = event.key.toLowerCase();
      const match = targets.find(({ direction }) => key === choiceKeys[direction].key || event.key === choiceKeys[direction].eventKey);
      if (!match) return;
      event.preventDefault();
      if (!event.repeat) respond(match.direction);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [active, respond, targets]);

  useEffect(() => {
    if (stage === "countdown") focusStage.current?.focus({ preventScroll: true });
    if (stage === "practiceDone") (passed ? practiceHeading : retry).current?.focus({ preventScroll: true });
  }, [passed, stage]);

  return (
    <CognitiveTestFrame
      title={t("choiceTitle")}
      current={practice ? 0 : responses.length}
      total={CHOICE_TRIAL_COUNT}
      practice={practice}
      onClose={onComplete}
    >
      {intro && (
        <>
          <div className="mt-3 space-y-3 leading-[normal]">
            <h2 ref={practiceHeading} tabIndex={-1} className="text-xl font-medium outline-none">{game("howToPlay")}</h2>
            <p>{t.rich("choiceOneTarget", { strong: (text) => <strong>{text}</strong> })}</p>
            <p>{t.rich("choiceTask", { strong: (text) => <strong>{text}</strong> })}</p>
            <p>{t("choiceGuide")}</p>
            <ul className="list-disc space-y-3 ps-6">
              <li>{t.rich("choiceKeys", { strong: (text) => <strong>{text}</strong> })}</li>
              <li className="font-semibold">{t("choiceDirections")}</li>
            </ul>
          </div>
          <button type="button" data-modal-autofocus onClick={() => start(true)}
            className={`${fullScreenMainButtonClass} ${fullScreenGoldButtonClass} ${styles.start} self-center`}>
            {test("startPractice")}
          </button>
        </>
      )}

      {!intro && !report && (
        <>
          <div className="mt-3 space-y-3 leading-[normal]">
            <h2 ref={practiceHeading} tabIndex={-1} className="text-xl font-medium outline-none">{practice ? game("howToPlay") : t(prompt)}</h2>
            {practice && <p>{t(prompt)}</p>}
            <ul className="flex flex-wrap gap-x-4 gap-y-2" aria-label={t("choiceGuide")}>
              {targets.map((item) => (
                <li key={item.direction}>
                  <kbd>{choiceKeys[item.direction].key.toUpperCase()} / {choiceKeys[item.direction].arrow}</kbd>
                  {" = "}<strong>{t(item.label)}</strong>
                </li>
              ))}
            </ul>
          </div>

          <div ref={focusStage} tabIndex={-1} className={styles.board} data-choice-stage={stage} data-practice={practice}>
            {stage === "countdown" && <Countdown seconds={seconds} />}
            {stage === "target" && target && (
              <div
                className={styles.stimulus}
                role="img"
                aria-label={t(target.label)}
                data-choice-target={target.label}
                data-choice-direction={target.direction}
              >
                <span className={styles.symbol}>
                  <StimulusShapeIcon shape={target.shape} color={choiceColors[target.color]} />
                </span>
              </div>
            )}
            {stage === "feedback" && (practice || run.feedback === "early") && (
              <p role="status">
                {t(run.feedback === "early" ? "choiceEarly" : run.feedback === "correct" ? "choiceCorrect" : "choiceIncorrect")}
                {practice && run.feedback === "incorrect" && run.lastTarget && (
                  <span className="mt-1 block text-sm">{keyLabel(run.lastTarget)}</span>
                )}
              </p>
            )}
            {done && (
              <p role="status">
                {t(passed ? "choicePracticePassed" : "choicePracticeRetry", {
                  correct: responses.filter(({ correct }) => correct).length, total: targets.length, required: practicePass,
                })}
              </p>
            )}
          </div>

          {!done && (
            <div className={styles.controls}>
              {virtualKeyboard && (
                <div className={styles.keyboard} role="group" aria-label={t("choiceVirtualKeyboard")}>
                  {targets.map((item) => (
                    <button
                      type="button"
                      key={item.direction}
                      data-direction={item.direction}
                      className={styles.key}
                      aria-label={keyLabel(item)}
                      aria-disabled={!active}
                      onClick={() => respond(item.direction)}
                    >
                      <span className={`${styles.keyArrow} font-app-body`} aria-hidden="true">
                        {item.direction === "left" || item.direction === "right" ? choiceKeys.up.arrow : choiceKeys[item.direction].arrow}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              <label className={styles.switch}>
                <input type="checkbox" role="switch" checked={virtualKeyboard}
                  onChange={(event) => setVirtualKeyboard(event.currentTarget.checked)} className="peer sr-only" />
                <span className={styles.switchTrack} aria-hidden="true" />
                {t("choiceVirtualKeyboard")}
              </label>
            </div>
          )}

          {done && !passed && (
            <button ref={retry} type="button" onClick={() => start(true)}
              className={`${fullScreenMainButtonClass} ${fullScreenGoldButtonClass} mt-8 self-center`}>
              {t("choiceRetry")}
            </button>
          )}
        </>
      )}

      {practice && (
        <div className="mt-auto pt-8 text-center">
          <CognitiveTestReadyButton disabled={!done || !passed} onClick={() => start(false)}>
            {t("readyButton")}
          </CognitiveTestReadyButton>
        </div>
      )}

      {report && (
        <ResultCard title={t("choiceResult")} stars={report.stars}
          questScore={!report.lowAccuracy && report.median !== null ? { ...report, total: CHOICE_TRIAL_COUNT } : null}
          notice={report.stars === null && t(report.lowAccuracy ? "choiceLowAccuracy" : report.median === null ? "choiceNoTimes" : "ageUnavailable")}
          extra={report.ageBand && t("ageBand", { band: report.ageBand })}
          summary={[
              [t("choiceMedian"), time(report.median)],
              [t("choiceAccuracy"), format.number(report.accuracy, { style: "percent" })],
              [t("choiceCorrectResponses"), t("validTrialCount", { count: report.correct, total: CHOICE_TRIAL_COUNT })],
          ]}
          details={[
              [t("choiceIncorrectResponses"), report.incorrect],
              [t("choiceFastest"), time(report.fastest)],
              [t("choiceSlowest"), time(report.slowest)],
              [t("falseStarts"), run.falseStarts],
          ]}>
          <button type="button" onClick={onComplete}>{t("done")}</button>
        </ResultCard>
      )}
    </CognitiveTestFrame>
  );
}
