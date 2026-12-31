import { useEffect, useRef } from "react";
import { useTranslations } from "next-intl";
import type { EnglishReadingPath } from "@/types/englishReadingWriting";

const minutes = {
  A: ["2", "3", "8-10", "12", "5", "12", "6", "8-10", "12"],
  B: ["2", "25-35", "8-10", "8", "5", "12", "6", "15-20", "12"],
};

type Props = {
  step: number;
  path: EnglishReadingPath;
  title: string;
  onStart: () => void;
};

export default function EnglishReadingStepCover({ step, path, title, onStart }: Props) {
  const t = useTranslations("learning.home");
  const start = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    start.current?.focus({ preventScroll: true });
  }, []);

  return (
    <section className="grid flex-1 grid-rows-[1fr_auto] justify-items-center gap-10 rounded-2xl bg-white px-5 pb-[clamp(2rem,8.6dvh,6.25rem)] pt-[clamp(2.5rem,6.75dvh,4.875rem)] text-center">
      <div className="flex flex-col items-center justify-center gap-[clamp(2rem,5.5dvh,4rem)]">
        <span className="grid size-[clamp(6rem,14dvh,10rem)] place-items-center rounded-full bg-[#045E96] text-[clamp(3rem,7dvh,5rem)] font-semibold leading-none text-white shadow-[0_0_0_15px_#E9F1F7]">
          {step}
        </span>
        <div className="space-y-6">
          <h2 className="text-[clamp(1.75rem,3.5vw,3rem)] font-semibold capitalize leading-tight text-[#045E96]">{title}</h2>
          <p className="text-lg leading-tight text-[#333]">{t("lessonCoverMinutes", { minutes: minutes[path][step] })}</p>
        </div>
      </div>
      <button ref={start} type="button" onClick={onStart}
        className="cursor-pointer text-base leading-5 text-[#717182] outline-offset-4 after:absolute after:inset-0 after:z-10">
        {t("lessonCoverStart")}
      </button>
    </section>
  );
}
