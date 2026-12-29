import { averageTime } from "../quest/QuestRunContext";
import type { TestLevel } from "../testGames";
import { ageFromBirthday } from "./testAge";

export interface Response {
  correct: boolean;
  elapsedMs: number | null;
}

export interface AgeBand {
  min: number;
  label: string;
  limits: Record<TestLevel, number[]>;
}

export function medianTime(times: number[]) {
  const middle = Math.floor(times.length / 2);
  if (!times.length) return null;
  return times.length % 2 ? times[middle] : (times[middle - 1] + times[middle]) / 2;
}

export function reasoningReport(
  level: TestLevel,
  responses: Response[],
  ageBands: AgeBand[],
  birthday?: string | null,
  { minElapsedMs = 300, minResponses = 9 } = {},
) {
  const age = ageFromBirthday(birthday);
  const band = ageBands.filter(group => age !== null && age >= group.min).at(-1);
  const correct = responses.filter(response => response.correct);
  const times = correct.flatMap(({ elapsedMs }) => elapsedMs !== null && elapsedMs >= minElapsedMs ? [elapsedMs] : []);
  times.sort((a, b) => a - b);
  const median = medianTime(times);
  const valid = responses.length >= minResponses && responses.length <= 10;
  const stars = valid && band ? band.limits[level].filter(limit => correct.length >= limit).length : null;
  return {
    averageMs: averageTime(times),
    correct: correct.length, accuracy: correct.length / 10, median, stars, ageBand: band?.label, valid,
    fastest: times[0] ?? null, slowest: times.at(-1) ?? null,
  };
}
