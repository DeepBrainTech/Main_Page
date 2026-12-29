import type { TestLevel } from "../testGames";
import { shuffle } from "../focus/conflictMetrics";
import bank from "./paperFoldingBank.json";

export type Point = number[];
export interface Fold {
  normal: Point;
  offset: number;
  paper: Point[];
  after: Point[];
  flap: Point[];
  crease: Point[];
  arrow: Point[];
}

export interface Pattern {
  holes: Point[];
  type: string;
  asset?: string;
}

export interface PaperQuestion {
  id: string;
  steps: Fold[];
  punch: Point;
  holes: Point[];
  wrong: Pattern[];
}

export interface Trial {
  question: PaperQuestion;
  options: Pattern[];
  correct: number;
}

function makeTrial(question: PaperQuestion, correct: number): Trial {
  const options = shuffle(question.wrong);
  options.splice(correct, 0, { holes: question.holes, type: "correct" });
  return { question, options, correct };
}

export function practiceTrials(): Trial[] {
  return [
    {
      question: { id: "example", steps: [], punch: [], holes: [], wrong: [] },
      options: [
        { holes: [], type: "correct", asset: "lower" },
        { holes: [], type: "position", asset: "middle" },
        { holes: [], type: "position", asset: "upper" },
        { holes: [[25, 78], [75, 78]], type: "position" },
        { holes: [[13, 78], [87, 22]], type: "reflection" },
      ],
      correct: 0,
    },
    makeTrial(bank[1][0], 2),
    makeTrial(bank[2][0], 4),
  ];
}

export function drawPaperTrials(level: TestLevel) {
  const pool = bank[level - 1];
  const take = (group: number, count: number, layers?: number) =>
    shuffle(pool.filter(q => q.group === group && (layers === undefined || q.layers === layers))).slice(0, count);

  let questions: PaperQuestion[];
  if (level === 1) {
    questions = [...take(0, 4), ...take(1, 4), ...take(2, 2)];
  } else if (level === 2) {
    questions = [...take(0, 6), ...take(1, 2, 2), ...take(1, 2, 4)];
  } else {
    questions = [...take(0, 4), ...take(1, 4), ...take(2, 1, 4), ...take(2, 1, 8)];
  }
  const positions = shuffle([0, 0, 1, 1, 2, 2, 3, 3, 4, 4]);
  return shuffle(questions).map((question, index) => makeTrial(question, positions[index]));
}
