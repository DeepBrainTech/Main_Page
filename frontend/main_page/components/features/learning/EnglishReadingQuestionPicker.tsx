"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";

const assets = "/learning/english-reading-writing";
const pageSize = 10;
const arrowClass = "grid size-11 shrink-0 place-items-center rounded-full border border-[#045E96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#045E96] disabled:opacity-40 sm:size-[49px]";

type Props = {
  current: number;
  furthest: number;
  numbers: readonly string[];
  markedQuestions: ReadonlySet<number>;
  onChoose: (index: number) => void;
};

export default function EnglishReadingQuestionPicker({ current, furthest, numbers, markedQuestions, onChoose }: Props) {
  const t = useTranslations("learning.home");
  const panelId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const scrollerRef = useRef<HTMLDivElement>(null);
  const activeNumberRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [scrollEdges, setScrollEdges] = useState({ start: true, end: true });
  const visibleEnd = Math.min(numbers.length, (Math.floor(furthest / pageSize) + 1) * pageSize);
  const position = t("lessonQuestionPosition", { number: numbers[current], total: numbers[numbers.length - 1] });

  useEffect(() => {
    const root = rootRef.current;
    const scroller = scrollerRef.current;
    if (!open || !root || !scroller) return;

    const updateEdges = () => {
      const start = scroller.scrollLeft < 1;
      const end = scroller.scrollWidth - scroller.clientWidth - scroller.scrollLeft < 1;
      setScrollEdges((edges) => edges.start === start && edges.end === end ? edges : { start, end });
    };

    const startIndex = Math.floor(current / pageSize) * pageSize;
    const first = scroller.children[startIndex] as HTMLElement | undefined;
    const active = activeNumberRef.current;
    const inset = (scroller.firstElementChild as HTMLElement | null)?.offsetLeft ?? 0;
    scroller.scrollLeft = first ? first.offsetLeft - inset : 0;
    if (active) {
      const activeEnd = active.offsetLeft + active.offsetWidth + inset;
      if (activeEnd > scroller.scrollLeft + scroller.clientWidth) {
        scroller.scrollLeft = activeEnd - scroller.clientWidth;
      }
      active.focus({ preventScroll: true });
    }
    updateEdges();

    const scrollWithWheel = (event: WheelEvent) => {
      const mode = event.deltaMode;
      if (event.ctrlKey || event.shiftKey || Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;

      const unit = mode === WheelEvent.DOM_DELTA_PAGE ? scroller.clientWidth
        : mode === WheelEvent.DOM_DELTA_LINE ? 16 : 1;
      const limit = scroller.scrollWidth - scroller.clientWidth;
      const currentOffset = Math.max(0, Math.min(limit, scroller.scrollLeft));
      const nextOffset = Math.max(0, Math.min(limit, currentOffset + event.deltaY * unit));
      if (nextOffset === currentOffset) return;

      event.preventDefault();
      scroller.scrollLeft = nextOffset;
    };
    const dismissOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !root.contains(event.target)) setOpen(false);
    };
    const observer = new ResizeObserver(updateEdges);
    observer.observe(scroller);
    root.addEventListener("wheel", scrollWithWheel, { passive: false });
    scroller.addEventListener("scroll", updateEdges, { passive: true });
    document.addEventListener("pointerdown", dismissOutside);
    return () => {
      observer.disconnect();
      root.removeEventListener("wheel", scrollWithWheel);
      scroller.removeEventListener("scroll", updateEdges);
      document.removeEventListener("pointerdown", dismissOutside);
    };
  }, [open, current, visibleEnd]);

  const scrollByGroup = (direction: -1 | 1) => {
    const scroller = scrollerRef.current;
    const first = scroller?.children[0] as HTMLElement | undefined;
    const second = scroller?.children[1] as HTMLElement | undefined;
    if (!scroller || !first || !second) return;
    const stride = second.offsetLeft - first.offsetLeft;
    const count = Math.max(1, Math.floor(scroller.clientWidth / stride));
    const index = Math.round(scroller.scrollLeft / stride) + direction * count;
    scroller.scrollTo({
      left: index * stride,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  };

  return (
    <div ref={rootRef} className="flex min-w-0 justify-center" onKeyDown={(event) => {
      if (event.key !== "Escape" || !open) return;
      setOpen(false);
      window.requestAnimationFrame(() => triggerRef.current?.focus());
    }}>
      <button ref={triggerRef} type="button" aria-expanded={open} aria-controls={panelId} onClick={() => setOpen(true)} className={`min-h-11 items-center gap-2 rounded-full bg-white px-5 py-2 text-[#045E96] shadow-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#045E96] ${open ? "hidden" : "inline-flex"}`}>
        {position}
        <Image src={`${assets}/question-picker-down.svg`} alt="" width={16} height={16} />
      </button>
      <div id={panelId} role="group" aria-label={t("lessonJumpToQuestion")} className={`max-w-full min-w-0 items-center justify-center gap-1 ${open ? "flex" : "hidden"}`}>
        <button type="button" aria-label={t("lessonPreviousQuestionGroup")} disabled={scrollEdges.start} onClick={() => scrollByGroup(-1)} className={arrowClass}>
          <Image src={`${assets}/question-picker-left.svg`} alt="" width={16} height={16} />
        </button>
        <div ref={scrollerRef} className="relative flex min-w-0 max-w-[32.5rem] gap-2 overflow-x-auto overflow-y-hidden p-1 [scrollbar-width:none] sm:max-w-[35.625rem] [&::-webkit-scrollbar]:hidden">
          {Array.from({ length: visibleEnd }, (_, index) => {
            const marked = markedQuestions.has(index);
            const active = index === current;
            const locked = index > furthest;
            const number = numbers[index];
            const label = t("lessonQuestionNumber", { number });
            return (
              <button
                key={index}
                ref={active ? activeNumberRef : undefined}
                type="button"
                aria-label={marked ? `${label}, ${t("lessonMarkedForReview")}` : label}
                aria-current={active ? "true" : undefined}
                disabled={locked}
                className={`grid size-11 shrink-0 place-items-center rounded-full border-2 text-base focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#045E96] disabled:cursor-not-allowed disabled:bg-white/50 disabled:text-[#6B7280] sm:size-[49px] ${active ? "border-[#045E96]" : "border-transparent"} ${marked ? "bg-[#FFB423] text-[#333]" : "bg-white text-[#045E96]"}`}
                onClick={() => {
                  setOpen(false);
                  onChoose(index);
                  if (active) window.requestAnimationFrame(() => triggerRef.current?.focus());
                }}
              >
                {number}
              </button>
            );
          })}
        </div>
        <button type="button" aria-label={t("lessonNextQuestionGroup")} disabled={scrollEdges.end} onClick={() => scrollByGroup(1)} className={arrowClass}>
          <Image src={`${assets}/question-picker-right.svg`} alt="" width={16} height={16} />
        </button>
      </div>
    </div>
  );
}
