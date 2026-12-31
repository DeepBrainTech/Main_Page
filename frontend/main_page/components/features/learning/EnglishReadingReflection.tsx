import { activityHeadingClass } from "./englishReadingTypography";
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
    <section className="mx-auto w-full max-w-[55rem] space-y-6 text-lg leading-6 text-[#333]">
      <h2 ref={headingRef} tabIndex={-1} className={activityHeadingClass}>
        {t("lessonActivityTitle", { number: "8.1", title: t("lessonActivities.firstIdea") })}
      </h2>
      <div className="space-y-2">
        <h3 className="font-medium">{t("lessonReflectionActivity.recall")}</h3>
        <p>{t("lessonReflectionActivity.intro")}</p>
        <blockquote lang="en">“{activity.originalQuestion}”</blockquote>
      </div>
      <div className="space-y-2">
        <h3 className="text-base font-semibold">{t("lessonReflectionActivity.original")}</h3>
        <p className="min-h-[8.5rem] whitespace-pre-wrap break-words rounded-3xl border-2 border-[#BFD7EB] bg-[#EDF4FC]/50 p-5">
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
      </div>
      <EnglishReadingWritingTip label={t("lessonWritingTip")}>
        <p lang="en">{activity.tip}</p>
        <p id={starterId} className="mt-3">
          <strong>{t("lessonOptionalSentenceStarter")}</strong>{" "}
          <span lang="en">“{activity.sentenceStarter}”</span>
        </p>
      </EnglishReadingWritingTip>
      <EnglishReadingWritingInput
        reflection
        id={id}
        name="reflection"
        placeholder={activity.sentenceStarter}
        rows={3}
        lang="en"
        value={value}
        aria-describedby={`${helpId} ${id}-keep ${starterId}`}
        onChange={(event) => onChange(event.target.value)}
      />
      <details className="text-base">
        <summary className="mx-auto w-fit cursor-pointer list-none rounded-full border-2 border-[#E0ECF8] bg-[#EDF4FC] px-6 py-3 text-center font-medium text-[#045E96] focus-visible:outline-2 focus-visible:outline-offset-2 [&::-webkit-details-marker]:hidden">
          {t("lessonReflectionActivity.keepAnswer")}
        </summary>
        <p id={`${id}-keep`} className="mt-3 text-center">{t("lessonReflectionActivity.keepGuidance")}</p>
      </details>
    </section>
  );
}
