// Each lesson lists the estimated range for the default learning path in minutes.
export function estimatedCourseHours(lessons: readonly { durationA: string }[]) {
  let minutes = 0;
  for (const lesson of lessons) {
    const range = /^(\d+)(?:\s*[–-]\s*(\d+))?\s*minutes?$/i.exec(lesson.durationA);
    if (!range) return null;
    minutes += (Number(range[1]) + Number(range[2] ?? range[1])) / 2;
  }
  return Math.round(minutes / 60);
}

export function visibleMilliseconds(
  entries: readonly Pick<PerformanceEntry, "name" | "startTime">[],
  start: number,
  end: number,
) {
  // The caller starts a new interval on every return to the foreground.
  if (!entries.length) return end - start;
  let elapsed = 0;
  for (const [index, entry] of entries.entries()) {
    if (entry.name !== "visible") continue;
    const until = Math.min(end, entries[index + 1]?.startTime ?? end);
    elapsed += Math.max(0, until - Math.max(start, entry.startTime));
  }
  return elapsed;
}
