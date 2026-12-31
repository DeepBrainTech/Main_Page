import { averageTime } from "../quest/QuestRunContext";
import { ageFromBirthday } from "../test-ui/testAge";

export const PRACTICE_TRIALS = 2;
export const SCORED_TRIALS = 10;
export const MIN_REACTION_MS = 100;

export type Trial =
  | { kind: "recorded"; ms: number }
  | { kind: "tooSoon" | "anticipatory" | "changedInput" };

const ageBands = [
  { min: 0, max: 12, label: "0–12", thresholds: [420, 520, 650] },
  { min: 13, max: 19, label: "13–19", thresholds: [420, 480, 560] },
  { min: 20, max: 30, label: "20–30", thresholds: [220, 250, 300] },
  { min: 31, max: 59, label: "31–59", thresholds: [260, 310, 380] },
  { min: 60, max: Infinity, label: "60+", thresholds: [350, 420, 500] },
];

export function scoreSimpleReaction(trials: Trial[], dateOfBirth?: string | null) {
  const times = trials.flatMap((trial) => trial.kind === "recorded" ? [trial.ms] : []).sort((a, b) => a - b);
  const validCount = times.length;
  const falseStarts = trials.filter((trial) => trial.kind === "tooSoon").length;
  const invalidReason = falseStarts > 2 ? "highAnticipation" : validCount < 8 ? "insufficient" : null;
  const median = validCount ? (times[Math.floor((validCount - 1) / 2)] + times[Math.floor(validCount / 2)]) / 2 : null;
  const fastest = times[0] ?? null;
  const slowest = times[validCount - 1] ?? null;
  const range = fastest === null || slowest === null ? null : slowest - fastest;
  const age = ageFromBirthday(dateOfBirth);
  const ageBand = age === null ? undefined : ageBands.find(({ min, max }) => age >= min && age <= max);
  const stars = invalidReason || !ageBand || median === null
    ? null
    : ageBand.thresholds.filter((limit) => median <= limit).length;

  return { averageMs: averageTime(times), ageBand: ageBand?.label, stars, invalidReason, validCount, median, fastest, slowest, range, falseStarts };
}
