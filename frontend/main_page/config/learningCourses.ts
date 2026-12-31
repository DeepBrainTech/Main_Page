export const LEARNING_CATEGORIES = ["all", "math", "language", "chess"] as const;

export type LearningCategory = (typeof LEARNING_CATEGORIES)[number];

export const LEARNING_COURSES = [
  { id: "mental_math", category: "math", titleKey: "mentalMathCourseTitle" },
  {
    id: "english_reading_writing",
    category: "language",
    titleKey: "englishReadingWritingCourseTitle",
    totalLessons: 10,
    href: "/learning/english-reading-writing",
  },
] as const;
