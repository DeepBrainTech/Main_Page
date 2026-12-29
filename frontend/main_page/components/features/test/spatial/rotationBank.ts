import type { TestLevel } from "../testGames";
import { shuffle } from "../focus/conflictMetrics";

export const options = ["A", "B", "C", "D"] as const;
export type Option = typeof options[number];

export interface RotationQuestion {
  id: string;
  answer: string;
}

// The answer letters retain the order of the four figures in the source document.
export const rotationKeys: Record<TestLevel, string[]> = {
  1: ["C", "C", "D", "B", "A", "A", "A", "B", "B", "D", "B", "B", "D", "C", "C"],
  2: ["A", "B", "AC", "AC", "AD", "BD", "BC", "AC", "BD", "BC", "BD", "BD", "BC"],
  3: ["AD", "BC", "BD", "AD", "CD", "BD", "BD", "AD", "BC", "AC", "AD", "BD", "AD", "AC"],
};

export const practiceQuestions: RotationQuestion[] = [
  { id: "example", answer: "C" },
  { id: "1-2", answer: rotationKeys[1][1] },
  { id: "2-3", answer: rotationKeys[2][2] },
];

export function drawRotationQuestions(level: TestLevel) {
  // The teaching example and the first Level 1 item show the same object.
  const pool = rotationKeys[level].map((answer, index) => ({ id: `${level}-${index + 1}`, answer }))
    .filter(item => item.id !== "1-1" && !practiceQuestions.some(practice => practice.id === item.id));
  return shuffle(pool).slice(0, 10);
}

export function matchesRotation(question: RotationQuestion, selected: Option[]) {
  return selected.length === question.answer.length && options.every(letter =>
    question.answer.includes(letter) === selected.includes(letter)
  );
}
