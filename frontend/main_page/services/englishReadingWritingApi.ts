import { apiFetch } from "@/lib/api-config";
import type { EnglishReadingCourseUnit } from "@/config/english-reading-writing/course";
export async function fetchEnglishReadingCourse(signal: AbortSignal): Promise<EnglishReadingCourseUnit[]> {
  const response = await apiFetch("/api/user/learning/english-reading-writing/course", { signal, cache: "no-store" });
  if (!response.ok) throw new Error("Course request failed");
  const units: EnglishReadingCourseUnit[] = await response.json();
  const first = units[0]?.lessons[0];
  if (first?.number !== "1.1" || !("passage" in first)) throw new Error("Missing first lesson");
  return units.map(unit => ({ ...unit, locked: unit.number !== 1 && unit.locked !== false }));
}

export type WritingSubmission = {
  id: number;
  answer: string;
  word_count: number;
  feedback: { overall_feedback: string };
  total: number;
  mastered: boolean;
};

export type WritingFeedbackHistory = {
  original: WritingSubmission | null;
  latest: WritingSubmission | null;
  completed: boolean;
  revisions_remaining: number;
};

export class WritingFeedbackError extends Error {
  constructor(readonly status: number) {
    super("Writing feedback request failed");
  }
}

export type ShortAnswerResult = {
  passed: boolean;
  issue?: "empty" | "copy" | "length";
  criteria?: Record<string, boolean>;
  hint?: string;
};

export async function checkShortAnswer(
  lesson: string, path: "A" | "B", question: string, answer: string, locale: string, signal: AbortSignal,
): Promise<ShortAnswerResult> {
  const response = await apiFetch("/api/user/learning/english-reading-writing/check-short-answer", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ lesson, path, question, answer, locale: locale === "zh" ? "zh" : "en" }),
    signal,
    cache: "no-store",
  });
  if (!response.ok) throw new WritingFeedbackError(response.status);
  return response.json();
}

export async function submitWritingForFeedback(
  endpoint: string,
  sessionId: string,
  answer: string,
  locale: string,
  signal: AbortSignal,
  path: "A" | "B",
  originalEssay?: string,
): Promise<WritingFeedbackHistory> {
  const response = await apiFetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      session_id: sessionId,
      path,
      answer,
      locale: locale === "zh" ? "zh" : "en",
      ...(originalEssay === undefined ? {} : { original_essay: originalEssay }),
    }),
    signal,
    cache: "no-store",
  });
  if (!response.ok) throw new WritingFeedbackError(response.status);
  return response.json();
}
