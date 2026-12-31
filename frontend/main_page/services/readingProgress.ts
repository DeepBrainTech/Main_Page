import { apiFetch } from "@/lib/api-config";
import type { EnglishReadingPath as Path } from "@/types/englishReadingWriting";
import type { PassageAnnotation } from "@/lib/englishReadingAnnotations";
import type { ShortAnswerResult, WritingFeedbackHistory } from "./englishReadingWritingApi";

export type ReadingSummary = {
  learningSkip?: boolean;
  lesson: string;
  revision: number;
  preferred: Path;
  active: Path | null;
  completed: Path[];
};

export type ReadingSnapshot = {
  version: 1;
  activity: string;
  furthest: string;
  screen: "wordBank" | "first" | "second" | "third";
  cover: boolean;
  intro: 0 | -1 | -2;
  answers: Record<string, string>;
  annotations: PassageAnnotation[];
  essayAnnotations: PassageAnnotation[];
  formatting: string;
  revising: boolean;
};

export type Grades = {
  writing?: { session: string; result: WritingFeedbackHistory };
  "connect.0"?: { answer: string; result: ShortAnswerResult };
  interpretation?: { answer: string; result: ShortAnswerResult };
};

export type ReadingRecord = ReadingSummary & {
  sessions: Partial<Record<Path, ReadingSnapshot>>;
  grades: Partial<Record<Path, Grades>>;
};

export class ProgressError extends Error {
  constructor(readonly status: number) {
    super("Reading progress request failed");
  }
}

async function request<T>(suffix: string, body?: object, signal?: AbortSignal): Promise<T> {
  const response = await apiFetch("/api/user/learning/english-reading-writing/progress" + suffix, {
    cache: "no-store", signal,
    ...(body ? { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) throw new ProgressError(response.status);
  return response.json();
}

export const getReadingOverview = (signal: AbortSignal) => request<ReadingSummary[]>("", undefined, signal);
export const loadReadingLesson = (lesson: string) => request<ReadingRecord | null>("/" + lesson);
export const updateReadingLesson = (lesson: string, path: Path, revision: number,
  action: "start" | "prefer" | "save" | "complete", snapshot?: ReadingSnapshot) =>
  request<ReadingSummary>("/" + lesson, { path, revision, action, snapshot });
