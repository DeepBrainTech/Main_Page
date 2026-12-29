import { ageFromBirthday, scoringAgeBand } from "../test-ui/testAge";

export type SternbergLevel = 1 | 2 | 3;

export const STERNBERG_LEVELS = [1, 2, 3] as const;
export const SET_SIZES = { 1: 3, 2: 5, 3: 7 } as const;
export const TRIAL_COUNT = 10;
export const ITEM_MS = 1000;
export const DELAY_MS = 800;
export const MIN_RESPONSE_MS = 150;

const SHAPES = ["⬢", "☾", "⬟", "★", "▼", "✚", "◆", "✿", "♥"] as const;
export type SternbergShape = (typeof SHAPES)[number];

interface Trial {
  memorySet: SternbergShape[];
  probe: SternbergShape;
  isTarget: boolean;
}

export interface SternbergResponse {
  isTarget: boolean;
  answer: boolean | null;
  rtMs: number | null;
}

export interface SternbergResult {
  ageBand?: string;
  accuracy: number;
  answered: number;
  correct: number;
  misses: number;
  falseAlarms: number;
  falseAlarmRate: number;
  typicalRt: number | null;
  meanRt: number | null;
  valid: boolean;
  stars: number;
}

export type SternbergResults = Partial<Record<SternbergLevel, SternbergResult>>;

function shuffle<T>(items: readonly T[]): T[] {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
  }
  return shuffled;
}

export function buildSternbergTrials(level: SternbergLevel): Trial[] {
  const targetFlags = Array.from({ length: TRIAL_COUNT }, (_, index) => index < TRIAL_COUNT / 2);
  return shuffle(targetFlags).map((isTarget) => {
    const shapes = shuffle(SHAPES);
    const size = SET_SIZES[level];
    const memorySet = shapes.slice(0, size);
    const probe = isTarget ? memorySet[Math.floor(Math.random() * size)] : shapes[size];
    return { memorySet, probe, isTarget };
  });
}

export function scoreSternbergLevel(
  level: SternbergLevel,
  responses: SternbergResponse[],
  birthday?: string | null,
): SternbergResult {
  const answered = responses.filter(({ answer }) => answer !== null).length;
  const hits = responses.filter(({ isTarget, answer }) => isTarget && answer === true).length;
  const correctRejections = responses.filter(({ isTarget, answer }) => !isTarget && answer === false).length;
  const misses = responses.filter(({ isTarget, answer }) => isTarget && answer === false).length;
  const falseAlarms = responses.filter(({ isTarget, answer }) => !isTarget && answer === true).length;
  const absentCount = responses.filter(({ isTarget }) => !isTarget).length;
  const correct = hits + correctRejections;
  const falseAlarmRate = falseAlarms / (TRIAL_COUNT / 2);
  const valid =
    responses.length === TRIAL_COUNT &&
    absentCount === TRIAL_COUNT / 2 &&
    answered >= TRIAL_COUNT * 0.9 &&
    falseAlarmRate <= 0.3;

  const correctTimes = responses
    .filter(({ isTarget, answer }) => answer === isTarget)
    .flatMap(({ rtMs }) => (rtMs !== null && rtMs >= MIN_RESPONSE_MS ? [rtMs] : []))
    .sort((first, second) => first - second);
  const middle = Math.floor(correctTimes.length / 2);
  const typicalRt = correctTimes.length
    ? (correctTimes[middle] + correctTimes[Math.floor((correctTimes.length - 1) / 2)]) / 2
    : null;
  const meanRt = correctTimes.length
    ? correctTimes.reduce((sum, rt) => sum + rt, 0) / correctTimes.length
    : null;
  const band = scoringAgeBand(ageFromBirthday(birthday), [6, 13, 60]);
  const usesLowerThreshold = band?.index === 0 || band?.index === 2;
  const thresholds = level === 1 ? [usesLowerThreshold ? 6 : 7, 8, 9] : [6, 7, 8];

  return {
    ageBand: band?.label,
    accuracy: (correct / TRIAL_COUNT) * 100,
    answered,
    correct,
    misses,
    falseAlarms,
    falseAlarmRate,
    typicalRt,
    meanRt,
    valid,
    stars: valid ? thresholds.filter((minimum) => correct >= minimum).length : 0,
  };
}
