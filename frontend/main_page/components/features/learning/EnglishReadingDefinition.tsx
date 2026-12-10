"use client";

import { useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";
import type { EnglishReadingVocabulary } from "@/types/englishReadingWriting";

type Props = {
  id: string;
  anchor: HTMLElement;
  entry: EnglishReadingVocabulary;
  onClose: () => void;
};

export default function EnglishReadingDefinition({ id, anchor, entry, onClose }: Props) {
  const popupRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const popup = popupRef.current;
    if (!popup) return;

    const word = anchor.getBoundingClientRect();
    const { width, height } = popup.getBoundingClientRect();
    const center = word.left + word.width / 2;
    const margin = 12;
    const gap = 10;
    const left = Math.max(margin, Math.min(center - width / 2, document.documentElement.clientWidth - width - margin));
    const above = word.bottom + gap + height > window.innerHeight - margin && word.top - gap >= height + margin;
    const top = above ? word.top - height - gap : Math.min(word.bottom + gap, window.innerHeight - height - margin);
    popup.style.left = `${left}px`;
    popup.style.top = `${Math.max(margin, top)}px`;
    popup.style.setProperty("--definition-arrow", `${Math.max(14, Math.min(center - left, width - 14))}px`);
    popup.dataset.above = String(above);

    const dismissOutside = (event: Event) => {
      if (event.target instanceof Node && !anchor.contains(event.target) && !popup.contains(event.target)) onClose();
    };
    const dismissOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("focusin", dismissOutside);
    document.addEventListener("keydown", dismissOnEscape);
    window.addEventListener("resize", onClose);
    window.addEventListener("scroll", onClose, true);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("focusin", dismissOutside);
      document.removeEventListener("keydown", dismissOnEscape);
      window.removeEventListener("resize", onClose);
      window.removeEventListener("scroll", onClose, true);
    };
  }, [anchor, onClose]);

  return createPortal(
    <div ref={popupRef} id={id} role="tooltip" className="group fixed z-50 w-max max-w-[min(22rem,calc(100vw_-_1.5rem))] rounded-[0.6rem] border border-[#BFD7EB] bg-[#EDF4FC] px-5 py-3 font-app-body text-base leading-6 text-[#045E96] shadow-lg">
      <span aria-hidden="true" className="absolute -top-1.5 left-[var(--definition-arrow)] size-3 -translate-x-1/2 rotate-45 border-t border-l border-[#BFD7EB] bg-[#EDF4FC] group-data-[above=true]:top-auto group-data-[above=true]:-bottom-1.5 group-data-[above=true]:rotate-[225deg]" />
      <p lang="en">{entry.meaning}</p>
      <p lang="zh-CN" className="mt-1 text-sm">{entry.chinese}</p>
    </div>,
    document.body,
  );
}
