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
    shift: Math.abs(heading),
    direction: angle(bearing(origin, scene[target]!) - heading),
  };
}

export const example = question({
  flower: { x: 319.68, y: 160.94 }, pillow: { x: 80.64, y: 160.5 },
  basket: { x: 160.4, y: 275.36 }, candle: { x: 240.38, y: 35.92 },
  book: { x: 240.76, y: 240.64 }, vase: { x: 160.26, y: 80.7 },
  star: { x: 319.7, y: 319.04 },
}, "flower", "book", "star");

const shifts = {
  1: [15, -30, 30, -45, 45, -60, 75, -75, 90, -90],
  2: [60, -75, 75, -90, 90, -105, 105, -120, 135, -135],
  3: [90, -105, 120, -135, 135, -150, 165, -165, 180, 180],
};

function shuffled<T>(items: readonly T[]) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function offset(origin: Point, degrees: number, radius: number) {
  const radians = degrees * Math.PI / 180;
  return { x: origin.x + radius * Math.sin(radians), y: origin.y - radius * Math.cos(radians) };
}

function generate(shift: number, relative: number, count: number) {
  const [standing, facing, target, ...others] = shuffled(objects);
  const origin = { x: 175 + Math.random() * 50, y: 175 + Math.random() * 50 };
  const scene: Question["scene"] = {
    [standing]: origin,
    [facing]: offset(origin, shift, 100 + Math.random() * 40),
    [target]: offset(origin, shift + relative, 110 + Math.random() * 35),
  };

  // Keep the landmarks clear of each other and inside the 400-unit map.
  const slots = shuffled(Array.from({ length: 16 }, (_, i) => ({
    x: 48 + (i % 4) * 100 + Math.random() * 10,
    y: 48 + Math.floor(i / 4) * 100 + Math.random() * 10,
  })));
  for (const slot of slots) {
    if (Object.keys(scene).length === count) break;
    if (Object.values(scene).every(p => Math.hypot(p.x - slot.x, p.y - slot.y) >= 78)) {
      scene[others.shift()!] = slot;
    }
  }
  return question(scene, standing, facing, target);
}

export function drawQuestions(level: TestLevel) {
  const targets = shuffled([45, -45, 60, -60, 90, -90, 120, -120, 150, -150]);
  const count = { 1: 5, 2: 6, 3: 7 }[level];
  return shuffled(shifts[level]).map((shift, i) => generate(shift, targets[i], count));
}

export function drawPracticeQuestion() {
  return generate(30, 60, 5);
}
