import type { AchievementGroupKey, GameAchievementLabels, GameAchievementTargets } from "@/types/gameAchievements";

/** Shared artwork is independent of each game's rules and progress. */
export const GAME_ACHIEVEMENT_GROUPS = [
  {
    key: "levels",
    icons: ["NoviceIcon", "ApprenticeIcon", "RisingStrategistIcon", "BoardExpertIcon", "MasterOfTheBoardIcon"],
  },
  {
    key: "records",
    icons: ["RankingBadge01BronzePng", "RankingBadge02SilverPng", "RankingBadge03GoldPng", "RankingBadge04BluePng", "RankingBadge05PinkPng"],
  },
  {
    key: "noHints",
    icons: ["SelfReliantIcon", "PuzzleSolverIcon", "TheIntellectualIcon", "TheStrategistIcon", "TheMastermindIcon"],
  },
  {
    key: "moves",
    icons: ["RankingBadge01BronzePng1", "RankingBadge02SilverPng1", "RankingBadge03GoldPng1", "RankingBadge04BluePng1", "RankingBadge05PinkPng1"],
  },
] as const;

/** The achievement API supplies targets. These keys select the labels for each game's badges. */
export const GAME_ACHIEVEMENT_LABELS: Readonly<Partial<Record<string, GameAchievementLabels>>> = {
  "chess-tourmaster": {
    levels: { nameKey: "levels", descriptionKey: "classicClears" },
    records: { descriptionKey: "mathClears" },
    noHints: { descriptionKey: "classicStars" },
    moves: { descriptionKey: "mathStars" },
  },
  "number-blast": {
    levels: { nameKey: "levels", descriptionKey: "campaignClears" },
    records: { descriptionKey: "timeAttackScore" },
    noHints: { nameKey: "noHints", descriptionKey: "independentClears" },
    moves: { descriptionKey: "wordHuntClears" },
  },
  chessmater: {
    levels: { descriptionKey: "levels" },
    records: { descriptionKey: "records" },
    noHints: { descriptionKey: "noHints" },
    moves: { descriptionKey: "moves" },
  },
};

/** Public rules remain visible while the player achievement request is unavailable. */
export const ACHIEVEMENT_RULE_TARGETS: Readonly<Partial<Record<string, GameAchievementTargets>>> = {
  "number-blast": {
    records: [20, 40, 60, 80, 100],
    levels: [1, 10, 25, 50, 100],
    moves: [1, 10, 25, 50, 100],
    noHints: [1, 5, 15, 30, 50],
  },
};

export function getAchievementGroups(gameKey: string): ReadonlyArray<(typeof GAME_ACHIEVEMENT_GROUPS)[number]> {
  const [levels, records, noHints, moves] = GAME_ACHIEVEMENT_GROUPS;
  return gameKey === "number-blast" ? [records, levels, moves, noHints] : GAME_ACHIEVEMENT_GROUPS;
}

export function getAchievementNameKey(gameKey: string, groupKey: AchievementGroupKey) {
  const labels = GAME_ACHIEVEMENT_LABELS[gameKey]?.[groupKey];
  return labels?.nameKey ?? labels?.descriptionKey;
}
