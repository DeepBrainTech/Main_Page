import { credentialedFetch, getApiUrl, getAuthHeaders } from "@/services/apiClient";
import { COGNITIVE_DIMENSION_KEYS } from "@/types/cognitive";

export interface LeaderboardEntry {
  rank: number;
  user_id: number;
  username: string;
  country?: string | null;
  score: number;
  movement?: number;
  avatar_url?: string | null;
  memory?: number | null;
  logic?: number | null;
  focus?: number | null;
  reaction?: number | null;
  strategy?: number | null;
  spatial?: number | null;
}

export async function fetchLeaderboards(signal: AbortSignal): Promise<{
  viewer_id: number;
  boards: Record<string, LeaderboardEntry[]>;
}> {
  const res = await credentialedFetch(
    getApiUrl("/api/leaderboard?type=all"),
    { headers: getAuthHeaders(), cache: "no-store", signal },
  );
  if (!res.ok) throw new Error("fetch_leaderboard_failed");
  const { data } = await res.json();
  if (!Number.isSafeInteger(data?.viewer_id) ||
    !["total", ...COGNITIVE_DIMENSION_KEYS].every(key => Array.isArray(data.boards?.[key]))) {
    throw new Error("invalid_leaderboards");
  }
  return data;
}
