import { averageTime } from "../quest/QuestRunContext";
export const conditions = ["congruent", "incongruent", "neutral"] as const;
export type Condition = (typeof conditions)[number];
export type Response = { condition: Condition; correct: boolean; rtMs: number | null };
export const trialCount = 15;

export function shuffle<T>(items: readonly T[]) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function summarize(responses: Response[]) {
  const correct = responses.filter(r => r.correct);
  const times = correct.flatMap(r => r.rtMs !== null && r.rtMs >= 200 ? [r.rtMs] : []).sort((a, b) => a - b);
  const middle = Math.floor(times.length / 2);
  const median = times.length ? (times[middle] + times[Math.floor((times.length - 1) / 2)]) / 2 : null;
  return { averageMs: averageTime(times), correct: correct.length, accuracy: correct.length / responses.length, median, validTimes: times.length };
}

export function conflictReport(responses: Response[], age: number | null, bands: readonly { min: number; label: string }[], thresholds: number[][]) {
  const overall = summarize(responses);
  const byCondition = conditions.map(condition => ({
    condition, ...summarize(responses.filter(r => r.condition === condition)),
  }));
  const [congruent, incongruent, neutral] = byCondition;
  const omissions = responses.filter(r => r.rtMs === null).length;
  const valid = responses.length === trialCount && omissions <= 1;
  const band = bands.filter(item => age !== null && age >= item.min).length - 1;
  const stars = valid && band >= 0 ? thresholds[band].filter(limit => overall.correct >= limit).length : null;
  const effects = byCondition.every(item => item.validTimes >= 3) ? {
    interference: incongruent.median! - neutral.median!,
    facilitation: neutral.median! - congruent.median!,
    totalEffect: incongruent.median! - congruent.median!,
  } : null;
  return {
    overall, byCondition, omissions, valid, stars, ageBand: bands[band]?.label, effects,
    accuracyInterference: neutral.accuracy - incongruent.accuracy,
  };
}
