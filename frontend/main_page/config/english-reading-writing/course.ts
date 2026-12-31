import type { EnglishReadingLesson } from "@/types/englishReadingWriting";

type LessonPreview = Pick<EnglishReadingLesson, "number" | "titleKey" | "durationA">;
export type EnglishReadingCourseLesson = EnglishReadingLesson | LessonPreview;
export type EnglishReadingCourseUnit = {
  locked: boolean;
  number: number;
  titleKey: string;
  overview?: {
    focusKey: string;
    goalKey: string;
    successCriteriaKeys: readonly string[];
    pathOverviewKey: string;
  };
  lessons: readonly EnglishReadingCourseLesson[];
};

export function hasEnglishReadingLessonContent(lesson: EnglishReadingCourseLesson): lesson is EnglishReadingLesson {
  return "passage" in lesson;
}
