import { notifyRewardsUpdated } from "@/lib/reward-events";
import type { CognitiveScores } from "@/types/cognitive";
import { credentialedFetch, getApiUrl, getAuthHeaders } from "./apiClient";

export interface QuestProgress {
  progress: number[];
  scores: CognitiveScores;
}

export async function fetchQuestProgress(signal: AbortSignal): Promise<QuestProgress> {
  const response = await credentialedFetch(getApiUrl("/api/user/quest/progress"), {
    headers: getAuthHeaders(),
    signal,
    cache: "no-store",
  });
  if (!response.ok) throw new Error("quest_progress_failed");
  const { data } = await response.json();
  if (!Array.isArray(data?.progress) || !data.scores) throw new Error("invalid_quest_progress");
  return data;
}

export async function saveQuestLevel(level: number, stars: number): Promise<QuestProgress & { coins: number }> {
  const response = await credentialedFetch(getApiUrl(`/api/user/quest/levels/${level}/complete`), {
    method: "POST",
    headers: getAuthHeaders(),
    body: JSON.stringify({ stars }),
  });
  if (!response.ok) throw new Error("quest_completion_failed");
  const { data } = await response.json();
  if (!Array.isArray(data?.progress) || !data.scores || !Number.isInteger(data.coins)) {
    throw new Error("invalid_quest_completion");
  }
  if (data.coins > 0) notifyRewardsUpdated();
  return data;
}
