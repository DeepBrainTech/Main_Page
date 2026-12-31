import type { TestLevel } from "../testGames";
import { reasoningReport, type Response } from "../test-ui/reasoningMetrics";

// Minimum correct answers out of ten for each star tier.
const ageBands = [
  { min: 0, label: "0–9", limits: { 1: [7, 8, 10], 2: [6, 7, 10], 3: [5, 7, 10] } },
  { min: 10, label: "10–12", limits: { 1: [7, 9, 10], 2: [7, 8, 10], 3: [6, 8, 10] } },
  { min: 13, label: "13–18", limits: { 1: [8, 9, 10], 2: [8, 9, 10], 3: [7, 9, 10] } },
  { min: 19, label: "19–30", limits: { 1: [9, 10, 10], 2: [9, 10, 10], 3: [8, 9, 10] } },
  { min: 31, label: "31–59", limits: { 1: [9, 9, 10], 2: [8, 9, 10], 3: [8, 9, 10] } },
  { min: 60, label: "60+", limits: { 1: [7, 9, 10], 2: [7, 8, 10], 3: [6, 8, 10] } },
];

export function transitiveReport(level: TestLevel, responses: Response[], birthday?: string | null) {
  return reasoningReport(level, responses, ageBands, birthday);
}
