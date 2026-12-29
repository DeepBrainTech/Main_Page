import type { TestLevel } from "../testGames";

export const HANOI_LEVELS = [3, 4, 5] as const;
export const HANOI_TIME_LIMIT_MS = 300_000;
export const TARGET_PEG = 2;

type ScoredDiskCount = (typeof HANOI_LEVELS)[number];
export type DiskCount = 2 | ScoredDiskCount;
export type HanoiStatus = "completed" | "timeout" | "invalid";

export const HANOI_AGE_GROUPS = [
  { id: "children", maxAge: 11 },
  { id: "teens", maxAge: 18 },
  { id: "youngAdults", maxAge: 35 },
  { id: "middleAged", maxAge: 64 },
  { id: "seniors", maxAge: Infinity },
] as const;

export type HanoiAgeGroup = (typeof HANOI_AGE_GROUPS)[number]["id"];

const STAR_THRESHOLDS = {
  3: {
    children: [50, 40, 30],
    teens: [32, 25, 19],
    youngAdults: [23, 18, 14],
    middleAged: [33, 26, 20],
    seniors: [82, 65, 50],
  },
  4: {
    children: [115, 90, 70],
    teens: [90, 71, 53],
    youngAdults: [72, 57, 43],
    middleAged: [102, 81, 61],
    seniors: [188, 150, 113],
  },
  5: {
    children: [215, 170, 130],
    teens: [190, 150, 115],
    youngAdults: [175, 140, 105],
    middleAged: [230, 185, 140],
    seniors: [292, 235, 175],
  },
} as const;

export function getHanoiAgeGroup(age: number | null): HanoiAgeGroup | null {
  if (age === null || age < 7) return null;
  return HANOI_AGE_GROUPS.find(({ maxAge }) => age <= maxAge)?.id ?? null;
}

export function getHanoiRating(result: HanoiResult, ageGroup: HanoiAgeGroup | null) {
  if (result.status !== "completed" || ageGroup === null) return null;
  const thresholds = STAR_THRESHOLDS[result.disks][ageGroup];
  const stars = thresholds.filter((seconds) => result.elapsedMs <= seconds * 1_000).length;
  return { stars, thresholds };
}

export function createHanoiBoard(disks: DiskCount) {
  return {
    pegs: [Array.from({ length: disks }, (_, index) => disks - index), [], []] as number[][],
    moves: 0,
    violations: 0,
    selected: null as number | null,
    illegal: false,
  };
}

type Board = ReturnType<typeof createHanoiBoard>;

export interface HanoiResult {
  disks: ScoredDiskCount;
  status: HanoiStatus;
  elapsedMs: number;
  moves: number;
  violations: number;
}

interface HanoiState {
  phase: "intro" | "practice" | "practiced" | "active" | "result";
  board: Board;
  levelIndex: number;
  startedAt: number;
  input: string | null;
  results: Partial<Record<ScoredDiskCount, HanoiResult>>;
}

export function createHanoiState(level: TestLevel): HanoiState {
  return {
    phase: "intro",
    board: createHanoiBoard(2),
    levelIndex: level - 1,
    startedAt: 0,
    input: null,
    results: {},
  };
}

type Action =
  | { type: "practice" }
  | { type: "begin" | "retry" | "timeout" | "interrupt"; now: number }
  | { type: "select"; peg: number; disk?: number; now: number; input: string };

function finish(state: HanoiState, status: HanoiStatus, now: number): HanoiState {
  const disks = HANOI_LEVELS[state.levelIndex];
  const { moves, violations } = state.board;
  const elapsedMs = status === "timeout" ? HANOI_TIME_LIMIT_MS : now - state.startedAt;
  const result = { disks, status, elapsedMs, moves, violations };
  return { ...state, phase: "result", results: { ...state.results, [disks]: result } };
}

function selectPeg(board: Board, peg: number, disk?: number): Board {
  const top = board.pegs[peg].at(-1);
  const source = board.selected;
  if (source === null) {
    if (disk !== undefined && disk !== top) {
      return { ...board, violations: board.violations + 1, illegal: true };
    }
    return { ...board, selected: top === undefined ? null : peg, illegal: false };
  }
  if (source === peg) {
    if (disk !== undefined && disk !== top) {
      return { ...board, violations: board.violations + 1, illegal: true };
    }
    return { ...board, selected: null, illegal: false };
  }

  const moving = board.pegs[source][board.pegs[source].length - 1];
  if (top !== undefined && moving > top) {
    return { ...board, selected: null, violations: board.violations + 1, illegal: true };
  }
  const pegs = board.pegs.map((stack, index) => {
    if (index === source) return stack.slice(0, -1);
    if (index === peg) return [...stack, moving];
    return stack;
  });
  return { pegs, selected: null, moves: board.moves + 1, violations: board.violations, illegal: false };
}

export function hanoiReducer(state: HanoiState, action: Action): HanoiState {
  switch (action.type) {
    case "practice":
      return state.phase === "intro" ? { ...state, phase: "practice" } : state;
    case "begin":
    case "retry": {
      if (state.phase !== "practiced" && state.phase !== "result") return state;
      const levelIndex = state.phase === "result" && action.type === "begin"
        ? state.levelIndex + 1
        : state.levelIndex;
      const disks = HANOI_LEVELS[levelIndex];
      if (disks === undefined) return state;
      return {
        ...state,
        levelIndex,
        phase: "active",
        board: createHanoiBoard(disks),
        startedAt: action.now,
        input: null,
      };
    }
    case "timeout":
      return state.phase === "active" && action.now - state.startedAt >= HANOI_TIME_LIMIT_MS
        ? finish(state, "timeout", action.now)
        : state;
    case "interrupt":
      return state.phase === "active" ? finish(state, "invalid", action.now) : state;
    case "select": {
      if (state.phase !== "practice" && state.phase !== "active") return state;
      if (state.phase === "active" && action.now - state.startedAt >= HANOI_TIME_LIMIT_MS) {
        return finish(state, "timeout", action.now);
      }
      if (state.phase === "active" && state.input !== null && state.input !== action.input) {
        return finish(state, "invalid", action.now);
      }
      const board = selectPeg(state.board, action.peg, action.disk);
      const next = { ...state, board, input: action.input };
      const disks = state.phase === "practice" ? 2 : HANOI_LEVELS[state.levelIndex];
      if (board.pegs[TARGET_PEG].length !== disks) return next;
      return state.phase === "practice" ? { ...next, phase: "practiced" } : finish(next, "completed", action.now);
    }
  }
}
