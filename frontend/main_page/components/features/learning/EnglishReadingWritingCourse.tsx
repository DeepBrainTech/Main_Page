"use client";

import Image from "next/image";
import { useEffect, useId, useState } from "react";
import { useTranslations } from "next-intl";
import { useSearchParams } from "next/navigation";
import {
  hasEnglishReadingLessonContent,
  type EnglishReadingCourseLesson,
  type EnglishReadingCourseUnit,
} from "@/config/english-reading-writing/course";
import { Link } from "@/lib/i18n-navigation";
import { fetchEnglishReadingCourse } from "@/services/englishReadingWritingApi";
import type { ReadingRecord } from "@/services/readingProgress";
import { useReadingProgress } from "@/hooks/useReadingProgress";
import { useReadingStudyTime } from "@/hooks/useReadingStudyTime";
import { estimatedCourseHours } from "@/lib/readingTime";
import EnglishReadingLesson from "./EnglishReadingLesson";
import EnglishReadingPractice from "./EnglishReadingPractice";
import UnlockCourseDialog from "./UnlockCourseDialog";
import { ENGLISH_READING_COURSE_KEY } from "@/config/learningCommerce";

const assets = "/learning/english-reading-writing";
const heading = "font-['Titan_One'] text-xl 2xl:text-2xl";

