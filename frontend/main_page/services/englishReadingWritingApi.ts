import { apiFetch } from "@/lib/api-config";
import type { EnglishReadingCourseUnit } from "@/config/english-reading-writing/course";
export async function fetchEnglishReadingCourse(signal: AbortSignal): Promise<EnglishReadingCourseUnit[]> {
  const response = await apiFetch("/api/user/learning/english-reading-writing/course", { signal, cache: "no-store" });
  if (!response.ok) throw new Error("Course request failed");
  return response.json();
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

export async function submitWritingForFeedback(
  endpoint: string,
  sessionId: string,
  answer: string,
  locale: string,
  signal: AbortSignal,
  originalEssay?: string,
): Promise<WritingFeedbackHistory> {
  const response = await apiFetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      session_id: sessionId,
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
