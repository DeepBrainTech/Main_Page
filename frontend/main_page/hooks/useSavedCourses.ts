import { useEffect, useState } from "react";

const SAVED_COURSES_KEY = "learning.savedCourses";

export function useSavedCourses() {
  const [savedCourses, setSavedCourses] = useState<string[]>([]);

  useEffect(() => {
    try {
      const stored: unknown = JSON.parse(localStorage.getItem(SAVED_COURSES_KEY) ?? "[]");
      if (Array.isArray(stored)) {
        setSavedCourses(stored.filter((id): id is string => typeof id === "string"));
      }
    } catch {
      // Favorites remain available in memory when browser storage is unavailable.
    }
  }, []);

  const toggleSaved = (courseId: string) => {
    const next = savedCourses.includes(courseId)
      ? savedCourses.filter((id) => id !== courseId)
      : [...savedCourses, courseId];
    setSavedCourses(next);
    try {
      localStorage.setItem(SAVED_COURSES_KEY, JSON.stringify(next));
    } catch {
      // A storage failure must not prevent browsing or opening a course.
    }
  };

  return { savedCourses, toggleSaved };
}
