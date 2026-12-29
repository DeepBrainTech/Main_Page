import type { TestLevel } from "../testGames";
import { reasoningReport, type Response } from "../test-ui/reasoningMetrics";

// Round each minimum up to the first attainable score out of ten.
const ageBands = [
  { min: 6, label: "6–9", limits: { 1: [3, 5, 7], 2: [3, 4, 6], 3: [2, 3, 5] } },
  { min: 10, label: "10–12", limits: { 1: [5, 6, 8], 2: [4, 5, 7], 3: [3, 5, 7] } },
  { min: 13, label: "13–17", limits: { 1: [6, 8, 9], 2: [5, 7, 9], 3: [5, 6, 8] } },
  { min: 18, label: "18–30", limits: { 1: [7, 8, 10], 2: [6, 8, 9], 3: [6, 7, 9] } },
  { min: 31, label: "31–59", limits: { 1: [7, 8, 10], 2: [6, 7, 9], 3: [5, 7, 9] } },
  { min: 60, label: "60+", limits: { 1: [6, 7, 9], 2: [4, 6, 8], 3: [4, 5, 7] } },
];

export function analogyReport(level: TestLevel, responses: Response[], birthday?: string | null) {
  return reasoningReport(level, responses, ageBands, birthday);
}
