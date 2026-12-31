import { averageTime } from "../quest/QuestRunContext";
import type { TestLevel } from "../testGames";
import { ageFromBirthday, scoringAgeBand } from "../test-ui/testAge";

export const GRID_CELLS = 16;
export const CHANGE_DETECTION_TRIALS = 20;
export const CHANGE_PRACTICE_TRIALS = 6;
export const CHANGE_SAMPLE_MS = 2000;
export const CHANGE_DELAY_MS = 1000;
export const CHANGE_MIN_RESPONSE_MS = 150;

export interface ChangeTrial {
  sample: (number | null)[];
  probe: (number | null)[];
  setSize: number;
  hasChange: boolean;
}

export interface ChangeResponse {
  trial: ChangeTrial;
  answer: boolean | null;
  rtMs: number | null;
}

const TRIAL_COUNTS_BY_SET_SIZE = {
  1: [8, 6, 4, 2],
  2: [2, 8, 6, 4],
  3: [2, 4, 8, 6],
} satisfies Record<TestLevel, number[]>;

const childAndSeniorThresholds = {
  1: [14, 17, 19],
  2: [12, 15, 18],
  3: [12, 14, 17],
} satisfies Record<TestLevel, number[]>;

const teenAndMiddleAgeThresholds = {
  1: [15, 17, 19],
  2: [13, 15, 18],
  3: [12, 15, 17],
} satisfies Record<TestLevel, number[]>;

const adultThresholds = {
  1: [16, 17, 19],
  2: [14, 16, 18],
  3: [13, 15, 17],
} satisfies Record<TestLevel, number[]>;

function shuffle<T>(items: T[]): T[] {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1));
    [items[index], items[other]] = [items[other], items[index]];
  }
  return items;
}

function buildTrial(level: TestLevel, setSize: number, hasChange: boolean, stimulusCount: number): ChangeTrial {
  const positions = shuffle(Array.from({ length: GRID_CELLS }, (_, index) => index));
  const stimuli = shuffle(Array.from({ length: stimulusCount }, (_, index) => index));
  const sample = Array<number | null>(GRID_CELLS).fill(null);
  positions.slice(0, setSize).forEach((position, index) => {
    sample[position] = stimuli[index];
  });

  const probe = [...sample];
  if (hasChange) {
    const first = positions[0];
    if (level === 1) {
      probe[first] = stimuli[setSize];
    } else if (level === 2) {
      probe[positions[setSize]] = probe[first];
      probe[first] = null;
    } else {
      const second = positions[1];
      [probe[first], probe[second]] = [probe[second], probe[first]];
    }
  }
  return { sample, probe, setSize, hasChange };
}

export function buildChangeDetectionTrials(level: TestLevel, practice: boolean, stimulusCount: number): ChangeTrial[] {
  if (practice) {
    return shuffle(Array.from({ length: CHANGE_PRACTICE_TRIALS }, (_, index) =>
      buildTrial(level, 5, index < CHANGE_PRACTICE_TRIALS / 2, stimulusCount),
    ));
  }

  return shuffle(TRIAL_COUNTS_BY_SET_SIZE[level].flatMap((count, index) =>
    Array.from({ length: count }, (_, trial) => buildTrial(level, index + 4, trial < count / 2, stimulusCount)),
  ));
}

export function scoreChangeDetection(level: TestLevel, responses: ChangeResponse[], dateOfBirth?: string | null) {
  const changed = responses.filter(({ trial }) => trial.hasChange);
  const unchanged = responses.filter(({ trial }) => !trial.hasChange);
  const answered = responses.filter(({ answer }) => answer !== null);
  const hits = changed.filter(({ answer }) => answer === true).length;
  const misses = changed.filter(({ answer }) => answer === false).length;
  const falseAlarms = unchanged.filter(({ answer }) => answer === true).length;
  const correctRejections = unchanged.filter(({ answer }) => answer === false).length;
  const correct = hits + correctRejections;
  const hitRate = changed.length ? hits / changed.length : 0;
  const falseAlarmRate = unchanged.length ? falseAlarms / unchanged.length : 0;
  const valid =
    responses.length === CHANGE_DETECTION_TRIALS &&
    changed.length === CHANGE_DETECTION_TRIALS / 2 &&
    unchanged.length === CHANGE_DETECTION_TRIALS / 2 &&
    answered.length >= CHANGE_DETECTION_TRIALS * 0.9 &&
    falseAlarmRate <= 0.3;

  const reactionTimes = answered
    .flatMap(({ rtMs }) => (rtMs !== null && rtMs >= CHANGE_MIN_RESPONSE_MS ? [rtMs] : []))
    .sort((first, second) => first - second);
  const middle = Math.floor(reactionTimes.length / 2);
  const medianRt = reactionTimes.length
    ? (reactionTimes[middle] + reactionTimes[Math.floor((reactionTimes.length - 1) / 2)]) / 2
    : null;

  // Preserve the log-linear correction, with a trial-weighted average across set sizes.
  const weightedK = [4, 5, 6, 7].reduce((sum, setSize) => {
    const present = changed.filter(({ trial }) => trial.setSize === setSize);
    const absent = unchanged.filter(({ trial }) => trial.setSize === setSize);
    const correctedHitRate = (present.filter(({ answer }) => answer === true).length + 0.5) / (present.length + 1);
    const correctedFalseAlarmRate = (absent.filter(({ answer }) => answer === true).length + 0.5) / (absent.length + 1);
    const sizeK = Math.max(0, setSize * (correctedHitRate - correctedFalseAlarmRate));
    return sum + sizeK * (present.length + absent.length);
  }, 0);

  const band = scoringAgeBand(ageFromBirthday(dateOfBirth), [0, 10, 19, 31, 60]);
  const thresholds = [childAndSeniorThresholds, teenAndMiddleAgeThresholds, adultThresholds,
    teenAndMiddleAgeThresholds, childAndSeniorThresholds];
  return {
    ageBand: band?.label,
    valid,
    stars: valid ? thresholds[band?.index ?? 2][level].filter((threshold) => correct >= threshold).length : 0,
    correct,
    answered: answered.length,
    accuracy: correct / CHANGE_DETECTION_TRIALS,
    misses,
    falseAlarms,
    hitRate,
    falseAlarmRate,
    averageMs: averageTime(reactionTimes),
    medianRt,
    k: responses.length ? weightedK / responses.length : 0,
  };
}

export type ChangeDetectionResult = ReturnType<typeof scoreChangeDetection>;
