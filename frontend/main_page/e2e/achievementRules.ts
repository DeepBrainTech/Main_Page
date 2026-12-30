import type { GameAchievementProgress, GameAchievementTargets } from "../types/gameAchievements";

const clears = [10, 20, 30, 40, 50];
const stars = [5, 10, 20, 35, 50];
const campaign = [1, 10, 25, 50, 100];

// Independent examples of the portal API contract, including metric-to-slot mapping.
export const achievementRules = {
  chessmater: {
    slug: "freefall-chess",
    targets: { levels: clears, records: clears, noHints: clears, moves: [50, 150, 500, 1500, 3000] },
    metrics: { levels: "levels", records: "records", noHints: "noHints", moves: "moves" },
  },
  "chess-tourmaster": {
    slug: "knightours-chess",
    targets: { levels: clears, records: clears, noHints: stars, moves: stars },
    metrics: { levels: "classicClears", records: "mathClears", noHints: "classicStars", moves: "mathStars" },
  },
  "number-blast": {
    slug: "number-blast",
    targets: { levels: campaign, records: [20, 40, 60, 80, 100], noHints: [1, 5, 15, 30, 50], moves: campaign },
    metrics: { levels: "campaignClears", records: "timeAttackScore", noHints: "independentClears", moves: "wordHuntClears" },
  },
} as const;

export function achievementProgress(gameKey: string, tiers = [0, 0, 0, 0]): GameAchievementProgress {
  const rule = achievementRules[gameKey as keyof typeof achievementRules];
  if (!rule) throw new Error(`Missing achievement fixture for ${gameKey}`);
  const values: GameAchievementProgress["values"] = {};
  const groups = Object.keys(rule.metrics) as (keyof GameAchievementTargets)[];
  groups.forEach((group, index) => {
    values[rule.metrics[group]] = rule.targets[group][tiers[index] - 1] ?? 0;
  });
  return { gameKey, targets: rule.targets, values };
}
