"use client";

import { Fragment, useEffect, useRef, useState, type PointerEvent } from "react";
import { useTranslations } from "next-intl";
import type { EnglishReadingVocabularyMatching as VocabularyMatching } from "@/types/englishReadingWriting";

type Side = "term" | "definition";
type Choice = { side: Side; index: number };
type Point = { x: number; y: number };
type Drag = { source: Choice; pointerId: number; start: Point; active: boolean };
type Preview = { source: Choice; from: Point; to: Point; target: number | null; opacity?: number };

const dragThreshold = 5;
const snapRadius = 28;
const releaseDuration = 140;
const matchingColumns = "grid grid-cols-[minmax(0,1fr)_var(--matching-gap)_minmax(0,1fr)] [--matching-gap:clamp(1rem,14.55%,7.0625rem)]";

function connectionPath(from: Point, to: Point, side: Side) {
  const bend = Math.min(48, Math.abs(to.x - from.x) * 0.42);
  const direction = side === "term" ? 1 : -1;
  return `M ${from.x} ${from.y} C ${from.x + direction * bend} ${from.y}, ${to.x - direction * bend} ${to.y}, ${to.x} ${to.y}`;
}

type Props = {
  exercise: VocabularyMatching;
  columnHeadings?: { terms: string; definitions: string };
  matches: readonly string[];
  checked: boolean;
  onMatch: (term: number, definition: number) => void;
};

