import type { TestLevel } from "../testGames";
import { ageFromBirthday } from "../test-ui/testAge";
import { shuffle } from "./conflictMetrics";

export const gridCount = 3;
export const gridSizes = { 1: 3, 2: 4, 3: 5 };

export interface GridTrial {
  seconds: number;
  errors: number;
}

export function createGrid(size: number, previous: number[][]) {
  const numbers = Array.from({ length: size ** 2 }, (_, index) => index + 1);
  let grid = shuffle(numbers);
  while (previous.some(layout => layout.every((value, index) => value === grid[index]))) {
    grid = shuffle(numbers);
  }
  return grid;
}

// Maximum average completion times in seconds for one, two and three stars.
const ageBands = [
  { min: 0, max: 12, label: "0–12", limits: { 1: [43, 32, 22], 2: [75, 55, 40], 3: [120, 90, 60] } },
  { min: 13, max: 18, label: "13–18", limits: { 1: [25, 20, 15], 2: [45, 35, 27], 3: [70, 55, 40] } },
  { min: 19, max: 35, label: "19–35", limits: { 1: [18, 14, 10], 2: [32, 24, 18], 3: [50, 38, 30] } },
  { min: 36, max: 64, label: "36–64", limits: { 1: [22, 17, 11], 2: [38, 29, 22], 3: [60, 45, 32] } },
  { min: 65, max: Infinity, label: "65+", limits: { 1: [32, 24, 16], 2: [58, 44, 32], 3: [90, 70, 50] } },
];

export function schulteReport(level: TestLevel, trials: GridTrial[], birthday?: string | null) {
  const age = ageFromBirthday(birthday);
  const band = ageBands.find(group => age !== null && age >= group.min && age <= group.max);
  const times = trials.map(trial => trial.seconds);
  const average = times.reduce((sum, time) => sum + time, 0) / gridCount;
  const errors = trials.reduce((sum, trial) => sum + trial.errors, 0);
  const targets = gridSizes[level] ** 2;
  const correct = targets * gridCount;
  const accuracy = correct / (correct + errors);
  const stars = band && accuracy >= 0.8 ? band.limits[level].filter(limit => average <= limit).length : null;
  return {
    ageBand: band?.label, stars, average, accuracy, errors, times,
    efficiency: targets / average,
    stability: Math.max(...times) - Math.min(...times),
  };
}
