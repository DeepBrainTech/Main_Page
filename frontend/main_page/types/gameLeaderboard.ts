export type GameLeaderboardMode = "classic" | "math_tour" | "time-attack" | "campaign" | "word-hunt";

interface RankedPlayer {
  rank: number;
  user_id?: string;
  username: string | null;
  is_current_user: boolean;
}

type CompletedLevelsEntry = RankedPlayer & { completed_levels: number };
type ScoreEntry = RankedPlayer & { score: number };

export type GameLeaderboardEntry = CompletedLevelsEntry | ScoreEntry;

export type GameLeaderboard =
  | { metric: "completed_levels"; entries: CompletedLevelsEntry[] }
  | { metric: "score"; entries: ScoreEntry[] };
