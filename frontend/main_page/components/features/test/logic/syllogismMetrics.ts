import type { TestLevel } from "../testGames";
import { reasoningReport, type Response } from "../test-ui/reasoningMetrics";

// Use the lower end of each range as the minimum number correct out of ten.
const ageBands = [
  { min: 0, label: "0–9", limits: { 1: [5, 6, 8], 2: [4, 5, 7], 3: [4, 5, 7] } },
  { min: 10, label: "10–12", limits: { 1: [5, 7, 8], 2: [5, 6, 8], 3: [4, 6, 7] } },
  { min: 13, label: "13–17", limits: { 1: [6, 7, 9], 2: [5, 7, 8], 3: [5, 6, 8] } },
  { min: 18, label: "18–30", limits: { 1: [6, 7, 9], 2: [6, 7, 9], 3: [5, 7, 8] } },
  { min: 31, label: "31–59", limits: { 1: [6, 7, 9], 2: [5, 7, 9], 3: [5, 7, 8] } },
  { min: 60, label: "60+", limits: { 1: [5, 7, 8], 2: [5, 6, 8], 3: [4, 6, 7] } },
];

export function syllogismReport(level: TestLevel, responses: Response[], birthday?: string | null) {
  return reasoningReport(level, responses, ageBands, birthday);
}
