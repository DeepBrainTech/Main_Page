import Image from "next/image";
import { useState } from "react";
import { useTranslations } from "next-intl";
import type { EnglishReadingVocabulary } from "@/types/englishReadingWriting";

const assets = "/learning/english-reading-writing";

export default function EnglishReadingPractice({ words }: { words: readonly EnglishReadingVocabulary[] }) {
  const t = useTranslations("learning.home");
  const [index, setIndex] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const word = words[index];

  function move(offset: number) {
    setIndex((index + offset + words.length) % words.length);
    setFlipped(false);
  }

  return (
    <section className="rounded-[2rem] bg-white p-6 shadow-sm 2xl:p-8">
      <h2 className="font-['Titan_One'] text-xl 2xl:text-2xl">{t("readingVocabulary")}</h2>
      {word ? (
        <>
          <div className="relative isolate mx-auto my-6 max-w-80 px-4 before:absolute before:inset-x-1 before:inset-y-3 before:-z-10 before:-rotate-3 before:rounded-3xl before:bg-[#F2F7FC] after:absolute after:inset-x-1 after:inset-y-3 after:-z-10 after:rotate-3 after:rounded-3xl after:bg-[#F2F7FC]">
            <button type="button" aria-pressed={flipped} onClick={() => setFlipped(!flipped)}
              className="flex min-h-64 w-full flex-col items-center rounded-3xl bg-[#EDF4FC] p-5 [overflow-wrap:anywhere] hover:bg-[#E4EFFC]">
              <span aria-live="polite" className="my-auto w-full py-4">
                {flipped ? (
                  <>
                    <span lang="en" className="block text-base text-[#333]">{word.meaning}</span>
                    <span lang="zh-CN" className="mt-3 block">{word.chinese}</span>
                  </>
                ) : <span lang="en" className="font-['Titan_One'] text-3xl">{word.displayTerm ?? word.term}</span>}
              </span>
              <span className="flex items-center gap-2 text-sm font-medium">
                <Image src={`${assets}/flip.svg`} width={18} height={18} alt="" />{t("readingFlip")}
              </span>
            </button>
          </div>
          <div className="flex items-center justify-center gap-5">
            <button type="button" aria-label={t("readingPrevious")} disabled={words.length < 2} onClick={() => move(-1)} className="grid size-11 place-items-center rounded-full border border-[#D2DFE8] hover:bg-sky-50">
              <Image src={`${assets}/previous.svg`} width={20} height={20} alt="" />
            </button>
            <span className="min-w-14 text-center text-slate-600">{index + 1} / {words.length}</span>
            <button type="button" aria-label={t("readingNext")} disabled={words.length < 2} onClick={() => move(1)} className="grid size-11 place-items-center rounded-full border border-[#D2DFE8] hover:bg-sky-50">
              <Image src={`${assets}/next.svg`} width={20} height={20} alt="" />
            </button>
          </div>
        </>
      ) : <p>{t("readingEmpty")}</p>}
    </section>
  );
}
