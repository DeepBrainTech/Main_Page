"use client";

import { useMixedQuestion } from "../quest/QuestRunContext";

import { useCallback, useEffect, useLayoutEffect, useReducer, useRef } from "react";
import { useFormatter, useTranslations } from "next-intl";
import CognitiveTestFrame from "../test-ui/CognitiveTestFrame";
import CognitiveTestReadyButton from "../test-ui/CognitiveTestReadyButton";
import { fullScreenGoldButtonClass, fullScreenMainButtonClass } from "../test-ui/testTheme";
import SimpleReactionResultPanel from "./SimpleReactionResultPanel";
import { MIN_REACTION_MS, PRACTICE_TRIALS, SCORED_TRIALS, scoreSimpleReaction, type Trial } from "./simpleReactionMetrics";
import styles from "./ReactionClick.module.css";

type Stage = "intro" | "waiting" | "cue" | "changedInput" | "feedback" | "practiceDone" | "result";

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
      if (run.hidden) return run;
      if (run.stage === "changedInput") {
        return action.input === run.input ? { ...run, stage: "waiting" } : run;
      }
      if (run.stage !== "waiting" && run.stage !== "cue") return run;
      const input = run.input ?? action.input;
      if (!run.practice && input !== action.input) return { ...run, stage: "changedInput" };
      if (action.elapsed < 0) return finishTrial({ ...run, input }, { kind: "tooSoon" });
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
  const format = useFormatter();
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
    if (stage !== "changedInput" || !mixed) return;
    const pausedAt = performance.now();
    return () => mixed.excludeTime(performance.now() - pausedAt);
  }, [stage, mixed]);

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
    const panel = panelRef.current;
    if ((stage === "waiting" || stage === "changedInput") && panel && document.activeElement !== panel) {
      panel.dataset.responding = "true";
      panel.focus({ preventScroll: true });
    }
    if (stage === "practiceDone") practiceHeading.current?.focus({ preventScroll: true });
  }, [stage]);

  const start = (isPractice: boolean) => {
    dispatch({ type: "start", practice: isPractice, hidden: document.hidden });
  };

  const acceptingInput = stage === "waiting" || stage === "cue" || stage === "changedInput";
  const respond = useCallback((input: string, timeStamp: number) => {
    if (document.hidden || !acceptingInput) return;
    if (panelRef.current) panelRef.current.dataset.responding = "true";
    // Prefer the press timestamp over handler execution time. Ignore legacy epoch timestamps.
    const now = performance.now();
    const pressedAt = timeStamp > 0 && timeStamp <= now ? timeStamp : now;
    const elapsed = onset.current === null ? -1 : pressedAt - onset.current;
    dispatch({ type: "respond", input, elapsed });
  }, [acceptingInput]);

  useLayoutEffect(() => {
    if (!acceptingInput) return;
    const dialog = panelRef.current?.closest("dialog");
    const onSpace = (event: KeyboardEvent) => {
      // A click on empty space can leave focus on the document or the dialog.
      if (event.key !== " " || event.defaultPrevented || !dialog?.open) return;
      if (event.target !== document.body && event.target !== dialog && event.target !== document.documentElement) return;
      event.preventDefault();
      if (!event.repeat) respond("keyboard", event.timeStamp);
    };
    document.addEventListener("keydown", onSpace);
    return () => document.removeEventListener("keydown", onSpace);
  }, [acceptingInput, respond]);

  const intro = stage === "intro";
  const last = trials[trials.length - 1];
  const panelState = stage === "feedback" || stage === "practiceDone" ? last.kind : stage;
  const panelLabels = {
    waiting: "waiting",
    cue: "clickNow",
    tooSoon: "simpleTooSoon",
    changedInput: run.input === "keyboard" ? "resumeKeyboard"
      : run.input === "touch" ? "resumeTouch" : run.input === "pen" ? "resumePen" : "resumeMouse",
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
              <li>{t("changedInput")}</li>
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
          onBlur={event => { delete event.currentTarget.dataset.responding; }}
          onPointerDown={event => {
            if (!event.isPrimary || event.button !== 0) return;
            if (!practice && run.input === "keyboard") {
              // WebKit can blur the button on repeated pointer presses while paused.
              event.preventDefault();
              event.currentTarget.focus({ preventScroll: true });
            }
            respond(event.pointerType || "mouse", event.timeStamp);
          }}
          onKeyDown={(event) => {
            if (event.key !== " " && event.key !== "Enter") return;
            event.preventDefault();
            if (!event.repeat) respond("keyboard", event.timeStamp);
          }}
          onClick={event => {
            // Preserve assistive activation without counting a pointer release.
            if (event.detail === 0) respond("keyboard", event.timeStamp);
          }}
        >
          <span aria-live="polite" aria-atomic="true">
            {panelState === "recorded" && last.kind === "recorded" && (
              <strong className="mb-1 block text-3xl tabular-nums">
                {t("milliseconds", { value: format.number(last.ms, { maximumFractionDigits: 0 }) })}
              </strong>
            )}
            <span>{t(panelLabel)}</span>
          </span>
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
