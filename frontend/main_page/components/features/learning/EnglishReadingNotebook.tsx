"use client";

import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { useTranslations } from "next-intl";

type Props = {
  readOnly?: boolean;
  notes: { index: number; text: string }[];
  canUndo: boolean;
  onUndo: () => void;
  onRemove: (index: number) => void;
};

export default function EnglishReadingNotebook({ readOnly = false, notes, canUndo, onUndo, onRemove }: Props) {
  const t = useTranslations("learning.home");
  const panelId = useId();
  const titleId = useId();
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLElement>(null);
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const dismissOutside = (event: PointerEvent) => {
      if (event.target instanceof Node && !rootRef.current?.contains(event.target)) setOpen(false);
    };
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      if (rootRef.current?.contains(document.activeElement)) buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, [open]);

  return (
    <div ref={rootRef}>
      <button ref={buttonRef} type="button" aria-label={t("passageNotebookCount", { count: notes.length })} aria-expanded={open} aria-controls={panelId} onClick={() => setOpen((current) => !current)} className="relative grid size-11 place-items-center rounded-full bg-[#EDF4FC] hover:bg-[#D9E9F8] focus-visible:outline-2 focus-visible:outline-[#045E96]">
        <Image src="/learning/english-reading-writing/passage-notebook.svg" alt="" width={20} height={20} />
        {notes.length > 0 ? (
          <span aria-hidden="true" className="absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-[#045E96] px-1 text-xs leading-none font-medium text-white tabular-nums ring-2 ring-white">
            {notes.length}
          </span>
        ) : null}
      </button>
      <section
        ref={panelRef}
        id={panelId}
        aria-labelledby={titleId}
        tabIndex={-1}
        hidden={!open}
        className="absolute top-full right-5 z-30 w-[calc(100%_-_2.5rem)] max-w-sm rounded-xl border border-[#BFD7EB] bg-white p-4 text-sm text-[#333] shadow-lg outline-offset-4 sm:right-7 sm:w-[calc(100%_-_3.5rem)]"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id={titleId} className="font-semibold text-[#045E96]">{t("passageNotes")}</h3>
          {!readOnly && canUndo ? <button type="button" className="rounded-lg px-2 py-1 text-[#045E96] hover:bg-[#EDF4FC]" onClick={() => {
            onUndo();
            panelRef.current?.focus();
          }}>{t("passageUndoAnnotation")}</button> : null}
        </div>
        {notes.length === 0 ? <p className="mt-2 text-[#555]">{t("passageNoNotes")}</p> : (
          <ul className="mt-3 max-h-[min(42dvh,20rem)] space-y-3 overflow-auto">
            {notes.map(({ index, text }) => (
              <li key={index} className="rounded-lg bg-[#F2F7FC] p-3">
                <blockquote lang="en" className="whitespace-pre-wrap break-words leading-6">{text}</blockquote>
                {!readOnly ? <button type="button" className="mt-2 text-[#045E96] underline" onClick={() => {
                  onRemove(index);
                  panelRef.current?.focus();
                }}>{t("passageRemoveNote")}</button> : null}
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
