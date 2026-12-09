"use client";

import Image from "next/image";
import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import {
  hasEnglishReadingLessonContent,
  type EnglishReadingCourseLesson,
  type EnglishReadingCourseUnit,
} from "@/config/english-reading-writing/course";
import { Link } from "@/lib/i18n-navigation";
import { fetchEnglishReadingCourse } from "@/services/englishReadingWritingApi";
import type { EnglishReadingPath } from "@/types/englishReadingWriting";
import EnglishReadingLesson from "./EnglishReadingLesson";

export default function EnglishReadingWritingCourse() {
  const t = useTranslations("learning.home");
  const common = useTranslations("common");
  const gameDetails = useTranslations("gameDetails");
  const idPrefix = useId();
  const [units, setUnits] = useState<EnglishReadingCourseUnit[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [expandedUnits, setExpandedUnits] = useState<number[]>([]);
  const [selection, setSelection] = useState<{
    lesson: EnglishReadingCourseLesson;
    unit: EnglishReadingCourseUnit;
  } | null>(null);
  const [unitPaths, setUnitPaths] = useState<Partial<Record<number, EnglishReadingPath>>>({});

  useEffect(() => {
    const controller = new AbortController();
    fetchEnglishReadingCourse(controller.signal)
      .then(setUnits)
      .catch(() => {
        if (!controller.signal.aborted) setLoadFailed(true);
      });
    return () => controller.abort();
  }, [loadAttempt]);

  const toggleUnit = (unitNumber: number) => {
    setExpandedUnits((current) =>
      current.includes(unitNumber)
        ? current.filter((number) => number !== unitNumber)
        : [...current, unitNumber],
    );
  };

  if (!units) {
    return (
      <main className="grid min-h-dvh place-items-center bg-[#F2F7FC] p-4 font-app-body text-[#555]">
        {loadFailed ? (
          <div role="alert" className="space-y-4 text-center">
            <p>{common("error")}</p>
            <button type="button" onClick={() => { setLoadFailed(false); setLoadAttempt((attempt) => attempt + 1); }} className="min-h-11 rounded-full bg-[#045E96] px-6 text-white">
              {gameDetails("retry")}
            </button>
          </div>
        ) : <p role="status">{common("loading")}</p>}
      </main>
    );
  }

  if (selection) {
    const { lesson, unit } = selection;
    const closeLesson = () => setSelection(null);
    if (!hasEnglishReadingLessonContent(lesson)) {
      return (
        <main className="min-h-dvh w-full space-y-5 bg-[#F2F7FC] p-4 font-app-body sm:p-6 xl:p-10">
          <button type="button" onClick={closeLesson} className="min-h-11 rounded-full bg-white px-5 text-[#045E96]">
            {t("lessonBack")}
          </button>
          <p className="rounded-2xl bg-white p-6 text-[#333]">{t("lessonContentComingSoon")}</p>
        </main>
      );
    }

    return (
      <EnglishReadingLesson
        key={`${unit.number}:${lesson.number}`}
        lesson={lesson}
        unitTitleKey={unit.titleKey}
        pathOverviewKey={unit.overview?.pathOverviewKey}
        initialPath={unit.lessons[0]?.number === lesson.number ? null : unitPaths[unit.number] ?? null}
        onPathStarted={(path) => setUnitPaths((current) => ({ ...current, [unit.number]: path }))}
        onClose={closeLesson}
      />
    );
  }

  return (
    <main className="min-h-dvh w-full space-y-5 bg-gradient-to-br from-[#F2F7FC] to-[#E3EEF5] p-4 font-app-body sm:p-6 xl:p-10">
      <nav aria-label={t("courseNavigation")} className="text-2xl font-semibold text-[#106FAA]">
        <Link href="/learning" className="text-[#106FAA] hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#045E96]">{t("coursesHeading")}</Link>
        <span aria-hidden className="mx-2 text-[#8CBBD8]">&gt;</span>
        <span>{t("englishReadingWritingCourseTitle")}</span>
      </nav>
      <p className="text-sm text-[#555]">{t("englishCoursePreview")} {t("lessonPreviewSteps")}</p>
      <section aria-label={t("englishReadingWritingCourseTitle")} className="space-y-4">
        {units.map((unit) => {
          const expanded = expandedUnits.includes(unit.number);
          const contentId = `${idPrefix}-unit-${unit.number}`;
          return (
            <article key={unit.number} className="rounded-2xl bg-white p-5 shadow-[0_2px_6px_rgba(0,0,0,0.06)] sm:p-6">
              <button type="button" aria-expanded={expanded} aria-controls={contentId} onClick={() => toggleUnit(unit.number)} className="flex w-full items-center justify-between gap-4 text-left focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#045E96]">
                <span className="flex flex-wrap items-center gap-3">
                  <span className="break-words text-lg font-semibold leading-5 text-[#045E96]">{t(unit.titleKey)}</span>
                </span>
                <Image src="/learning/english-reading-writing/unit-chevron.svg" alt="" width={20} height={20} aria-hidden className={`shrink-0 transition-transform motion-reduce:transition-none ${expanded ? "rotate-0" : "rotate-180"}`} />
              </button>
              <div id={contentId} hidden={!expanded} className="mt-4 border-t border-[#E5E7EB]">
                {unit.overview ? (
                  <section aria-labelledby={`${contentId}-goal`} className="space-y-3 border-b border-[#E5E7EB] px-2 py-4 text-sm leading-6 text-[#333] sm:px-4 sm:text-base">
                    <p className="font-medium text-[#045E96]">{t(unit.overview.focusKey)}</p>
                    <h3 id={`${contentId}-goal`} className="font-semibold">{t("unitLearningGoal")}</h3>
                    <p>{t(unit.overview.goalKey)}</p>
                    <h3 className="font-semibold">{t("unitSuccessCriteria")}</h3>
                    <ul className="list-disc space-y-1 ps-5">
                      {unit.overview.successCriteriaKeys.map((key) => <li key={key}>{t(key)}</li>)}
                    </ul>
                  </section>
                ) : null}
                <ol aria-label={t(unit.titleKey)} className="m-0 w-full list-none p-0">
                  {unit.lessons.map((lesson) => (
                    <li key={lesson.number} className="border-b border-[#E5E7EB] last:border-b-0">
                      <button type="button" onClick={() => setSelection({ lesson, unit })} className="flex min-h-14 w-full min-w-0 items-center gap-5 py-2 text-left hover:bg-[#F8FBFE] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#045E96]">
                        <span className="relative grid size-8 shrink-0 place-items-center">
                          <Image src="/learning/english-reading-writing/unit-number-active.svg" alt="" width={32} height={32} aria-hidden />
                          <span className="absolute text-xs font-bold leading-none text-[#045E96]">{lesson.number}</span>
                        </span>
                        <span className="min-w-0 flex-1 break-words text-base leading-5 text-[#333]">{t(`englishLessonTitles.${lesson.titleKey}`)}</span>
                      </button>
                    </li>
                  ))}
                </ol>
              </div>
            </article>
          );
        })}
      </section>
    </main>
  );
}
