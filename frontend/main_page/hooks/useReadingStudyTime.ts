import { useEffect, useState } from "react";
import { ENGLISH_READING_COURSE_KEY } from "@/config/learningCommerce";
import { visibleMilliseconds } from "@/lib/readingTime";
import { fetchLearningStudyTime, recordLearningStudyTime } from "@/services/learningApi";

export function useReadingStudyTime(studying: boolean) {
  const [seconds, setSeconds] = useState<number | null>(null);

  useEffect(() => {
    void fetchLearningStudyTime(ENGLISH_READING_COURSE_KEY)
      .then(data => setSeconds(previous => Math.max(previous ?? 0, data.total_seconds)))
      .catch(() => { /* Leave the counter unavailable until the next successful save. */ });
  }, []);

  useEffect(() => {
    if (!studying) return;
    let start = document.hidden ? null : performance.now();
    let remainder = 0;

    function save() {
      const now = performance.now();
      if (start !== null) {
        remainder += visibleMilliseconds(performance.getEntriesByType("visibility-state"), start, now);
      }
      start = document.hidden ? null : now;
      const duration = Math.floor(remainder / 1000);
      if (!duration) return;
      remainder -= duration * 1000;
      void recordLearningStudyTime(ENGLISH_READING_COURSE_KEY, duration, true)
        .then(data => setSeconds(previous => Math.max(previous ?? 0, data.total_seconds)))
        .catch(() => setSeconds(null));
    }

    const timer = window.setInterval(save, 60_000);
    document.addEventListener("visibilitychange", save);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", save);
      save();
    };
  }, [studying]);

  return seconds;
}
