"use client";

import Image from "next/image";
import { useState } from "react";
import { useGameLauncher } from "@/hooks/useGameLauncher";
import { useTranslations } from "next-intl";

export default function StudyTools() {
  const t = useTranslations("learning.home");
  const { launchTutor } = useGameLauncher();
  const [launching, setLaunching] = useState(false);

  async function openTutor() {
    setLaunching(true);
    try {
      await launchTutor();
    } finally {
      setLaunching(false);
    }
  }

  return (
    <section aria-labelledby="learning-studyTools-heading" className="grid grid-cols-1 gap-6 font-app-body md:grid-cols-2 2xl:grid-cols-3">
      <h2 id="learning-studyTools-heading" className="col-span-full text-3xl font-medium text-[#106FAA] lg:text-4xl">
        {t("studyToolsHeading")}
      </h2>

      <article className="relative isolate flex min-h-[18.5rem] flex-col items-start overflow-hidden rounded-2xl p-6 text-white shadow-[0_2px_6px_rgba(0,0,0,0.06)]" style={{ backgroundImage: "linear-gradient(117.11deg, #6618CC 5.8239%, #955CE0 97.731%)" }}>
        <div aria-hidden="true" className="pointer-events-none absolute -right-[171.087px] -top-[170px] -z-10 flex size-[388.754px] items-center justify-center">
          <Image src="/learning/study-tool-ring-outer.svg" alt="" width={388.754} height={388.754} className="absolute max-w-none opacity-30" />
          <Image src="/learning/study-tool-ring-middle.svg" alt="" width={282.474} height={282.474} className="absolute max-w-none opacity-30" />
          <Image src="/learning/study-tool-ring-inner.svg" alt="" width={176.609} height={176.609} className="absolute max-w-none opacity-30" />
        </div>
        <p className="text-base font-medium">{t("studyTools.ai.category")}</p>
        <h3 className="mt-5 break-words text-[2rem] font-medium leading-tight">{t("studyTools.ai.title")}</h3>
        <p className="mt-3 text-base leading-5">{t("studyTools.ai.description")}</p>
        <div className="mt-auto pt-6">
          <button type="button" onClick={openTutor} disabled={launching} className="flex min-h-9 items-center gap-2 rounded-xl bg-white px-[1.375rem] py-1.5 text-base font-semibold text-[#6F24D0] disabled:cursor-not-allowed">
            {t(launching ? "studyTools.ai.opening" : "studyTools.ai.open")}
            <Image src="/learning/study-tool-sparkles.svg" alt="" width={20} height={20} aria-hidden="true" />
          </button>
        </div>
      </article>
    </section>
  );
}
