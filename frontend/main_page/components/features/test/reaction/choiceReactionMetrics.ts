import { averageTime } from "../quest/QuestRunContext";
import type { TestLevel } from "../testGames";
import { ageFromBirthday } from "../test-ui/testAge";
import type { StimulusShape } from "../test-ui/stimulusShapes";

export const CHOICE_TRIAL_COUNT = 10;

export const choiceKeys = {
  up: { key: "w", arrow: "↑", eventKey: "ArrowUp" },
  left: { key: "a", arrow: "←", eventKey: "ArrowLeft" },
  down: { key: "s", arrow: "↓", eventKey: "ArrowDown" },
  right: { key: "d", arrow: "→", eventKey: "ArrowRight" },
} as const;

export const choiceColors = {
  neutral: "#333333",
  red: "#cb0b0a",
  blue: "#3487d9",
  green: "#21873e",
  yellow: "#f3b52a",
} as const;

export type Direction = keyof typeof choiceKeys;
export type ChoiceTarget = {
  direction: Direction;
  shape: StimulusShape;
  color: keyof typeof choiceColors;
  label: "circle" | "triangle" | "square" | "green" | "blue" | "yellow" | "red"
    | "redCircle" | "blueCircle" | "redTriangle" | "blueTriangle";
};
export type ChoiceResponse = { correct: boolean; rtMs: number };

export const choiceLevels: Record<TestLevel, {
  prompt: "selectShape" | "selectColor" | "selectCombination";
  practicePass: number;
  targets: readonly ChoiceTarget[];
}> = {
  1: {
    prompt: "selectShape",
    practicePass: 2,
    targets: [
      { direction: "up", shape: "●", color: "neutral", label: "circle" },
      { direction: "left", shape: "▲", color: "neutral", label: "triangle" },
      { direction: "right", shape: "■", color: "neutral", label: "square" },
    ],
  },
  2: {
    prompt: "selectColor",
    practicePass: 3,
    targets: [
      { direction: "up", shape: "●", color: "green", label: "green" },
      { direction: "left", shape: "●", color: "blue", label: "blue" },
      { direction: "down", shape: "●", color: "yellow", label: "yellow" },
      { direction: "right", shape: "●", color: "red", label: "red" },
    ],
  },
  3: {
    prompt: "selectCombination",
    practicePass: 3,
    targets: [
      { direction: "up", shape: "●", color: "red", label: "redCircle" },
      { direction: "left", shape: "●", color: "blue", label: "blueCircle" },
      { direction: "down", shape: "▲", color: "red", label: "redTriangle" },
      { direction: "right", shape: "▲", color: "blue", label: "blueTriangle" },
    ],
  },
};

function shuffle<T>(items: readonly T[]) {
  const shuffled = [...items];
  for (let index = shuffled.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[other]] = [shuffled[other], shuffled[index]];
  }
  return shuffled;
}

export function buildChoiceTrials(level: TestLevel, practice: boolean) {
  const targets = choiceLevels[level].targets;
  if (practice) return shuffle(targets);
  const cycle = shuffle(targets);
  return shuffle(Array.from({ length: CHOICE_TRIAL_COUNT }, (_, index) => cycle[index % cycle.length]));
}

const ageBands = [
  { min: 60, label: "60+" },
  { min: 31, label: "31–59" },
  { min: 19, label: "19–30" },
  { min: 13, label: "13–18" },
  { min: 0, label: "0–12" },
];

const thresholds: Record<TestLevel, readonly (readonly number[])[]> = {
  1: [[570, 670, 780], [450, 530, 620], [340, 420, 520], [520, 620, 750], [680, 800, 950]],
  2: [[620, 730, 850], [490, 580, 680], [370, 470, 580], [570, 680, 800], [760, 900, 1050]],
  3: [[700, 820, 950], [550, 650, 750], [430, 540, 650], [640, 750, 880], [850, 1000, 1150]],
};

export function scoreChoiceReaction(level: TestLevel, responses: ChoiceResponse[], birthday?: string | null) {
  const correct = responses.filter((item) => item.correct);
  const times = correct.map(({ rtMs }) => rtMs).filter((ms) => ms >= 150).sort((a, b) => a - b);
  const middle = Math.floor(times.length / 2);
  const median = times.length ? (times[middle] + times[Math.floor((times.length - 1) / 2)]) / 2 : null;
  const age = ageFromBirthday(birthday);
  const band = age === null ? -1 : ageBands.findIndex(({ min }) => age >= min);
  const lowAccuracy = correct.length < 8;
  const stars = lowAccuracy || band < 0 || median === null ? null
    : thresholds[level][band].filter((limit) => median <= limit).length;

  return {
    averageMs: averageTime(times),
    correct: correct.length,
    incorrect: responses.length - correct.length,
    accuracy: correct.length / CHOICE_TRIAL_COUNT,
    median,
    fastest: times[0] ?? null,
    slowest: times.at(-1) ?? null,
    ageBand: ageBands[band]?.label,
    lowAccuracy,
    stars,
  };
}
