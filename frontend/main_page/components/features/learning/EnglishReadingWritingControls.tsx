import Image from "next/image";
import { useTranslations } from "next-intl";
import type { ComponentPropsWithRef, ReactNode } from "react";

type WritingTipProps = { tip: string } | { label: string; children: ReactNode };

export function EnglishReadingWritingTip(props: WritingTipProps) {
  const t = useTranslations("learning.home");
  const label = "tip" in props ? t("lessonWritingTip") : props.label;

  return (
    <details>
      <summary className="grid size-10 cursor-pointer list-none place-items-center rounded-full bg-[#FFF5DB] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#045E96] [&::-webkit-details-marker]:hidden">
        <span className="sr-only">{label}</span>
        <Image src="/learning/english-reading-writing/writing-tip.svg" alt="" width={24} height={24} />
      </summary>
      <div className="mt-3 rounded-xl bg-[#FFF5DB] p-4 text-base">
        {"tip" in props ? <p lang="en">{props.tip}</p> : props.children}
      </div>
    </details>
  );
}

export function EnglishReadingSentenceFrames({ frames, label }: { frames: readonly string[]; label?: string }) {
  const t = useTranslations("learning.home");

  return (
    <div className="space-y-2">
      <p className="font-semibold">{label ?? t("lessonSentenceFrames")}</p>
      <ul className="list-disc space-y-1 ps-6">
        {frames.map((frame) => <li key={frame}>{frame}</li>)}
      </ul>
    </div>
  );
}

type WritingInputProps = Omit<ComponentPropsWithRef<"textarea">, "className"> & {
  reflection?: boolean;
  tableCell?: boolean;
  shortResponse?: boolean;
};

export function EnglishReadingWritingInput({ reflection, tableCell, shortResponse, ...props }: WritingInputProps) {
  const sizeClass = tableCell ? "min-h-[6.875rem] rounded-xl p-3 text-lg"
    : `rounded-3xl p-5 text-lg ${reflection ? "min-h-[8.5rem]" : shortResponse ? "min-h-60" : "min-h-[9.375rem]"}`;

  return (
    <textarea
      rows={4}
      {...props}
      className={`block w-full resize-y overscroll-y-contain border-2 border-[#BFD7EB] bg-white leading-6 outline-none placeholder:text-[#333]/60 focus-visible:ring-2 focus-visible:ring-[#045E96] ${sizeClass}`}
    />
  );
}
