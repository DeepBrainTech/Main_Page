import { useEffect, useRef, useState } from "react";
import {
  submitWritingForFeedback,
  WritingFeedbackError,
  type WritingFeedbackHistory,
} from "@/services/englishReadingWritingApi";

export function useEnglishReadingWritingFeedback(endpoint: string | undefined, locale: string) {
  const [history, setHistory] = useState<WritingFeedbackHistory | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [isRevising, setIsRevising] = useState(false);
  const [error, setError] = useState<number | null>(null);
  const sessionId = useRef<string | null>(null);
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
      const result = await submitWritingForFeedback(endpoint, currentSessionId, answer, locale, controller.signal, originalEssay);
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
