"use client";

import { useTranslations } from "next-intl";

type Props = {
  marked: boolean;
  onToggle: () => void;
  tone?: "correct" | "incorrect";
};

const flagMask = "url('/learning/english-reading-writing/feedback-flag-correct.svg') center / contain no-repeat";
const filledFlagMask = "url('/learning/english-reading-writing/review-flag-filled.svg') center / contain no-repeat";
const focusClass = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#045E96]";
const reviewColor = "text-[#FFB423] hover:bg-[#FFF5DB]";

export default function EnglishReadingReviewFlag({ marked, onToggle, tone }: Props) {
  const t = useTranslations("learning.home");
  const label = t("lessonMarkForReview");
  const icon = <span aria-hidden="true" className="size-6 bg-current forced-color-adjust-none" style={{ mask: marked ? filledFlagMask : flagMask }} />;
  if (!tone) {
    return (
      <div className="inline-flex min-w-0 items-center text-base">
        <span className="text-[#333]/60 @max-sm:sr-only">{label}</span>
        <button
          type="button"
          aria-label={label}
          aria-pressed={marked}
          onClick={onToggle}
          className={`grid h-11 w-8 shrink-0 cursor-pointer place-items-center rounded-lg ${reviewColor} ${focusClass}`}
        >
          {icon}
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      aria-label={label}
      aria-pressed={marked}
      onClick={onToggle}
      className={`grid size-11 shrink-0 place-items-center rounded-lg ${focusClass} ${marked ? reviewColor : `hover:bg-[#EDF4FC]/70 ${tone === "correct" ? "text-[#15803D]" : "text-[#E45C44]"}`}`}
    >
      {icon}
    </button>
  );
}
