"use client";

import { useMixedQuestion } from "../quest/QuestRunContext";

import { useEffect, useLayoutEffect, useReducer, useRef, type MouseEvent } from "react";
import { useTranslations } from "next-intl";
import CognitiveTestFrame from "../test-ui/CognitiveTestFrame";
import CognitiveTestReadyButton from "../test-ui/CognitiveTestReadyButton";
import { fullScreenGoldButtonClass, fullScreenMainButtonClass } from "../test-ui/testTheme";
import SimpleReactionResultPanel from "./SimpleReactionResultPanel";
import { MIN_REACTION_MS, PRACTICE_TRIALS, SCORED_TRIALS, scoreSimpleReaction, type Trial } from "./simpleReactionMetrics";
import styles from "./ReactionClick.module.css";

type Stage = "intro" | "waiting" | "cue" | "feedback" | "practiceDone" | "result";

type Run = {
  stage: Stage;
  practice: boolean;
  trials: Trial[];
  input: string | null;
  hidden: boolean;
};

type Action =
  | { type: "start"; practice: boolean; hidden: boolean }
  | { type: "showCue" | "advance" }
  | { type: "respond"; input: string; elapsed: number }
  | { type: "visibility"; hidden: boolean };

const initialRun: Run = { stage: "intro", practice: true, trials: [], input: null, hidden: false };
const PANEL_FEEDBACK_MS = 1000;

function finishTrial(run: Run, trial: Trial): Run {
  return { ...run, stage: "feedback", trials: [...run.trials, trial] };
}

function transition(run: Run, action: Action): Run {
  switch (action.type) {
    case "start":
      return { ...initialRun, stage: "waiting", practice: action.practice, hidden: action.hidden };
    case "visibility":
      return { ...run, hidden: action.hidden };
    case "showCue":
      return run.stage === "waiting" && !run.hidden ? { ...run, stage: "cue" } : run;
    case "respond": {
      if (run.hidden || (run.stage !== "waiting" && run.stage !== "cue")) return run;
      const input = run.input ?? action.input;
      if (action.elapsed < 0) return finishTrial({ ...run, input }, { kind: "tooSoon" });
      if (!run.practice && input !== action.input) return finishTrial(run, { kind: "changedInput" });
      const trial: Trial = action.elapsed < MIN_REACTION_MS
        ? { kind: "anticipatory" }
        : { kind: "recorded", ms: action.elapsed };
      return finishTrial({ ...run, input }, trial);
    }
    case "advance": {
      if (run.stage !== "feedback" || run.hidden) return run;
      if (run.trials.length < (run.practice ? PRACTICE_TRIALS : SCORED_TRIALS)) return { ...run, stage: "waiting" };
      if (run.practice && run.trials.every(({ kind }) => kind === "tooSoon")) {
        return { ...run, stage: "waiting", trials: [] };
      }
      return { ...run, stage: run.practice ? "practiceDone" : "result" };
    }
  }
}

