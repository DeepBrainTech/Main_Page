import type { TestLevel } from "../testGames";
import { shuffle } from "../focus/conflictMetrics";

export const choices = ["A", "B", "C", "D", "E"] as const;
export type Choice = typeof choices[number];

export interface AnalogyQuestion {
  image: string;
  answer: Choice;
}

export const example: AnalogyQuestion = { image: "example", answer: "B" };

// Each sheet contains the three premises followed by the five original options.
export const answerKeys: Record<TestLevel, Choice[]> = {
  1: ["A", "B", "A", "B", "B", "A", "E", "B", "C", "D", "A", "C", "C", "A", "B"],
  2: ["C", "C", "E", "D", "C", "C", "A", "A", "C", "B", "E", "E", "C", "C", "E"],
  3: ["A", "B", "D", "C", "C", "C", "A", "D", "D", "B", "A", "B", "D", "D", "C", "A"],
};

export function drawAnalogies(level: TestLevel) {
  const pool = answerKeys[level].map((answer, index) => ({ image: `${level}-${index + 1}`, answer }));
  const groups = choices.map(choice => shuffle(pool.filter(item => item.answer === choice)));
  const selected: AnalogyQuestion[] = [];
  // Take one from each available position per pass, then hide the sampling order.
  while (selected.length < 10) {
    for (const group of shuffle(groups)) {
      const item = group.pop();
      if (item) selected.push(item);
      if (selected.length === 10) break;
    }
  }
  return shuffle(selected);
}
