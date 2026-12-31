"use client";

import FilterButton from "@/components/ui/FilterButton";

import { useSavedCourses } from "@/hooks/useSavedCourses";
import { useReadingProgress } from "@/hooks/useReadingProgress";
import { useEffect } from "react";
import { useTranslations } from "next-intl";
import CourseCard from "./CourseCard";
import StudyTools from "./StudyTools";
import { LEARNING_CATEGORIES, LEARNING_COURSES } from "@/config/learningCourses";
import { useUrlFilter } from "@/hooks/useUrlFilter";

type LearningCourseHomeProps = {
  progress: number;
  completedLessons: number;
  totalLessons: number;
  hasStarted: boolean;
  onOpenCourse: () => void;
};

export default function LearningCourseHome({ onOpenCourse, ...progress }: LearningCourseHomeProps) {
  const t = useTranslations("learning.home");
  const [category, setCategory] = useUrlFilter("category", LEARNING_CATEGORIES, "all");
  const { savedCourses, toggleSaved } = useSavedCourses();
  const reading = useReadingProgress();
  const loadReading = reading.load;
  useEffect(() => {
    const controller = new AbortController();
    void loadReading(controller.signal).catch(() => {
      // Keep the catalog usable if the progress summary is unavailable.
    });
    return () => controller.abort();
  }, [loadReading]);

  const courses = LEARNING_COURSES.filter((course) => category === "all" || course.category === category);

  return (
    <div className="w-full space-y-10 pb-10 font-app-body">
      <section aria-labelledby="learning-courses-heading" className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h2 id="learning-courses-heading" className="text-3xl font-medium text-[#106FAA] lg:text-4xl">{t("coursesHeading")}</h2>
          <div role="group" aria-label={t("courseCategoriesLabel")} className="flex flex-wrap gap-3">
            {LEARNING_CATEGORIES.map((id) => (
              <FilterButton
                key={id}
                selected={category === id}
                onClick={() => setCategory(id)}
              >
                {t(`courseCategories.${id}`)}
              </FilterButton>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 2xl:grid-cols-3">
          {courses.map((course) => {
            const cardProps = {
              title: t(course.titleKey),
              category: t(`courseCategories.${course.category}`),
              saved: savedCourses.includes(course.id),
              onToggleSaved: () => toggleSaved(course.id),
            };
            return "href" in course ? (
              <CourseCard key={course.id} {...cardProps} progress={Math.round(100 * reading.completed.length / course.totalLessons)}
                completedLessons={reading.completed.length} totalLessons={course.totalLessons}
                hasStarted={Boolean(reading.last)} href={course.href} />
            ) : (
              <CourseCard key={course.id} {...cardProps} {...progress} onStart={onOpenCourse} />
            );
          })}
          {courses.length === 0 ? (
            <p role="status" className="col-span-full rounded-2xl border border-white/70 bg-white/60 px-6 py-10 text-center text-[#333]/60">{t("noCourses")}</p>
          ) : null}
        </div>
      </section>

      <StudyTools />
    </div>
  );
}