export default function ReactionClick({
  onComplete,
  dateOfBirth,
}: {
  onComplete: () => void;
  dateOfBirth?: string | null;
}) {
  const mixed = useMixedQuestion();
  const t = useTranslations("test.reaction");
  const tTest = useTranslations("test");
  const tGame = useTranslations("gameDetails");
  const [run, dispatch] = useReducer(transition, mixed ? { ...initialRun, practice: false, stage: "waiting" } : initialRun);
  const { stage, practice, trials, hidden } = run;
  const panelRef = useRef<HTMLButtonElement>(null);
  const practiceHeading = useRef<HTMLHeadingElement>(null);
  const onset = useRef<number | null>(null);
  const elapsedBeforeHide = useRef(0);
  const remainingDelay = useRef<number | null>(null);

  useEffect(() => {
    const onVisibilityChange = () => dispatch({ type: "visibility", hidden: document.hidden });
    document.addEventListener("visibilitychange", onVisibilityChange);
    return () => document.removeEventListener("visibilitychange", onVisibilityChange);
  }, []);

  useLayoutEffect(() => {
    if (hidden) return;
    if (stage === "waiting" || stage === "feedback") {
      const delay = remainingDelay.current ?? (stage === "waiting" ? 1500 + Math.random() * 2500 : PANEL_FEEDBACK_MS);
      const deadline = performance.now() + delay;
      const timer = window.setTimeout(
        () => {
          if (stage === "feedback" && mixed?.answer(trials[trials.length - 1].kind === "recorded")) return;
          dispatch({ type: stage === "waiting" ? "showCue" : "advance" });
        },
        delay,
      );
      return () => {
        window.clearTimeout(timer);
        remainingDelay.current = document.hidden ? Math.max(0, deadline - performance.now()) : null;
      };
    }
    if (stage === "cue") {
      // Sample the clock in the rendering frame after React commits the cue.
      const frame = window.requestAnimationFrame(() => {
        onset.current = performance.now() - elapsedBeforeHide.current;
      });
      return () => {
        window.cancelAnimationFrame(frame);
        if (!document.hidden) elapsedBeforeHide.current = 0;
        else if (onset.current !== null) elapsedBeforeHide.current = performance.now() - onset.current;
        onset.current = null;
      };
    }
  }, [hidden, mixed, stage, trials]);

  useEffect(() => {
    if (stage === "waiting") panelRef.current?.focus({ preventScroll: true });
    if (stage === "practiceDone") practiceHeading.current?.focus({ preventScroll: true });
  }, [stage]);

  const start = (isPractice: boolean) => {
    dispatch({ type: "start", practice: isPractice, hidden: document.hidden });
  };

  const respond = (event: MouseEvent<HTMLButtonElement>) => {
    if (document.hidden) return;
    const native = event.nativeEvent;
    const pointer = "pointerType" in native ? native.pointerType : null;
    const input = event.detail === 0 ? "keyboard" : typeof pointer === "string" && pointer ? pointer : "mouse";
    const elapsed = onset.current === null ? -1 : performance.now() - onset.current;
    dispatch({ type: "respond", input, elapsed });
  };

  const intro = stage === "intro";
  const last = trials[trials.length - 1];
  const panelState = stage === "feedback" || stage === "practiceDone" ? last.kind : stage;
  const panelLabels = {
    waiting: "waiting",
    cue: "clickNow",
    tooSoon: "simpleTooSoon",
  } as const;
  const panelLabel = panelState in panelLabels ? panelLabels[panelState as keyof typeof panelLabels] : panelState;

  return (
    <CognitiveTestFrame title={tTest("gameHub.reactionClick")} current={practice ? 0 : trials.length} total={SCORED_TRIALS} practice={practice} onClose={onComplete}>
      {practice && (
        <div className="mt-3 space-y-3 leading-[normal]">
          <h2 ref={practiceHeading} tabIndex={-1} className="text-xl leading-[normal] font-medium outline-none">{tGame("howToPlay")}</h2>
          <p>{t(intro ? "desc" : "practiceDesc")}</p>
          {intro && (
            <ul className="list-disc space-y-3 ps-6">
              <li>{t("rulePractice", { count: PRACTICE_TRIALS })}</li>
              <li>{t("ruleFormal", { count: SCORED_TRIALS })}</li>
              <li>{t("ruleNoEarly")}</li>
              <li>{t("ruleReference")}</li>
            </ul>
          )}
        </div>
      )}

      {intro && (
        <button
          type="button"
          data-modal-autofocus
          className={`${fullScreenMainButtonClass} ${fullScreenGoldButtonClass} ${styles.practiceSpacing} self-center`}
          onClick={() => start(true)}
        >
          {tTest("startPractice")}
        </button>
      )}

      {!intro && stage !== "result" && (
        <button
          ref={panelRef}
          type="button"
          className={`${styles.panel} ${practice ? styles.practiceSpacing : styles.formalSpacing}`}
          data-state={panelState}
          aria-disabled={hidden || stage === "feedback" || stage === "practiceDone"}
          onKeyDown={(event) => {
            if (event.key === "Enter" && event.repeat) event.preventDefault();
          }}
          onClick={respond}
        >
          <span aria-live="polite">{t(panelLabel)}</span>
        </button>
      )}

      {practice && (
        <div className="mt-auto pt-8 text-center">
          <CognitiveTestReadyButton disabled={stage !== "practiceDone"} onClick={() => start(false)}>
            {t("readyButton")}
          </CognitiveTestReadyButton>
        </div>
      )}

      {stage === "result" && (
        <SimpleReactionResultPanel result={scoreSimpleReaction(trials, dateOfBirth)} onClose={onComplete} />
      )}
    </CognitiveTestFrame>
  );
}
