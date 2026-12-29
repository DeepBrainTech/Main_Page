import { averageTime } from "../quest/QuestRunContext";
import type { TestLevel } from "../testGames";
import { medianTime } from "../test-ui/reasoningMetrics";
import { ageFromBirthday } from "../test-ui/testAge";
import type { Question } from "./orientationBank";

const younger = { 1: [45, 30, 18], 2: [55, 40, 25], 3: [65, 50, 35] };
const middle = { 1: [35, 23, 14], 2: [45, 30, 18], 3: [55, 40, 25] };
const ageBands = [
  { min: 7, label: "7–12", limits: younger },
  { min: 13, label: "13–18", limits: middle },
  { min: 19, label: "19–35", limits: { 1: [30, 20, 12], 2: [40, 27, 16], 3: [50, 35, 20] } },
  { min: 36, label: "36–64", limits: middle },
  { min: 65, label: "65+", limits: younger },
];

export function response(question: Question, selected: number | null, elapsedMs: number | null) {
  const difference = selected === null ? 90 : Math.abs(selected - question.direction);
  const error = Math.round(Math.min(difference, 360 - difference) * 10) / 10;
  return { question, selected, error, elapsedMs: selected === null ? null : elapsedMs };
}

export type Answer = ReturnType<typeof response>;

export function orientationReport(level: TestLevel, answers: Answer[], birthday?: string | null, active = true) {
  const age = ageFromBirthday(birthday);
  const band = ageBands.filter(group => age !== null && age >= group.min).at(-1);
  const valid = active && answers.length === 10;
  const completed = answers.filter(answer => answer.elapsedMs !== null);
  const times = completed.map(answer => answer.elapsedMs!).sort((a, b) => a - b);
  const mean = answers.reduce((sum, answer) => sum + Math.round(answer.error * 10), 0) / 100;
  const stars = valid && band ? band.limits[level].filter(limit => mean <= limit).length : null;
  const totalShift = completed.reduce((sum, answer) => sum + answer.question.shift, 0);
  return {
    valid, stars, ageBand: band?.label, mean,
    completed: completed.length,
    accuracy: answers.filter(answer => answer.error <= 30).length / 10,
    precise: answers.filter(answer => answer.error <= 10).length,
    averageMs: averageTime(times),
    median: medianTime(times),
    cost: totalShift ? times.reduce((sum, time) => sum + time, 0) / totalShift : null,
  };
}
