import type { TestLevel } from "../testGames";

export type Landmark = "flower" | "pillow" | "basket" | "candle" | "book" | "vase" | "star";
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
  book: { x: 167.85, y: 54.64 },
  candle: { x: 320, y: 345.36 },
  basket: { x: 167.85, y: 345.36 },
};

const level2 = {
  flower: { x: 44, y: 200 },
  star: { x: 122, y: 64.9 },
  book: { x: 200, y: 44 },
  candle: { x: 278, y: 335.1 },
  basket: { x: 335.1, y: 122 },
  vase: { x: 278, y: 64.9 },
};

const level3 = {
  flower: { x: 200, y: 200 },
  star: { x: 200, y: 50 },
  book: { x: 200, y: 350 },
  candle: { x: 50, y: 200 },
  basket: { x: 90.19, y: 50 },
  vase: { x: 145.1, y: 145.1 },
  pillow: { x: 286.6, y: 350 },
};

export const practiceQuestions = [
  question(level1, "flower", "book", "star"),
  question(level1, "star", "flower", "candle"),
  question(level1, "book", "flower", "basket"),
];

export const example = practiceQuestions[0];

// Standing and facing set the perspective shift. The target sets the response.
const questions = {
  1: [
    question(level1, "flower", "book", "candle"),
    question(level1, "star", "book", "flower"),
    question(level1, "candle", "flower", "star"),
    question(level1, "candle", "flower", "basket"),
    question(level1, "candle", "star", "flower"),
    question(level1, "basket", "book", "candle"),
    question(level1, "flower", "star", "book"),
    question(level1, "flower", "star", "candle"),
    question(level1, "star", "flower", "book"),
    question(level1, "basket", "candle", "book"),
  ],
  2: [
    question(level2, "flower", "vase", "candle"),
    question(level2, "candle", "flower", "basket"),
    question(level2, "star", "book", "flower"),
    question(level2, "star", "vase", "flower"),
    question(level2, "vase", "star", "candle"),
    question(level2, "book", "flower", "candle"),
    question(level2, "vase", "basket", "flower"),
    question(level2, "book", "star", "basket"),
    question(level2, "flower", "candle", "book"),
    question(level2, "vase", "flower", "basket"),
  ],
  3: [
    question(level3, "vase", "candle", "star"),
    question(level3, "vase", "candle", "basket"),
    question(level3, "vase", "book", "star"),
    question(level3, "vase", "book", "basket"),
    question(level3, "vase", "flower", "basket"),
    question(level3, "flower", "pillow", "candle"),
    question(level3, "flower", "book", "star"),
    question(level3, "flower", "book", "vase"),
    question(level3, "flower", "candle", "book"),
    question(level3, "flower", "candle", "pillow"),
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
