import type { TestLevel } from "../testGames";

const objects = ["flower", "pillow", "basket", "candle", "book", "vase", "star"] as const;
export type Landmark = typeof objects[number];
export interface Point { x: number; y: number }
export interface Question {
  scene: Partial<Record<Landmark, Point>>;
  standing: Landmark;
  facing: Landmark;
  target: Landmark;
  shift: number;
  direction: number;
}

export function angle(value: number) {
  return ((Math.round(value * 10) % 3600 + 3600) % 3600) / 10;
}

export function bearing(from: Point, to: Point) {
  return Math.atan2(to.x - from.x, from.y - to.y) * 180 / Math.PI;
}

function question(scene: Question["scene"], standing: Landmark, facing: Landmark, target: Landmark): Question {
  const origin = scene[standing]!;
  const heading = bearing(origin, scene[facing]!);
  return {
    scene, standing, facing, target,
    shift: Math.round(Math.abs(heading) * 10) / 10,
    direction: angle(bearing(origin, scene[target]!) - heading),
  };
}

// Landmark centers on the same 400 x 400 square used by OrientationBoard.
const level1 = {
  flower: { x: 80, y: 206.79 },
  star: { x: 320, y: 206.79 },
  basket: { x: 80, y: 345.36 },
  candle: { x: 320, y: 345.36 },
  book: { x: 167.85, y: 54.64 },
};

const level2 = {
  flower: { x: 181.83, y: 186.7 },
  star: { x: 353.83, y: 186.7 },
  basket: { x: 181.83, y: 286 },
  candle: { x: 353.83, y: 286 },
  book: { x: 244.78, y: 77.65 },
  vase: { x: 46.17, y: 322.35 },
};

const level3 = {
  flower: { x: 118.1, y: 66.77 },
  star: { x: 286.1, y: 66.77 },
  basket: { x: 118.1, y: 234.77 },
  candle: { x: 286.1, y: 163.76 },
  book: { x: 202.1, y: 212.26 },
  vase: { x: 46.7, y: 333.23 },
  pillow: { x: 353.3, y: 317.56 },
};

export const practiceQuestions = [
  question(level1, "flower", "book", "star"),
  question(level1, "star", "flower", "candle"),
  question(level1, "book", "flower", "candle"),
];

export const example = practiceQuestions[0];

// Standing and facing set the perspective shift. The target sets the response.
const questions = {
  1: [
    question(level1, "basket", "flower", "star"),
    question(level1, "candle", "star", "flower"),
    question(level1, "flower", "book", "basket"),
    question(level1, "star", "book", "candle"),
    question(level1, "basket", "star", "book"),
    question(level1, "candle", "flower", "basket"),
    question(level1, "flower", "star", "candle"),
    question(level1, "basket", "candle", "flower"),
    question(level1, "star", "flower", "book"),
    question(level1, "candle", "basket", "star"),
  ],
  2: [
    question(level2, "basket", "star", "vase"),
    question(level2, "candle", "flower", "star"),
    question(level2, "vase", "basket", "flower"),
    question(level2, "flower", "star", "vase"),
    question(level2, "candle", "basket", "book"),
    question(level2, "basket", "vase", "star"),
    question(level2, "star", "basket", "candle"),
    question(level2, "flower", "candle", "book"),
    question(level2, "book", "star", "basket"),
    question(level2, "flower", "vase", "candle"),
  ],
  3: [
    question(level3, "flower", "star", "basket"),
    question(level3, "star", "flower", "pillow"),
    question(level3, "flower", "candle", "vase"),
    question(level3, "star", "basket", "pillow"),
    question(level3, "candle", "book", "star"),
    question(level3, "flower", "book", "candle"),
    question(level3, "star", "pillow", "flower"),
    question(level3, "flower", "vase", "candle"),
    question(level3, "flower", "basket", "star"),
    question(level3, "star", "candle", "book"),
  ],
};

export function drawQuestions(level: TestLevel) {
  const result = [...questions[level]];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