export default function EnglishReadingWritingCourse() {
  const progress = useReadingProgress();
  const [unlockUnit, setUnlockUnit] = useState<number>();
  const t = useTranslations("learning.home");
  const common = useTranslations("common");
  const gameDetails = useTranslations("gameDetails");
  const idPrefix = useId();
  const [units, setUnits] = useState<EnglishReadingCourseUnit[] | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [expandedUnits, setExpandedUnits] = useState<number[] | null>(null);
  const [selection, setSelection] = useState<{
    lesson: EnglishReadingCourseLesson;
    unit: EnglishReadingCourseUnit;
    record: ReadingRecord;
    review?: "A" | "B";
  } | null>(null);
  const seconds = useReadingStudyTime(Boolean(selection && hasEnglishReadingLessonContent(selection.lesson)));

  const loadProgress = progress.load;
  const searchParams = useSearchParams();
  useEffect(() => {
    if (!units || selection || searchParams.get("courseNotice") !== "expired") return;
    setUnlockUnit(units.find(unit => unit.locked)?.number);
    const url = new URL(window.location.href);
    url.searchParams.delete("courseNotice");
    window.history.replaceState(null, "", url);
  }, [searchParams, selection, units]);
  useEffect(() => {
    const controller = new AbortController();
    Promise.all([fetchEnglishReadingCourse(controller.signal), loadProgress(controller.signal)])
      .then(([course]) => { if (!controller.signal.aborted) setUnits(course); })
      .catch(() => {
        if (!controller.signal.aborted) setLoadFailed(true);
      });
    return () => controller.abort();
  }, [loadAttempt, loadProgress]);

  if (!units) {
    return (
      <div className="grid min-h-64 place-items-center p-4 font-app-body text-[#555]">
        {loadFailed ? (
          <div role="alert" className="space-y-4 text-center">
            <p>{common("error")}</p>
            <button type="button" onClick={() => { setLoadFailed(false); setLoadAttempt((attempt) => attempt + 1); }} className="min-h-11 rounded-full bg-[#045E96] px-6 text-white">
              {gameDetails("retry")}
            </button>
          </div>
        ) : <p role="status">{common("loading")}</p>}
      </div>
    );
  }

  if (selection) {
    const { lesson, unit, record, review } = selection;
    const closeLesson = () => {
      setSelection(null);
      if (!record.completed.length && progress.completed.includes(lesson.number)) {
        setExpandedUnits(null);
        setUnits(null);
        setLoadAttempt(attempt => attempt + 1);
      }
    };
    if (!hasEnglishReadingLessonContent(lesson)) {
      return (
        <div className="w-full space-y-5 font-app-body">
          <button type="button" onClick={closeLesson} className="min-h-11 rounded-full bg-white px-5 text-[#045E96]">
            {t("lessonBack")}
          </button>
          <p className="rounded-2xl bg-white p-6 text-[#333]">{t("lessonContentComingSoon")}</p>
        </div>
      );
    }

    return (
      <EnglishReadingLesson
        key={`${lesson.number}:${review ?? record.active ?? "choose"}`}
        lesson={lesson}
        pathOverviewKey={unit.overview?.pathOverviewKey}
        record={record}
        review={review}
        onSaved={progress.record}
        onStarted={(row) => setSelection({ ...selection, record: { ...record, ...row },
          review: row.active ? undefined : row.preferred })}
        onClose={closeLesson}
      />
    );
  }

  const done = (lesson: EnglishReadingCourseLesson) => progress.completed.includes(lesson.number);
  const lessons = units.flatMap(unit => unit.lessons);
  const next = lessons.find(lesson => !done(lesson));
  const reachable = new Set(next ? lessons.slice(0, lessons.indexOf(next) + 1) : lessons);
  const canOpen = (lesson: EnglishReadingCourseLesson) => reachable.has(lesson) && hasEnglishReadingLessonContent(lesson);
  const available = units.filter(unit => !unit.locked).flatMap(unit => unit.lessons.filter(canOpen));
  const target = available.find(lesson => lesson.number === progress.last && progress.active.has(lesson.number))
    ?? available.find(lesson => !done(lesson)) ?? available[0];
  const current = units.find(unit => unit.lessons.includes(target))!;
  const expanded = expandedUnits ?? [current.number];
  const completed = lessons.filter(done).length;
  const percent = Math.round(completed * 100 / lessons.length);
  const title = t("englishReadingWritingCourseTitle");
  const lockedUnit = units.find(unit => unit.locked);
  const showUnlock = lockedUnit && units.filter(unit => !unit.locked).every(unit => unit.lessons.every(done));
  const estimate = estimatedCourseHours(lessons);
  const studyTime = seconds === null ? "—" : t("readingHours", { hours: Math.floor(seconds / 360) / 10 });
  const stats = (
    <div className={`flex flex-wrap gap-y-2 font-medium ${showUnlock ? "flex-col text-sm @3xl:text-base" : "gap-x-6"}`}>
      <span className="flex items-center gap-2">
        <Image src={`${assets}/book.svg`} width={24} height={24} alt="" />
        {showUnlock ? t("readingTotalLessons", { count: lessons.length }) : t("courseLessonCount", { completed, total: lessons.length })}
      </span>
      <span className="flex items-center gap-2" title={t(showUnlock ? "readingTimeEstimate" : "readingTimeSpent")}>
        <Image src={`${assets}/clock.svg`} width={24} height={24} alt={t(showUnlock ? "readingTimeEstimate" : "readingTimeSpent")} />
        {showUnlock ? estimate === null ? "—" : t("readingHours", { hours: estimate }) : studyTime}
      </span>
    </div>
  );
  const action = t(done(target) && !progress.active.has(target.number) ? "readingReview" : progress.last ? "continueLearning" : "startLearning");

  function toggle(unit: EnglishReadingCourseUnit) {
    const open = expanded.includes(unit.number);
    setExpandedUnits(open ? expanded.filter(n => n !== unit.number) : [...expanded, unit.number]);
  }

  async function start(unit: EnglishReadingCourseUnit, lesson: EnglishReadingCourseLesson) {
    if (unit.locked || !canOpen(lesson)) return;
    const record = await progress.open(lesson.number);
    if (!record) return;
    setSelection({ unit, lesson, record });
    window.scrollTo(0, 0);
  }

  return (
    <div className="grid items-start gap-5 font-app-body text-[#045E96] [overflow-wrap:anywhere] xl:grid-cols-[minmax(0,1fr)_minmax(18rem,28%)]">
      {progress.failed && <p role="alert" className="col-span-full text-red-700">{common("error")} {gameDetails("retry")}</p>}
      <div className="min-w-0 space-y-5">
        <nav aria-label={t("courseNavigation")} className="text-xl font-semibold text-[#106FAA]">
          <Link href="/learning" className="font-medium hover:underline">{t("readingHub")}</Link>
          <span aria-hidden className="mx-2 text-[#8CBBD8]">&gt;</span>{title}
        </nav>
        {showUnlock ? (
          <section className="@container overflow-clip rounded-[2rem] border-2 border-[#D2DFE8] bg-[#F7FAFD]">
            <div className="grid @lg:grid-cols-[43%_1fr]">
              <div className="flex min-w-0 flex-col justify-center gap-4 p-5 @3xl:p-6">
                <h1 className="text-balance font-['Titan_One'] text-lg leading-tight @3xl:text-[1.375rem]">{title}</h1>
                <div className="grid grid-cols-[minmax(0,13rem)_max-content] items-center gap-4 @3xl:gap-10">
                  <div className="relative aspect-[5/3] overflow-clip">
                    <Image src={`${assets}/course.png`} width={280} height={210} alt="" unoptimized
                      className="absolute left-1/2 top-1/2 w-[135%] max-w-none -translate-1/2" />
                  </div>
                  {stats}
                </div>
              </div>
              <button type="button" aria-haspopup="dialog" onClick={() => setUnlockUnit(lockedUnit.number)}
                className="relative isolate grid grid-rows-[1fr_auto_1fr] overflow-clip bg-[#FFE6A0] px-5 py-3 text-left text-[#754D14] hover:bg-[#FFDF83] focus-visible:outline-offset-[-4px] @3xl:px-9">
                <Image src={`${assets}/unlock-ring.svg`} width={213} height={213} alt="" className="absolute -right-[82px] -bottom-[70px] -z-10" />
                <Image src={`${assets}/unlock-center.svg`} width={163} height={163} alt="" className="absolute -right-[73px] -bottom-[52px] -z-10" />
                <span className="row-start-2 flex items-start gap-4 @3xl:gap-5">
                  <Image src={`${assets}/unlock.svg`} width={48} height={48} alt="" className="shrink-0" />
                  <span className="flex max-w-[23rem] flex-col gap-2">
                    <span className="font-['Titan_One'] text-2xl leading-tight @3xl:text-[2rem]">{t("readingUnlockAll")}</span>
                    <span>{t("readingLocked")}</span>
                  </span>
                </span>
                <span className="row-start-3 mt-3 place-self-end rounded-full bg-[#754D14] px-5 py-2.5 font-medium text-white @3xl:mb-4">{t("unlockBannerButton")}</span>
              </button>
            </div>
          </section>
        ) : (
          <section className="@container rounded-[2rem] border-2 border-[#D2DFE8] bg-[#F7FAFD] p-5">
            <div className="flex flex-col items-center gap-4 @lg:flex-row @2xl:gap-7">
              <div className="relative aspect-[5/3] w-36 shrink-0 overflow-clip @lg:w-[24%]">
                <Image src={`${assets}/course.png`} width={320} height={210} alt="" unoptimized
                  className="absolute -left-[17.92%] -top-[22.82%] h-[146.28%] w-[134.58%] max-w-none" />
              </div>
              <div className="w-full min-w-0 flex-1">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#D2DFE8] pb-4">
                  <h1 className={heading}>{title}</h1>
                  {stats}
                </div>
                <h2 className="mt-4 text-xl font-semibold text-[#333]">{t(current.titleKey)}</h2>
                <p className="mt-2 text-slate-600">{target.number} {t(`englishLessonTitles.${target.titleKey}`)}</p>
                <div className="mt-6 flex flex-wrap items-end justify-end gap-4">
                  {progress.last && (
                    <div className="min-w-32 flex-1">
                      <div className="mb-2 flex justify-between text-sm text-slate-600">{t("courseProgress")}<span>{percent}%</span></div>
                      <div className="h-3 rounded-full bg-gray-200"><div className="h-full rounded-full bg-[#045E96]" style={{ width: `${percent}%` }} /></div>
                    </div>
                  )}
                  <button type="button" disabled={progress.opening} onClick={() => start(current, target)} className="min-h-11 rounded-full bg-[#045E96] px-6 font-semibold text-white hover:bg-[#106FAA]">{action}</button>
                </div>
              </div>
            </div>
          </section>
        )}
        {units.map(unit => {
          const open = expanded.includes(unit.number);
          const contentId = `${idPrefix}-unit-${unit.number}`;
          return (
            <article key={unit.number} className="rounded-2xl bg-white px-4 py-3 shadow-sm sm:px-6">
              <h2>
                <button type="button" aria-expanded={open} aria-controls={contentId} onClick={() => toggle(unit)}
                  className="flex min-h-11 w-full items-center gap-3 text-left text-lg font-semibold">
                  <span className="flex-1">{t(unit.titleKey)}</span>
                  {unit.locked ? <Image src={`${assets}/lock.svg`} alt={t("readingLocked")} width={12} height={14} />
                    : unit.lessons.every(done) && (
                      <span className="grid size-7 shrink-0 place-items-center rounded-full border-2 border-[#15803D] bg-white">
                        <Image src={`${assets}/unit-check.svg`} alt="100%" width={22} height={22} />
                      </span>
                    )}
                  <Image src={`${assets}/unit-chevron.svg`} alt="" width={20} height={20} className={open ? "" : "rotate-180"} />
                </button>
              </h2>
              <div id={contentId} hidden={!open}>
                {unit.locked && (
                  <div className="my-2 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#FED893] bg-[#FFF8E8] px-4 py-3 text-[#7A4500]">
                    {t("readingLocked")}
                    <button type="button" aria-haspopup="dialog" onClick={() => setUnlockUnit(unit.number)} className="rounded-full bg-[#754B12] px-5 py-2 text-white hover:underline">{t("unlockBannerButton")}</button>
                  </div>
                )}
                <ol aria-label={t(unit.titleKey)}>
                  {unit.lessons.map((lesson, index) => {
                    const highlight = lesson === target;
                    const finished = done(lesson);
                    const locked = unit.locked || !canOpen(lesson);
                    const reason = unit.locked ? t("readingLocked") : locked
                      ? t("readingPrerequisite", { lesson: lessons[lessons.indexOf(lesson) - 1].number }) : undefined;
                    return (
                      <li key={lesson.number} className="relative py-1.5">
                        {index < unit.lessons.length - 1 && <span aria-hidden className={`absolute left-5 top-1/2 h-full border-l ${finished ? "border-green-600" : "border-gray-200"}`} />}
                        <button type="button" disabled={locked || progress.opening} title={reason} onClick={() => start(unit, lesson)}
                          className="flex min-h-14 w-full items-center gap-3 text-left enabled:hover:text-[#045E96] disabled:cursor-not-allowed disabled:text-slate-500 sm:gap-5">
                          <span className={`relative grid size-10 shrink-0 place-items-center rounded-full font-semibold ${finished ? "border-2 border-green-600 bg-white" : highlight ? "bg-[#045E96] text-white" : "bg-gray-200 text-slate-600"}`}>
                            {locked ? <Image src={`${assets}/lock.svg`} alt={reason ?? ""} width={12} height={14} />
                              : finished ? <Image src={`${assets}/check.svg`} alt="100%" width={12} height={12} /> : index + 1}
                          </span>
                          <span className={`flex min-h-14 flex-1 flex-wrap items-center gap-2 rounded-xl px-3 py-2 ${highlight ? "bg-[#EDF4FC]" : locked ? "" : "hover:bg-[#F7FAFD]"}`}>
                            <span className={`min-w-32 flex-1 ${locked ? "" : "text-[#333]"} ${highlight ? "font-semibold" : ""}`}>{t(`englishLessonTitles.${lesson.titleKey}`)}</span>
                            {unit.number === 1 && <span className="rounded-md bg-green-100 px-2 py-0.5 text-xs font-medium text-green-800">{t("readingFree")}</span>}
                            <span className="text-sm text-slate-600">{lesson.durationA}</span>
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </div>
            </article>
          );
        })}
      </div>
      <aside className="grid min-w-0 items-start gap-6 md:grid-cols-2 xl:grid-cols-1">
        <section className="rounded-[2rem] bg-white p-6 shadow-md 2xl:p-8">
          <h2 className={heading}>{t("readingProgress")}</h2>
          {units.map(unit => {
            const value = unit.lessons.length ? Math.round(100 * unit.lessons.filter(done).length / unit.lessons.length) : 0;
            return (
              <div key={unit.number} className="mt-5 flex items-center gap-3 font-medium text-[#333]">
                {t("readingUnit", { number: unit.number })}
                <div role="progressbar" aria-label={t(unit.titleKey)} aria-valuenow={value} className="h-3 flex-1 rounded-full bg-gray-200">
                  <div className="h-full rounded-full bg-[#045E96]" style={{ width: `${value}%` }} />
                </div>
                <span className="w-10 text-right">{value}%</span>
              </div>
            );
          })}
        </section>
        <EnglishReadingPractice key={target.number} words={hasEnglishReadingLessonContent(target) ? target.wordBank : []} />
      </aside>
      <UnlockCourseDialog
        course={ENGLISH_READING_COURSE_KEY}
        open={unlockUnit !== undefined}
        onClose={() => setUnlockUnit(undefined)}
        onUnlocked={() => {
          setExpandedUnits(null);
          setUnits(null);
          setLoadAttempt(attempt => attempt + 1);
        }}
      />
    </div>
  );
}
