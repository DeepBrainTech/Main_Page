"use client";

import Image from "next/image";
import { useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useTranslations } from "next-intl";

const minWidth = 30;
const maxWidth = 70;
const dividerIcon = "/learning/english-reading-writing/passage-divider-grip.svg";

type Props = {
  passage: ReactNode;
  children: ReactNode;
  passageWidth: number;
  onResize: (percentage: number) => void;
  dividerLabel?: string;
};

export default function EnglishReadingSplitPane({ passage, children, passageWidth, onResize, dividerLabel }: Props) {
  const t = useTranslations("learning.home");
  const passageId = useId();
  const layoutRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<{ pointerId: number; offset: number } | null>(null);
  const [dragging, setDragging] = useState(false);

  const resize = (value: number) => onResize(Math.max(minWidth, Math.min(maxWidth, Math.round(value))));

  return (
    <div
      ref={layoutRef}
      style={{ "--passage-width": `${passageWidth}%` } as CSSProperties}
      className={`relative grid min-h-0 min-w-0 flex-1 lg:grid-cols-[minmax(0,var(--passage-width))_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] ${dragging ? "cursor-col-resize select-none [&_*]:cursor-col-resize" : ""}`}
    >
      <div id={passageId} className="min-h-0 min-w-0 lg:relative lg:flex lg:flex-col lg:border-r lg:border-[#D7E4EE]">{passage}</div>
      {children}
      <div
        role="separator"
        aria-label={dividerLabel ?? t("passageResizeDivider")}
        aria-controls={passageId}
        aria-orientation="vertical"
        aria-valuemin={minWidth}
        aria-valuemax={maxWidth}
        aria-valuenow={passageWidth}
        tabIndex={0}
        className="absolute top-1/2 left-[var(--passage-width)] z-10 hidden h-12 w-9 -translate-x-1/2 -translate-y-1/2 touch-none cursor-col-resize place-items-center rounded-md focus-visible:outline-2 focus-visible:outline-[#045E96] lg:grid"
        onPointerDown={(event) => {
          if (event.button !== 0 || dragRef.current) return;
          const layout = layoutRef.current?.getBoundingClientRect();
          if (!layout?.width) return;
          event.preventDefault();
          event.currentTarget.focus({ preventScroll: true });
          event.currentTarget.setPointerCapture(event.pointerId);
          dragRef.current = {
            pointerId: event.pointerId,
            offset: event.clientX - layout.left - layout.width * passageWidth / 100,
          };
          setDragging(true);
        }}
        onPointerMove={(event) => {
          const drag = dragRef.current;
          if (!drag || drag.pointerId !== event.pointerId) return;
          const layout = layoutRef.current?.getBoundingClientRect();
          if (layout?.width) resize((event.clientX - layout.left - drag.offset) / layout.width * 100);
        }}
        onLostPointerCapture={(event) => {
          if (dragRef.current?.pointerId !== event.pointerId) return;
          dragRef.current = null;
          setDragging(false);
        }}
        onKeyDown={(event) => {
          switch (event.key) {
            case "ArrowLeft": resize(passageWidth - 5); break;
            case "ArrowRight": resize(passageWidth + 5); break;
            case "Home": resize(minWidth); break;
            case "End": resize(maxWidth); break;
            default: return;
          }
          event.preventDefault();
        }}
      >
        <span aria-hidden="true" className={`grid h-10 w-[23.75px] content-center justify-items-center gap-[3.75px] rounded-[5px] ${dragging ? "bg-[#D9E9F8]" : "bg-[#E9F1F7]"}`}>
          {[0, 1, 2].map((row) => <Image key={row} src={dividerIcon} alt="" width={13.75} height={5} className="h-[5px] w-[13.75px]" />)}
        </span>
      </div>
    </div>
  );
}
