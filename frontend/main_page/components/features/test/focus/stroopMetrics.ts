import type { TestLevel } from "../testGames";
import { ageFromBirthday } from "../test-ui/testAge";
import { conditions, conflictReport, shuffle, type Condition, type Response } from "./conflictMetrics";

export const ink = { red: "#cb0b0a", blue: "#3487d9", green: "#21873e", yellow: "#f3b52a" };
export const arrows = { up: "↑", down: "↓", left: "←", right: "→" };
export const options = {
  1: ["apple", "banana", "orange", "lemon"],
  2: ["red", "blue", "green", "yellow"],
  3: ["up", "down", "left", "right"],
} as const;
export type Answer = (typeof options)[TestLevel][number];
export type Trial = { answer: Answer; condition: Condition; distractor: Answer | null };

function makeTrial(level: TestLevel, answer: Answer, condition: Condition): Trial {
  const choices: readonly Answer[] = options[level];
  const distractor = condition === "neutral" ? null : condition === "congruent" ? answer
    : shuffle(choices.filter(choice => choice !== answer))[0];
  return { answer, condition, distractor };
}

export function practiceTrials(level: TestLevel): Trial[] {
  const first: Trial = level === 2
    ? { answer: "green", condition: "incongruent", distractor: "red" }
    : makeTrial(level, options[level][0], "incongruent");
  const remaining = shuffle(options[level]).filter(choice => choice !== first.answer);
  const types: Condition[] = level === 1 ? ["congruent", "neutral"] : [...conditions];
  return [first, ...shuffle(types.map((type, i) => makeTrial(level, remaining[i], type)))];
}

export function scoredTrials(level: TestLevel) {
  const choices = shuffle(options[level]);
  // Each condition includes all four choices. The three extra answers go to different choices.
  return shuffle(conditions.flatMap((condition, i) =>
    [...choices, choices[i]].map(answer => makeTrial(level, answer, condition))
  ));
}

const bands = [
  { min: 6, label: "6–12" }, { min: 13, label: "13–18" }, { min: 19, label: "19–35" },
  { min: 36, label: "36–60" }, { min: 61, label: "61+" },
];
const thresholds = {
  1: [[10, 12, 13], [11, 13, 14], [12, 14, 15], [12, 13, 14], [10, 12, 13]],
  2: [[9, 11, 13], [10, 12, 14], [11, 13, 14], [10, 12, 14], [9, 11, 13]],
  3: [[8, 10, 12], [9, 11, 13], [10, 12, 14], [9, 11, 13], [8, 10, 12]],
};

export function stroopReport(level: TestLevel, responses: Response[], birthday?: string | null) {
  return conflictReport(responses, ageFromBirthday(birthday), bands, thresholds[level]);
}
