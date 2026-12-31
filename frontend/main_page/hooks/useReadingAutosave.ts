import { useCallback, useEffect, useRef, useState } from "react";
import { ProgressError, updateReadingLesson, type ReadingSnapshot, type ReadingSummary } from "@/services/readingProgress";
import type { EnglishReadingPath } from "@/types/englishReadingWriting";

export function useReadingAutosave(
  initial: ReadingSummary, path: EnglishReadingPath, snapshot: ReadingSnapshot | null,
  onSaved: (record: ReadingSummary) => void,
) {
  const current = useRef(initial);
  const latest = useRef(snapshot);
  const queue = useRef(Promise.resolve());
  const persisted = useRef("");
  const [error, setError] = useState<"readingConflict" | "readingSaveFailed" | "readingIncomplete">();
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [finished, setFinished] = useState(false);
  const save = useCallback(async (action: "save" | "complete" | "prefer" | "start", data: ReadingSnapshot | null) => {
    const previous = queue.current;
    let ok = false;
    queue.current = previous.then(async () => {
      if (action === "save" && (current.current.active !== path || !data || persisted.current === JSON.stringify(data))) {
        ok = true;
        return;
      }
      setSaving(true);
      try {
        const row = await updateReadingLesson(initial.lesson, path, current.current.revision, action, data ?? undefined);
        current.current = row;
        if (data) persisted.current = JSON.stringify(data);
        if (action === "complete") setFinished(true);
        onSaved(row);
        setError(undefined);
        ok = true;
      } catch (err) {
        setError(err instanceof ProgressError && err.status === 409 ? "readingConflict"
          : action === "complete" && err instanceof ProgressError && err.status === 422 ? "readingIncomplete" : "readingSaveFailed");
      } finally {
        setSaving(false);
      }
    });
    await queue.current;
    return ok;
  }, [initial.lesson, path, onSaved]);

  const serialized = JSON.stringify(snapshot);
  const enabled = Boolean(snapshot) && !finished && error !== "readingConflict";
  useEffect(() => {
    latest.current = snapshot;
  }, [snapshot]);

  useEffect(() => {
    if (!enabled) return;
    const timer = window.setTimeout(() => void save("save", latest.current), 800);
    return () => window.clearTimeout(timer);
  }, [serialized, enabled, save]);

  useEffect(() => {
    if (!enabled) return;
    const flush = () => void save("save", latest.current);
    const hide = () => { if (document.hidden) flush(); };
    const warn = (event: BeforeUnloadEvent) => {
      if (persisted.current !== JSON.stringify(latest.current)) {
        event.preventDefault();
        event.returnValue = true;
      }
    };
    const timer = window.setInterval(flush, 10000);
    document.addEventListener("visibilitychange", hide);
    window.addEventListener("beforeunload", warn);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", hide);
      window.removeEventListener("beforeunload", warn);
    };
  }, [enabled, save]);

  async function commit(action: "save" | "complete" | "prefer" | "start", done: (row: ReadingSummary) => void) {
    if (busy || error === "readingConflict") return;
    setBusy(true);
    if (await save(action, snapshot)) done(current.current);
    setBusy(false);
  }

  return { commit, busy, saving, error, finished };
}
