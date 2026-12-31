import { useId, type Ref } from "react";
import { readingSentenceInstruction } from "@/lib/readingSentenceInstruction";
import { useTranslations } from "next-intl";
import type { EnglishReadingLesson } from "@/types/englishReadingWriting";
import { EnglishReadingWritingInput, EnglishReadingWritingTip } from "./EnglishReadingWritingControls";

type Props = {
  activity: NonNullable<EnglishReadingLesson["reflectionActivity"]>;
  headingRef: Ref<HTMLHeadingElement>;
  original: string;
  value: string;
  onChange: (value: string) => void;
};

export default function EnglishReadingReflection({
  activity, headingRef, original, value, onChange,
}: Props) {
  const t = useTranslations("learning.home");
  const id = useId();
  const direction = readingSentenceInstruction("reflection");
  const helpId = `${id}-length`;
  const starterId = `${id}-starter`;

  return (
    <section className="mx-auto w-full max-w-[55rem] space-y-6 text-base leading-6 text-[#333] sm:text-lg">
      <h2 ref={headingRef} tabIndex={-1} className="text-xl font-bold text-[#045E96] outline-offset-4 sm:text-2xl">
        {t("lessonActivityTitle", { number: "8.1", title: t("lessonActivities.firstIdea") })}
      </h2>
      <div className="space-y-2">
        <h3 className="font-medium">{t("lessonReflectionActivity.recall")}</h3>
        <p>{t("lessonReflectionActivity.intro")}</p>
        <blockquote lang="en">“{activity.originalQuestion}”</blockquote>
      </div>
      <div className="space-y-2">
        <h3 className="text-base font-semibold">{t("lessonReflectionActivity.original")}</h3>
        <p className="whitespace-pre-wrap break-words rounded-3xl border-2 border-[#BFD7EB] bg-[#EDF4FC]/50 p-5">
          {original.trim() ? original : t("lessonReflectionActivity.emptyOriginal")}
        </p>
      </div>
      <div className="space-y-2">
        <div className="space-y-2">
          <label htmlFor={id}>{t(direction?.inline ? "lessonReflectionActivity.shortQuestion" : "lessonReflectionActivity.question")}</label>{" "}
          {direction && (
            <span id={helpId} className={direction.inline ? undefined : "block"}>
              {t(`lessonWritingResponseLength.${direction.key}`, { range: direction.range })}
            </span>
          )}
        </div>
        <p id={`${id}-keep`}>{t("lessonReflectionActivity.keepGuidance")}</p>
      </div>
      <EnglishReadingWritingTip tip={activity.tip} />
      <p id={starterId}>
        <strong>{t("lessonOptionalSentenceStarter")}</strong>{" "}
        <span lang="en">“{activity.sentenceStarter}”</span>
      </p>
      <EnglishReadingWritingInput
        reflection
        id={id}
        name="reflection"
        rows={3}
        lang="en"
        value={value}
        aria-describedby={`${helpId} ${id}-keep ${starterId}`}
        onChange={(event) => onChange(event.target.value)}
      />
    </section>
  );
}
