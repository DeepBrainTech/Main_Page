import type { TestLevel } from "../testGames";
import { ageFromBirthday } from "../test-ui/testAge";

import { conditions, conflictReport, shuffle, type Condition, type Response } from "./conflictMetrics";

export type Direction = "left" | "right";
export const colors = { red: "#cb0b0a", green: "#21873e", blue: "#2478dc", orange: "#e87500" };
export const targets = {
  1: ["left", "right"],
  2: ["H", "K", "S", "C"],
  3: ["red", "green", "blue", "orange"],
} as const;
export type Target = (typeof targets)[TestLevel][number];
export type Trial = { condition: Condition; center: Target; flank: Target | null; answer: Direction };
function makeTrial(level: TestLevel, condition: Condition, center: Target): Trial {
  const options: readonly Target[] = targets[level];
  const index = options.indexOf(center);
  const groupSize = options.length / 2;
  const answer = index < groupSize ? "left" : "right";
  const flank = condition === "neutral" ? null
    : condition === "congruent" ? options.find((item, i) => item !== center && Math.floor(i / groupSize) === Math.floor(index / groupSize)) ?? center
    : options[(index + groupSize) % options.length];
  return { condition, center, flank, answer };
}

export function practiceTrials(level: TestLevel) {
  if (level === 1) {
    return [
      makeTrial(level, "congruent", "right"),
      makeTrial(level, "incongruent", "left"),
      makeTrial(level, "neutral", "right"),
    ];
  }
  return shuffle(targets[level]).map((target, index) =>
    makeTrial(level, conditions[index % conditions.length], target)
  );
}

export function scoredTrials(level: TestLevel) {
  const options: readonly Target[] = targets[level];
  const half = options.length / 2;
  const groups = [options.slice(0, half), options.slice(half)];
  // Each condition has two targets per response plus one extra, split 8:7 overall.
  const extra = Math.random() < 0.5 ? 0 : 1;
  return shuffle(conditions.flatMap((condition, index) => {
    const centers = groups.flatMap(group => [group[0], group[group.length - 1]]);
    centers.push(shuffle(groups[(extra + index) % 2])[0]);
    return centers.map(center => makeTrial(level, condition, center));
  }));
}

const thresholds = {
  1: [[11, 13, 14], [12, 13, 14], [12, 13, 14], [13, 14, 15], [12, 13, 14], [11, 13, 14]],
  2: [[10, 11, 13], [11, 13, 14], [12, 13, 14], [13, 14, 15], [12, 13, 14], [11, 12, 14]],
  3: [[9, 11, 12], [11, 12, 14], [11, 13, 14], [12, 14, 15], [11, 13, 14], [10, 12, 13]],
};
const bands = [
  { min: 6, label: "6–9" }, { min: 10, label: "10–12" }, { min: 13, label: "13–17" },
  { min: 18, label: "18–30" }, { min: 31, label: "31–59" }, { min: 60, label: "60+" },
];

export function flankerReport(level: TestLevel, responses: Response[], birthday?: string | null) {
  return conflictReport(responses, ageFromBirthday(birthday), bands, thresholds[level]);
}
