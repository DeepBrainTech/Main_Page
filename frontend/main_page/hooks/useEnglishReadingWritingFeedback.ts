import { useEffect, useRef, useState } from "react";
import {
  submitWritingForFeedback,
  WritingFeedbackError,
  type WritingFeedbackHistory,
} from "@/services/englishReadingWritingApi";

export function useEnglishReadingWritingFeedback(endpoint: string | undefined, locale: string, path: "A" | "B", saved?: { session: string; result: WritingFeedbackHistory }, revising = false) {
  const [history, setHistory] = useState<WritingFeedbackHistory | null>(saved?.result ?? null);
  const [submitting, setSubmitting] = useState(false);
  const [isRevising, setIsRevising] = useState(revising);
  const [error, setError] = useState<number | null>(null);
  const sessionId = useRef<string | null>(saved?.session ?? null);
  const submissionRequest = useRef<AbortController | null>(null);

  useEffect(() => () => submissionRequest.current?.abort(), []);

  async function check(answer: string, originalEssay?: string) {
    if (!endpoint || submissionRequest.current) return;
    const currentSessionId = sessionId.current ??= crypto.randomUUID();
    const controller = new AbortController();
    submissionRequest.current = controller;
    setError(null);
    setSubmitting(true);
    try {
      const result = await submitWritingForFeedback(endpoint, currentSessionId, answer, locale, controller.signal, path, originalEssay);
      if (!controller.signal.aborted) {
        setHistory(result);
        setIsRevising(false);
      }
    } catch (error) {
      if (!controller.signal.aborted) setError(error instanceof WritingFeedbackError ? error.status : 0);
    } finally {
      if (submissionRequest.current === controller) {
        submissionRequest.current = null;
        setSubmitting(false);
      }
    }
  }

  return { history, submitting, isRevising, startRevision: () => setIsRevising(true), error, check };
}
