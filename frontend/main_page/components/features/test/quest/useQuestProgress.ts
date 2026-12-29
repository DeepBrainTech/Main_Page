import { useCallback, useEffect, useState } from "react";
import { fetchQuestProgress, saveQuestLevel, type QuestProgress } from "@/services/questApi";

export function useQuestProgress() {
  const [state, setState] = useState<QuestProgress | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setFailed(false);
    fetchQuestProgress(controller.signal).then(setState).catch(() => {
      if (!controller.signal.aborted) setFailed(true);
    });
    return () => controller.abort();
  }, [attempt]);

  const complete = useCallback(async (level: number, stars: number) => {
    const result = await saveQuestLevel(level, stars);
    setState(result);
    return result.coins;
  }, []);

  return { state, failed, retry: () => setAttempt(value => value + 1), complete };
}
