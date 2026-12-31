"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import { hasEnglishReadingLessonContent, type EnglishReadingCourseUnit } from "@/config/english-reading-writing/course";
import { fetchEnglishReadingCourse } from "@/services/englishReadingWritingApi";

export type FlashCardProps = {
  completedLessons: string[];
  status: "loading" | "ready" | "failed";
};

function buildCards(units: EnglishReadingCourseUnit[], completed: string[]) {
  return units.flatMap(unit => unit.lessons).filter(hasEnglishReadingLessonContent).flatMap(lesson => {
    if (!completed.includes(lesson.number)) return [];
    const definitions = new Map<string, string>();
    for (const question of lesson.vocabularyQuestions) {
      definitions.set(question.term, question.options[question.correctIndex]);
    }
    const matching = lesson.vocabularyMatching;
    matching.terms.forEach((term, i) => {
      if (!definitions.has(term)) definitions.set(term, matching.definitions[matching.correctDefinitionIndices[i]]);
    });
    return Array.from(definitions, ([term, meaning]) => ({ lesson: lesson.number, term, meaning }));
  });
}

export default function ReadingFlashCards({ completedLessons, status }: FlashCardProps) {
  const t = useTranslations("learning.home.flashCards");
  const [open, setOpen] = useState(false);
  const [cards, setCards] = useState<ReturnType<typeof buildCards>>([]);
  const [failed, setFailed] = useState(false);
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const card = cards[index];

  useEffect(() => {
    if (!open || cards.length) return;
    const controller = new AbortController();
    void fetchEnglishReadingCourse(controller.signal).then(units => {
      if (controller.signal.aborted) return;
      const deck = buildCards(units, completedLessons);
      if (!deck.length) throw new Error("No accessible exercises");
      setCards(deck);
    }).catch(() => {
      if (!controller.signal.aborted) {
        setFailed(true);
        setOpen(false);
      }
    });
    return () => controller.abort();
  }, [open, cards.length, completedLessons]);

  const button = "min-h-11 rounded-xl bg-[#045E96] px-4 text-sm font-semibold text-white hover:bg-[#106FAA]";
  return (
    <article className="flex min-h-[18.5rem] flex-col gap-3 rounded-2xl bg-white p-6 text-[#045E96] shadow-sm">
      <h3 className="text-2xl font-semibold">{t("title")}</h3>
      {open && card ? (
        <>
          <div aria-live="polite" className="flex flex-1 flex-col gap-2">
            <p>{t("position", { lesson: card.lesson, current: index + 1, total: cards.length })}</p>
            <button type="button" className="flex-1 rounded-xl bg-[#EDF4FC] p-4" onClick={() => setFlipped(!flipped)}>
              <span lang="en" className="block text-lg font-semibold">{flipped ? card.meaning : card.term}</span>
              <span className="mt-2 block text-sm underline">{t(flipped ? "word" : "meaning")}</span>
            </button>
          </div>
          <div className="flex flex-wrap justify-between gap-2">
            <button type="button" className={button} onClick={() => { setIndex((index + cards.length - 1) % cards.length); setFlipped(false); }}>{t("previous")}</button>
            <button type="button" className="min-h-11 underline" onClick={() => { setOpen(false); setFlipped(false); }}>{t("close")}</button>
            <button type="button" className={button} onClick={() => { setIndex((index + 1) % cards.length); setFlipped(false); }}>{t("next")}</button>
          </div>
        </>
      ) : (
        <>
          <p role="status">{t(status === "failed" || failed ? "error" : status === "loading" || open ? "loading" : completedLessons.length ? "description" : "empty")}</p>
          {!!completedLessons.length && !open && (
            <button type="button" className={button + " mt-auto self-start"} onClick={() => { setFailed(false); setOpen(true); }}>{t("start")}</button>
          )}
        </>
      )}
    </article>
  );
}
