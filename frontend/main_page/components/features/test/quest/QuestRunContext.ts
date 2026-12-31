import type { ResultPresentation } from "../test-ui/ResultCard";
import { createContext, useContext, useLayoutEffect } from "react";

export interface QuestResult {
  presentation?: ResultPresentation;
  stars: number | null;
  correct: number;
  total: number;
  averageMs: number | null;
  details?: { label: string; value: string }[];
  fastest?: number | null;
  slowest?: number | null;
}

export const MixedQuestionContext = createContext<{
  number: number;
  total: number;
  rounds: number;
  round: number;
  // Return true when the group is over and the game must stop advancing.
  answer: (correct: boolean) => boolean;
  excludeTime: (ms: number) => void;
  finish: (score: number) => void;
} | null>(null);

export function useMixedQuestion() {
  return useContext(MixedQuestionContext);
}

export const QuestRunContext = createContext<((result: QuestResult) => void) | null>(null);

export function useQuestResult(result: QuestResult | null) {
  const finish = useContext(QuestRunContext);
  const mixed = useMixedQuestion();
  useLayoutEffect(() => {
    if (!mixed && finish && result) finish(result);
  }, [finish, mixed, result]);
}

export function averageTime(times: number[]) {
  return times.length ? times.reduce((sum, ms) => sum + ms, 0) / times.length : null;
}
