import type { TestLevel } from "../testGames";
import { shuffle } from "../focus/conflictMetrics";

export const answerKeys: Record<TestLevel, string[]> = {
  1: ["D", "A", "D", "C", "C", "B", "C", "C", "A", "B", "C", "D", "D", "B", "C", "B", "D", "D", "D"],
  2: ["B", "B", "D", "C", "C", "B", "D", "C", "B", "D", "D", "A", "A", "A", "A"],
  3: ["B", "B", "D", "C", "A", "D", "C", "C", "A", "B", "D", "A", "B", "C", "A", "D", "D", "A"],
};

export interface ConstructionQuestion {
  id: string;
  prompt: "cube" | "impossible" | "shape";
  answer: number;
}

export function drawConstructionQuestions(level: TestLevel): ConstructionQuestion[] {
  const pool = answerKeys[level].map((letter, index): ConstructionQuestion => ({
    id: `${level}-${index + 1}`,
    prompt: level === 2 && index < 3 ? "impossible" : level === 3 && index >= 12 ? "shape" : "cube",
    answer: "ABCD".indexOf(letter),
  }));
  return shuffle(pool).slice(0, 10);
}
