"use client";

import Image from "next/image";
import { useTranslations } from "next-intl";
import type { ReactNode } from "react";
import EnglishReadingReviewFlag from "./EnglishReadingReviewFlag";

export type ReviewControls = { markedForReview: boolean; onToggleReview: () => void } | null;

type Props = {
  title?: string;
  correct: boolean;
  message: ReactNode;
  messageLanguage?: string;
  review: ReviewControls;
};

const assets = "/learning/english-reading-writing";

export default function EnglishReadingAnswerFeedback({ correct, title, message, messageLanguage, review }: Props) {
  const t = useTranslations("learning.home");
  const variant = correct ? "correct" : "incorrect";
  const colors = correct ? "bg-[#D7FCE3] text-[#15803D]" : "bg-[#FF8E7D]/10 text-[#E45C44]";

  return (
    <div className={`grid min-h-[6.25rem] grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-x-3 rounded-2xl px-4 py-4 sm:gap-x-5 sm:px-10 sm:py-2 [@media(max-height:900px)]:min-h-[5.25rem] [@media(max-height:900px)]:py-3 ${colors}`}>
      <div className="relative grid size-[60px] place-items-center">
        <Image src={`${assets}/feedback-icon-background.svg`} alt="" width={60} height={60} className="absolute inset-0" />
        <Image src={`${assets}/feedback-${variant}.svg`} alt="" width={24} height={24} className="relative" />
      </div>
      <div className="min-w-0 space-y-2">
        <p className="text-lg font-medium">{title ?? t(correct ? "lessonAnswerFeedbackCorrect" : "lessonAnswerFeedbackIncorrect")}</p>
        {message != null && <div lang={messageLanguage} className="text-base leading-snug">
          {typeof message === "string" ? <p>{message}</p> : message}
        </div>}
      </div>
      {review && (
        <div className="-m-2 self-start">
          <EnglishReadingReviewFlag marked={review.markedForReview} onToggle={review.onToggleReview} tone={variant} />
        </div>
      )}
    </div>
  );
}
