import type { TestLevel } from "../testGames";

export type Ball = "R" | "Y" | "B" | "G" | "P";
export type Board = Ball[][];
type Problem = readonly [start: string, goal: string, expectedMoves: number];

export const LONDON_LEVELS: Record<TestLevel, {
  capacities: readonly number[];
  problems: readonly Problem[];
}> = {
  1: {
    capacities: [3, 2, 1],
    problems: [
      ["Y|RB|", "B|RY|", 3],
      ["|BR|Y", "RYB||", 3],
      ["Y|R|B", "B|R|Y", 3],
      ["RY|B|", "YR|B|", 4],
      ["R|YB|", "BYR||", 4],
      ["BRY||", "R|Y|B", 4],
      ["RB||Y", "YB||R", 5],
      ["|YB|R", "|RB|Y", 5],
      ["|YR|B", "Y|BR|", 6],
      ["RY||B", "BY|R|", 6],
    ],
  },
  2: {
    capacities: [4, 2, 1],
    problems: [
      ["RYB|G|", "RBY|G|", 4],
      ["RB|YG|", "RB|GY|", 4],
      ["RG|B|Y", "RYBG||", 5],
      ["RB|Y|G", "RGY|B|", 5],
      ["RYG|B|", "RG|Y|B", 6],
      ["RY|B|G", "RG|YB|", 6],
      ["RY|BG|", "RBY||G", 7],
      ["RGB||Y", "RB|G|Y", 7],
      ["R|GB|Y", "RGBY||", 8],
      ["RYGB||", "R|YB|G", 8],
    ],
  },
  3: {
    capacities: [4, 3, 2],
    problems: [
      ["P|GR|YB", "PYB||RG", 5],
      ["PGB|Y|R", "PBY|G|R", 5],
      ["GRYP|B|", "B|YRG|P", 6],
      ["RBGP||Y", "B|PY|GR", 6],
      ["|BRG|YP", "YR|B|GP", 7],
      ["PRY||GB", "PYRB|G|", 7],
      ["G|YRB|P", "RGBY||P", 8],
      ["RP|YG|B", "YB|GP|R", 8],
      ["RPG|BY|", "PB|GYR|", 9],
      ["RY|PBG|", "GYB|RP|", 10],
    ],
  },
};

export const LONDON_AGE_GROUPS = ["children", "teens", "youngAdults", "middleAged", "seniors"] as const;
export type LondonAgeGroup = typeof LONDON_AGE_GROUPS[number];

const thresholds = {
  1: [[60, 75, 90], [65, 80, 92], [65, 82, 93], [60, 78, 90], [50, 65, 85]],
  2: [[50, 67, 85], [57, 75, 90], [60, 78, 92], [50, 68, 87], [45, 60, 82]],
  3: [[50, 63, 82], [55, 70, 87], [60, 80, 92], [55, 70, 87], [45, 60, 80]],
};

export function getLondonAgeGroup(age: number): LondonAgeGroup | null {
  if (age < 7) return null;
  if (age < 12) return "children";
  if (age < 18) return "teens";
  if (age < 31) return "youngAdults";
  if (age < 61) return "middleAged";
  return "seniors";
}

export function londonStars(level: TestLevel, group: LondonAgeGroup, score: number) {
  return thresholds[level][LONDON_AGE_GROUPS.indexOf(group)].filter((minimum) => score >= minimum).length;
}

function encode(board: Board) {
  return board.map((stack) => stack.join("")).join("|");
}

function move(board: Board, from: number, to: number): Board {
  const ball = board[from].at(-1)!;
  return board.map((stack, index) => {
    if (index === from) return stack.slice(0, -1);
    if (index === to) return [...stack, ball];
    return stack;
  });
}

