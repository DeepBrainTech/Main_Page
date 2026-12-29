import { averageTime } from "../quest/QuestRunContext";
import type { TestLevel } from "../testGames";
import { ageFromBirthday } from "../test-ui/testAge";

export interface NBackTrial {
  value: number;
  target: boolean;
}

export interface NBackResponse {
  trial: NBackTrial;
  rtMs: number | null;
}

export const NBACK_GRID_SIDE = 3;
const NBACK_GRID_CENTER = Math.floor(NBACK_GRID_SIDE ** 2 / 2);
export const NBACK_TOTAL_TRIALS = 20;
const TOTAL_TARGETS = 6;
const TOTAL_NON_TARGETS = NBACK_TOTAL_TRIALS - TOTAL_TARGETS;
const MAX_FALSE_ALARM_RATE = 0.25;
export const NBACK_STIMULUS_MS = 1250;
export const NBACK_RESPONSE_MS = 2500;
export const NBACK_MIN_RESPONSE_MS = 150;

// Minimum percentages for ages 6–9, 10–12, 13–18, 19–35, 36–59, and 60+.
const STAR_THRESHOLDS = {
  1: [[70, 85, 100], [75, 90, 100], [80, 90, 100], [85, 95, 100], [80, 90, 100], [70, 85, 100]],
  2: [[55, 75, 95], [60, 75, 95], [65, 80, 95], [70, 85, 95], [65, 80, 95], [55, 75, 95]],
  3: [[45, 65, 90], [50, 65, 90], [55, 70, 90], [60, 75, 90], [55, 70, 90], [45, 65, 90]],
} satisfies Record<TestLevel, number[][]>;

function getAgeGroup(birthday?: string | null) {
  const age = ageFromBirthday(birthday);
  if (age === null || age < 6) return 3;
  return [9, 12, 18, 35, 59, Infinity].findIndex((maximum) => age <= maximum);
}

export function buildNBackTrials(level: TestLevel, practice = false): NBackTrial[] {
  const poolSize = NBACK_GRID_SIDE ** 2;
  if (practice) {
    const availablePositions = Array.from({ length: poolSize }, (_, index) => index)
      .filter((position) => position !== NBACK_GRID_CENTER);
    const trials: NBackTrial[] = [{ value: NBACK_GRID_CENTER, target: false }];
    for (let index = 0; index < level; index += 1) {
      const [value] = availablePositions.splice(Math.floor(Math.random() * availablePositions.length), 1);
      trials.push({ value, target: false });
    }
    // Show a non-match before repeating the second position at the requested lag.
    trials.push({ value: trials[1].value, target: true });
    return trials;
  }

  return buildSequence(level, NBACK_TOTAL_TRIALS, TOTAL_TARGETS);
}

export function buildChallengeTrials(level: TestLevel, comparisons: number) {
  return buildSequence(level, level + comparisons, 3);
}

export function challengeNBackScore(responses: NBackResponse[]) {
  const matches = responses.filter(item => item.trial.target);
  const others = responses.filter(item => !item.trial.target);
  if (!matches.length || !others.length) return 0;
  const hitRate = matches.filter(item => item.rtMs !== null).length / matches.length;
  const rejectionRate = others.filter(item => item.rtMs === null).length / others.length;
  return (hitRate + rejectionRate) / 2;
}

function buildSequence(level: TestLevel, length: number, targetCount: number) {
  const poolSize = NBACK_GRID_SIDE ** 2;
  const targets = Array.from({ length: length - level }, (_, index) => index + level);
  for (let index = targets.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1));
    [targets[index], targets[other]] = [targets[other], targets[index]];
  }
  const targetIndices = new Set(targets.slice(0, targetCount));
  const trials: NBackTrial[] = [];
  for (let index = 0; index < length; index += 1) {
    const target = targetIndices.has(index);
    const previous = trials[index - level]?.value;
    let value = Math.floor(Math.random() * (poolSize - Number(previous !== undefined)));
    if (target) value = previous;
    else if (previous !== undefined && value >= previous) value += 1;
    trials.push({ value, target });
  }
  return trials;
}

export function continueNBackPractice(level: TestLevel, trials: NBackTrial[]): NBackTrial[] {
  const history = trials.slice(-level);
  const availablePositions = Array.from({ length: NBACK_GRID_SIDE ** 2 }, (_, index) => index)
    .filter((position) => position !== history[0].value && position !== history[level - 1].value);
  const value = availablePositions[Math.floor(Math.random() * availablePositions.length)];
  history.push({ value, target: false });
  history.push({ value: history[1].value, target: true });
  return history;
}

export function exceedsNBackFalseAlarmLimit(responses: NBackResponse[]) {
  const falseAlarms = responses.filter(({ trial, rtMs }) => !trial.target && rtMs !== null).length;
  return falseAlarms / TOTAL_NON_TARGETS > MAX_FALSE_ALARM_RATE;
}

export function scoreNBack(level: TestLevel, responses: NBackResponse[], birthday?: string | null) {
  const hits = responses.filter(({ trial, rtMs }) => trial.target && rtMs !== null);
  const misses = responses.filter(({ trial, rtMs }) => trial.target && rtMs === null).length;
  const falseAlarms = responses.filter(({ trial, rtMs }) => !trial.target && rtMs !== null).length;
  const correct = responses.length - misses - falseAlarms;
  const accuracy = responses.length ? correct / responses.length : 0;
  const failedFalseAlarmLimit = exceedsNBackFalseAlarmLimit(responses);
  const valid = !failedFalseAlarmLimit && responses.length / NBACK_TOTAL_TRIALS >= 0.9;
  const hitTimes = hits.flatMap(({ rtMs }) => rtMs === null ? [] : [rtMs]).sort((a, b) => a - b);
  const middle = Math.floor(hitTimes.length / 2);

  return {
    stars: valid ? STAR_THRESHOLDS[level][getAgeGroup(birthday)].filter((threshold) => correct * 100 >= threshold * responses.length).length : 0,
    valid,
    failedFalseAlarmLimit,
    accuracy,
    correct,
    completed: responses.length,
    misses,
    falseAlarms,
    averageMs: averageTime(hitTimes),
    medianRt: hitTimes.length ? (hitTimes[middle] + hitTimes[Math.floor((hitTimes.length - 1) / 2)]) / 2 : null,
  };
}

export type NBackResult = ReturnType<typeof scoreNBack>;