export default function EnglishReadingVocabularyMatching({ exercise, columnHeadings, matches, checked, onMatch }: Props) {
  const t = useTranslations("learning.home");
  const [pending, setPending] = useState<Choice | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const boardRef = useRef<HTMLDivElement>(null);
  const handles = useRef<Record<Side, Array<HTMLSpanElement | null>>>({ term: [], definition: [] });
  const drag = useRef<Drag | null>(null);
  const currentPreview = useRef<Preview | null>(null);
  const frame = useRef<number | null>(null);
  const suppressPointerClick = useRef(false);
  const { terms, definitions, correctDefinitionIndices } = exercise;
  const rowCount = Math.max(terms.length, definitions.length);
  const [rowCenters, setRowCenters] = useState<number[]>([]);

  useEffect(() => {
    const board = boardRef.current;
    if (!board) return;
    // Wrapped definitions can make adjacent rows different heights.
    const dots = Array.from({ length: rowCount }, (_, i) => handles.current.term[i] ?? handles.current.definition[i]);
    const observer = new ResizeObserver(() => {
      const top = board.getBoundingClientRect().top;
      setRowCenters(dots.map(dot => {
        const rect = dot?.getBoundingClientRect();
        return rect ? rect.top + rect.height / 2 - top : 0;
      }));
    });
    observer.observe(board);
    for (const dot of dots) if (dot?.parentElement) observer.observe(dot.parentElement);
    return () => observer.disconnect();
  }, [exercise, rowCount]);
  const dragSource = preview?.opacity === undefined ? preview?.source : undefined;

  useEffect(() => () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
  }, []);

  const showPreview = (next: Preview | null) => {
    currentPreview.current = next;
    setPreview(next);
  };

  const stopFrame = () => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    frame.current = null;
  };

  const matchPair = (term: number, definition: number) => {
    const message = matches[term] === String(definition)
      ? t("lessonVocabularyPairRemoved", { term: terms[term] })
      : t("lessonVocabularyPairCreated", { term: terms[term], definition: definitions[definition] });
    setAnnouncement(message);
    onMatch(term, definition);
  };

  const choose = (side: Side, index: number) => {
    if (pending?.side === side && pending.index === index) {
      setPending(null);
    } else if (!pending || pending.side === side) {
      setPending({ side, index });
    } else {
      const term = side === "term" ? index : pending.index;
      const definition = side === "definition" ? index : pending.index;
      matchPair(term, definition);
      setPending(null);
    }
  };

  const measurePreview = (source: Choice, pointer: Point): Preview | null => {
    const board = boardRef.current?.getBoundingClientRect();
    const origin = handles.current[source.side][source.index]?.getBoundingClientRect();
    if (!board || !origin) return null;

    const center = (rect: DOMRect) => ({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 });
    const relative = (point: Point) => ({ x: point.x - board.left, y: point.y - board.top });
    const oppositeSide = source.side === "term" ? "definition" : "term";
    let target: number | null = null;
    let end = pointer;
    let nearest = Infinity;

    handles.current[oppositeSide].forEach((handle, index) => {
      if (!handle) return;
      const point = center(handle.getBoundingClientRect());
      const distance = Math.hypot(pointer.x - point.x, pointer.y - point.y);
      const card = handle.parentElement?.getBoundingClientRect();
      const overCard = card && pointer.x >= card.left && pointer.x <= card.right &&
        pointer.y >= card.top && pointer.y <= card.bottom;
      const score = overCard ? 0 : distance;
      if ((overCard || distance <= snapRadius) && score < nearest) {
        nearest = score;
        target = index;
        end = point;
      }
    });

    return { source, from: relative(center(origin)), to: relative(end), target };
  };

  const startDrag = (event: PointerEvent<HTMLSpanElement>, source: Choice) => {
    if (!event.isPrimary || event.button !== 0 || drag.current) return;
    drag.current = { source, pointerId: event.pointerId, start: { x: event.clientX, y: event.clientY }, active: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };

  const moveDrag = (event: PointerEvent<HTMLDivElement>) => {
    const gesture = drag.current;
    if (!gesture || event.pointerId !== gesture.pointerId) return;
    const point = { x: event.clientX, y: event.clientY };

    if (!gesture.active) {
      if (Math.hypot(point.x - gesture.start.x, point.y - gesture.start.y) < dragThreshold) return;
      gesture.active = true;
      suppressPointerClick.current = true;
      setPending(null);
    }

    stopFrame();
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      showPreview(measurePreview(gesture.source, point));
    });
  };

  const animateRelease = (start: Preview, committed: boolean) => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      showPreview(null);
      return;
    }
    const beganAt = performance.now();
    const draw = (now: number) => {
      const progress = Math.min((now - beganAt) / releaseDuration, 1);
      if (progress === 1) {
        frame.current = null;
        showPreview(null);
        return;
      }
      const remaining = (1 - progress) ** 2;
      showPreview({
        ...start,
        target: null,
        to: committed ? start.to : {
          x: start.from.x + (start.to.x - start.from.x) * remaining,
          y: start.from.y + (start.to.y - start.from.y) * remaining,
        },
        opacity: 1 - progress,
      });
      frame.current = requestAnimationFrame(draw);
    };
    draw(beganAt);
  };

  const finishDrag = (pointerId: number, pointer?: Point) => {
    const gesture = drag.current;
    if (!gesture || pointerId !== gesture.pointerId) return;
    drag.current = null;
    stopFrame();
    if (!gesture.active) return;

    const final = pointer ? measurePreview(gesture.source, pointer) : currentPreview.current;
    if (!final) {
      showPreview(null);
      return;
    }
    const committed = pointer !== undefined && final.target !== null;
    if (committed && final.target !== null) {
      const term = gesture.source.side === "term" ? gesture.source.index : final.target;
      const definition = gesture.source.side === "definition" ? gesture.source.index : final.target;
      if (matches[term] !== String(definition)) matchPair(term, definition);
    }
    animateRelease(final, committed);
  };

  const matchTone = (term: number) => {
    if (!checked) return "text-[#045E96]";
    return matches[term] === String(correctDefinitionIndices[term]) ? "text-[#15803D]" : "text-[#E45C44]";
  };

  const renderChoice = (side: Side, index: number, text: string) => {
    const term = side === "term" ? index : matches.indexOf(String(index));
    const match = side === "term"
      ? definitions[Number(matches[index] || -1)]
      : terms[term];
    const selected = pending?.side === side && pending.index === index;
    const source = dragSource?.side === side && dragSource.index === index;
    const target = preview?.source.side !== side && preview?.target === index;
    const description = match
      ? checked && matches[term] !== String(correctDefinitionIndices[term])
        ? t("lessonVocabularyIncorrectPair", { match })
        : t("lessonVocabularyPairedWith", { match })
      : null;

    return (
      <button
        type="button"
        aria-pressed={selected}
        onClick={(event) => {
          if (event.detail > 0 && suppressPointerClick.current) return;
          choose(side, index);
        }}
        className={`group relative z-10 grid min-w-0 items-center gap-1.5 rounded-2xl text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#045E96] sm:gap-3 ${side === "term" ? "grid-cols-[minmax(0,1fr)_auto]" : "grid-cols-[auto_minmax(0,1fr)]"} ${match ? matchTone(term) : "text-[#717182]"}`}
      >
        <span
          lang="en"
          className={`flex size-full min-h-[4.75rem] items-center rounded-2xl border-2 px-2 py-3 text-base leading-6 text-[#333] [overflow-wrap:anywhere] motion-safe:transition-colors sm:px-5 ${side === "term" ? "col-start-1" : "col-start-2"} row-start-1 ${selected || source || target ? "border-[#045E96] bg-[#DCEBFA]" : "border-[#BFD7EB] bg-[#EDF4FC] group-hover:border-[#045E96]"}`}
        >
          {text}
        </span>
        <span
          aria-hidden="true"
          ref={(handle) => { handles.current[side][index] = handle; }}
          onPointerDown={(event) => startDrag(event, { side, index })}
          className={`relative row-start-1 size-[var(--matching-handle-size)] touch-none select-none rounded-full border-[1.5px] [-webkit-user-select:none] after:absolute after:-inset-2 after:content-[''] ${source ? "cursor-grabbing" : "cursor-grab"} ${side === "term" ? "col-start-2" : "col-start-1"} ${selected || source || target ? "border-[#045E96] bg-[#045E96]" : match ? "border-current bg-current" : "border-current bg-white"} ${target ? "ring-4 ring-[#BFD7EB]" : ""}`}
        />
        {description ? <span className="sr-only">, {description}</span> : null}
      </button>
    );
  };

  const board = (
    <div
      ref={boardRef}
      onPointerDownCapture={(event) => {
        if (!event.isPrimary || event.button !== 0 || drag.current) return;
        suppressPointerClick.current = false;
        stopFrame();
        if (currentPreview.current) showPreview(null);
      }}
      onPointerMove={moveDrag}
      onPointerUp={(event) => finishDrag(event.pointerId, { x: event.clientX, y: event.clientY })}
      onPointerCancel={(event) => finishDrag(event.pointerId)}
      onLostPointerCapture={(event) => finishDrag(event.pointerId)}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        if (drag.current) finishDrag(drag.current.pointerId);
        setPending(null);
      }}
      className={`relative [--matching-handle-size:1.25rem] ${matchingColumns}`}
    >
      <svg aria-hidden="true" className="pointer-events-none absolute inset-y-0 left-1/2 h-full w-[calc(var(--matching-gap)_+_var(--matching-handle-size))] -translate-x-1/2">
        {matches.map((match, term) => match === "" ? null : (
          <line
            key={term}
            x1="0%"
            x2="100%"
            y1={rowCenters[term]}
            y2={rowCenters[Number(match)]}
            stroke="currentColor"
            strokeWidth={2}
            opacity={(dragSource?.side === "term" ? dragSource.index === term : dragSource?.index === Number(match)) ? 0.25 : undefined}
            className={matchTone(term)}
          />
        ))}
      </svg>
      {preview ? (
        <svg aria-hidden="true" className="pointer-events-none absolute inset-0 z-20 h-full w-full overflow-visible text-[#045E96]">
          <path
            d={connectionPath(preview.from, preview.to, preview.source.side)}
            fill="none"
            stroke="currentColor"
            strokeWidth={preview.target === null ? 2 : 3}
            strokeLinecap="round"
            opacity={preview.opacity}
          />
        </svg>
      ) : null}
      {Array.from({ length: rowCount }, (_, index) => (
        <Fragment key={index}>
          <div className="col-start-1 grid py-3">
            {terms[index] ? renderChoice("term", index, terms[index]) : null}
          </div>
          <div className="col-start-3 grid py-3">
            {definitions[index] ? renderChoice("definition", index, definitions[index]) : null}
          </div>
        </Fragment>
      ))}
      <span role="status" className="sr-only">{announcement}</span>
    </div>
  );

  return columnHeadings ? (
    <div>
      <div lang="en" className={`${matchingColumns} items-end text-sm font-medium leading-5 text-[#045E96] sm:text-base`}>
        <p className="col-start-1">{columnHeadings.terms}</p>
        <p className="col-start-3 pl-6 sm:pl-8">{columnHeadings.definitions}</p>
      </div>
      {board}
    </div>
  ) : board;
}
