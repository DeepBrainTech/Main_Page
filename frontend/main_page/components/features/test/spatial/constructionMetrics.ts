import type { TestLevel } from "../testGames";
import { reasoningReport, type Response } from "../test-ui/reasoningMetrics";

const ageBands = [
  { min: 7, label: "7–12", limits: { 1: [5, 7, 9], 2: [4, 6, 8], 3: [4, 5, 7] } },
  { min: 13, label: "13–18", limits: { 1: [6, 8, 9], 2: [5, 7, 9], 3: [5, 6, 8] } },
  { min: 19, label: "19–35", limits: { 1: [7, 8, 9], 2: [6, 8, 9], 3: [5, 7, 9] } },
  { min: 36, label: "36–64", limits: { 1: [6, 8, 9], 2: [5, 7, 8], 3: [5, 6, 8] } },
  { min: 65, label: "65+", limits: { 1: [5, 7, 8], 2: [4, 6, 7], 3: [4, 5, 7] } },
];

export function constructionReport(level: TestLevel, responses: Response[], birthday?: string | null) {
  return reasoningReport(level, responses, ageBands, birthday, { minElapsedMs: 0, minResponses: 10 });
}
