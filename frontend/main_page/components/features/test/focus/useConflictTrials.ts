import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useMixedQuestion } from "../quest/QuestRunContext";
import type { Condition, Response } from "./conflictMetrics";

export function useConflictTrials<T extends { answer: string; condition: Condition }>(
  buildPractice: () => T[],
  buildScored: () => T[],
  requiredCorrect: number,
  { waitForImage = false }: { waitForImage?: boolean } = {},
) {
  const mixed = useMixedQuestion();
  const [practice, setPractice] = useState(!mixed);
  const [trials, setTrials] = useState(mixed ? buildScored : buildPractice);
  const [responses, setResponses] = useState<Response[]>([]);
  const [between, setBetween] = useState(false);
  const [loadedTrial, setLoadedTrial] = useState<T>();
  const onset = useRef<number | null>(null);
  const practiceHeading = useRef<HTMLHeadingElement>(null);
  const retry = useRef<HTMLDivElement>(null);
  const trial = trials[responses.length];
  const stimulusReady = !waitForImage || loadedTrial === trial;
  const finished = !trial && !between;
  const correct = responses.filter(response => response.correct).length;
  const passed = correct >= requiredCorrect;
  const last = responses[responses.length - 1];

  function start(isPractice: boolean) {
    setPractice(isPractice);
    setTrials(isPractice ? buildPractice() : buildScored());
    setResponses([]);
    setBetween(false);
  }

  const respond = useCallback((answer: T["answer"]) => {
    if (!trial || onset.current === null || document.hidden) return;
    const elapsed = performance.now() - onset.current;
    onset.current = null;
    if (mixed?.answer(answer === trial.answer)) return;
    setResponses(previous => [...previous, {
      condition: trial.condition,
      correct: answer === trial.answer,
      rtMs: elapsed,
    }]);
    setBetween(true);
  }, [mixed, trial]);

  useLayoutEffect(() => {
    if (between) {
      const timer = window.setTimeout(() => setBetween(false), practice ? 650 : 200);
      return () => window.clearTimeout(timer);
    }
    if (!trial || !stimulusReady) return;
    const frame = requestAnimationFrame(() => {
      onset.current = performance.now();
    });
    return () => {
      cancelAnimationFrame(frame);
      onset.current = null;
    };
  }, [between, practice, trial, stimulusReady]);

  useEffect(() => {
    if (!practice || !finished) return;
    if (passed) practiceHeading.current?.focus({ preventScroll: true });
    else retry.current?.querySelector("button")?.focus({ preventScroll: true });
  }, [finished, passed, practice]);

  return {
    practice, trials, responses, trial, finished, between, correct, passed, last, practiceHeading, retry, respond, start,
    stimulusReady, onImageLoad: () => setLoadedTrial(trial),
  };
}
