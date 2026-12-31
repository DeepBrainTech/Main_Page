import { useCallback, useState } from "react";
import { getReadingOverview, loadReadingLesson, type ReadingSummary, type ReadingRecord } from "@/services/readingProgress";

export function useReadingProgress() {
  const [rows, setRows] = useState<ReadingSummary[]>([]);
  const [opening, setOpening] = useState(false);
  const [failed, setFailed] = useState(false);
  const load = useCallback(async (signal: AbortSignal) => {
    const data = await getReadingOverview(signal);
    if (!signal.aborted) setRows(data);
  }, []);
  const record = useCallback((row: ReadingSummary) => {
    setRows(previous => [row, ...previous.filter(item => item.lesson !== row.lesson)]);
  }, []);
  async function open(lesson: string): Promise<ReadingRecord | undefined> {
    if (opening) return;
    setOpening(true);
    setFailed(false);
    try {
      const saved = await loadReadingLesson(lesson);
      if (saved) record(saved);
      return saved ?? { lesson, revision: 0, active: null, preferred: "A", completed: [], sessions: {}, grades: {} };
    } catch {
      setFailed(true);
    } finally {
      setOpening(false);
    }
  }

  return {
    load, open, record, opening, failed,
    completed: rows.filter(row => row.completed.length).map(row => row.lesson),
    active: new Set(rows.filter(row => row.active).map(row => row.lesson)),
    last: rows[0]?.lesson,
  };
}
