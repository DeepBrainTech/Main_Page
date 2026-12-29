import type { TestLevel } from "../testGames";
import { reasoningReport, type Response } from "../test-ui/reasoningMetrics";

export interface PaperResponse extends Response {
  error: string | null;
}

const ageBands = [
  { min: 7, label: "7–12", limits: { 1: [6, 7, 9], 2: [5, 6, 8], 3: [4, 5, 7] } },
  { min: 13, label: "13–18", limits: { 1: [7, 8, 9], 2: [6, 7, 9], 3: [5, 6, 8] } },
  { min: 19, label: "19–35", limits: { 1: [8, 9, 10], 2: [7, 8, 9], 3: [6, 7, 9] } },
  { min: 36, label: "36–64", limits: { 1: [7, 8, 9], 2: [6, 7, 8], 3: [5, 6, 8] } },
  { min: 65, label: "65+", limits: { 1: [6, 7, 8], 2: [5, 6, 7], 3: [4, 5, 7] } },
];

export function paperReport(level: TestLevel, responses: PaperResponse[], birthday?: string | null) {
  const report = reasoningReport(level, responses, ageBands, birthday, { minElapsedMs: 0, minResponses: 10 });
  return {
    ...report,
    reflections: responses.filter(r => r.error === "reflection").length,
    positions: responses.filter(r => r.error === "position").length,
  };
}