function shortestPath(start: Board, goal: Board, capacities: readonly number[]) {
  const target = encode(goal);
  const queue = [{ board: start, distance: 0 }];
  const seen = new Set([encode(start)]);
  for (let i = 0; i < queue.length; i++) {
    const { board, distance } = queue[i];
    if (encode(board) === target) return distance;
    for (const [from, stack] of board.entries()) {
      if (!stack.length) continue;
      for (const [to, capacity] of capacities.entries()) {
        if (from === to || board[to].length >= capacity) continue;
        const next = move(board, from, to);
        const key = encode(next);
        if (seen.has(key)) continue;
        seen.add(key);
        queue.push({ board: next, distance: distance + 1 });
      }
    }
  }
  return -1;
}

// Each stack is encoded from the bottom up. Verify the authored progression against legal moves.
function verifyProblem([initial, target, expected]: Problem, capacities: readonly number[]) {
  const start = initial.split("|").map((stack) => [...stack] as Ball[]);
  const goal = target.split("|").map((stack) => [...stack] as Ball[]);
  const valid = [start, goal].every((board) =>
    board.length === capacities.length && board.every((stack, i) => stack.length <= capacities[i])
  );
  const minimum = valid ? shortestPath(start, goal, capacities) : -1;
  if (minimum !== expected) throw new Error(`Invalid London problem: ${initial} → ${target}`);
  return { start, goal, minimum, capacities };
}

const practice = verifyProblem(["RYB||", "R|B|Y", 2], LONDON_LEVELS[1].capacities);
type Puzzle = typeof practice;

export function getLondonPuzzles(level: TestLevel) {
  const { problems, capacities } = LONDON_LEVELS[level];
  return problems.map((problem) => verifyProblem(problem, capacities));
}

export function createTrial(puzzle: Puzzle) {
  return {
    puzzle, board: puzzle.start, selected: null as number | null,
    moves: 0, violations: 0, firstMove: null as number | null,
    error: null as "capacity" | null,
  };
}

export type Trial = ReturnType<typeof createTrial>;

export function selectPeg(trial: Trial, peg: number, now: number): Trial {
  const { selected, board, puzzle } = trial;
  if (selected === peg) return { ...trial, selected: null, error: null };
  if (selected === null) {
    if (!board[peg].length) return trial;
    return { ...trial, selected: peg, error: null };
  }
  if (board[peg].length >= puzzle.capacities[peg]) {
    return { ...trial, violations: trial.violations + 1, error: "capacity" };
  }
  return {
    ...trial, board: move(board, selected, peg), selected: null, error: null,
    moves: trial.moves + 1, firstMove: trial.firstMove ?? now,
  };
}

export function finishTrial(trial: Trial, startedAt: number, now: number) {
  const { puzzle, board, moves, violations, firstMove } = trial;
  const completed = encode(board) === encode(puzzle.goal);
  if (!completed && moves < puzzle.minimum * 3) return null;
  const extra = moves - puzzle.minimum;
  return {
    puzzle, board, moves, violations, completed, extra,
    efficiency: completed ? puzzle.minimum / moves * 100 : 0,
    perfect: completed && extra === 0 && violations === 0,
    planning: (firstMove ?? now) - startedAt,
    execution: now - (firstMove ?? now),
    total: now - startedAt,
  };
}

export type LondonResult = NonNullable<ReturnType<typeof finishTrial>> & { level: TestLevel; number: number };

export function summarizeLondon(results: LondonResult[]) {
  const completed = results.filter((result) => result.completed);
  const average = (value: (result: LondonResult) => number) =>
    results.reduce((sum, result) => sum + value(result), 0) / results.length;
  return {
    score: average((result) => result.efficiency),
    optimal: results.filter((result) => result.perfect).length,
    completed: completed.length,
    violations: results.reduce((sum, result) => sum + result.violations, 0),
    extra: completed.length ? completed.reduce((sum, result) => sum + result.extra, 0) / completed.length : null,
    actual: average((result) => result.moves),
    minimum: average((result) => result.puzzle.minimum),
    planning: average((result) => result.planning),
    execution: average((result) => result.execution),
    total: average((result) => result.total),
  };
}

export const practicePuzzle = practice;
