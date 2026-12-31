/**
 * Display-only diamond prices per course key. Authoritative charges: backend
 * `config/learning_commerce.py` and POST .../unlock-with-diamonds.
 * When adding a course, extend LEARNING_BUNDLE_COMMERCE and keep numbers in sync.
 */
export const ENGLISH_READING_COURSE_KEY = "english_reading_writing" as const;
export type LearningCourseKey = keyof typeof LEARNING_BUNDLE_COMMERCE;

export const LEARNING_BUNDLE_COMMERCE = {
  [ENGLISH_READING_COURSE_KEY]: {
    slug: "english-reading-writing",
    diamondsThreeMonth: 100,
    diamondsLifetime: 200,
  },
} as const;
