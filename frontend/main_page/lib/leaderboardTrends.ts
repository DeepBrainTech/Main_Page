import type { LeaderboardEntry } from "@/services/leaderboardApi";

type Boards = Record<string, LeaderboardEntry[]>;
type Positions = Record<string, number[]>;

function readPositions(key: string): Positions {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "{}") ?? {};
  } catch {
    return {};
  }
}

export function withRankChanges(viewer: number, boards: Boards, previous?: Boards): Boards {
  const key = `portal:leaderboard:v1:${viewer}`;
  const saved = previous ? {} : readPositions(key);
  const positions: Positions = {};
  const result: Boards = {};
  for (const [name, rows] of Object.entries(boards)) {
    const last = previous?.[name];
    const ids = last?.map(row => row.user_id) ?? saved[name];
    const valid = Array.isArray(ids) && ids.every(Number.isSafeInteger);
    const ranks = new Map(valid ? ids.map((id, i) => [id, i + 1]) : []);
    positions[name] = rows.map(row => row.user_id);
    // A reconnect or a score-only update should not erase the last movement.
    const unchanged = last && last.length === rows.length &&
      rows.every((row, i) => row.user_id === last[i].user_id);
    result[name] = rows.map((row, i) => ({
      ...row,
      movement: unchanged ? last[i].movement : (ranks.get(row.user_id) ?? row.rank) - row.rank,
    }));
  }
  try {
    localStorage.setItem(key, JSON.stringify(positions));
  } catch {
    // In-memory comparisons still work when storage is unavailable.
  }
  return result;
}
