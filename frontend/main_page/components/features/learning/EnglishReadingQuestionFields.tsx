import type { ReactNode } from "react";
import { useTranslations } from "next-intl";
import { countEnglishReadingWords as countWords, formatEnglishReadingSelections } from "@/lib/englishReadingQuestions";
import EnglishReadingAnswerFeedback, { type ReviewControls } from "./EnglishReadingAnswerFeedback";
import { readingSentenceInstruction } from "@/lib/readingSentenceInstruction";


export function EnglishReadingCheckButton({ ready, onCheck, feedback, label }: {
  label?: string;
  ready: boolean;
  onCheck: () => void;
  feedback?: { id: string; expanded?: boolean };
}) {
  const t = useTranslations("learning.home");
  return (
    <div className="mt-10 flex justify-center [@media(max-height:900px)]:mt-5">
      <button type="button" disabled={!ready} onClick={onCheck} aria-controls={feedback?.id} aria-expanded={feedback?.expanded} className="min-h-11 w-full max-w-[12.8125rem] rounded-full bg-[#15803D] px-4 py-2 text-base font-medium text-white shadow-[0_4px_0_rgba(0,0,0,0.2)] hover:bg-[#166534] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#15803D] disabled:cursor-not-allowed disabled:opacity-50">
        {label ?? t("lessonCheckMyAnswer")}
      </button>
    </div>
  );
}

export function EnglishReadingAnswerCheck({ checked, ready, correct, message, messageLanguage, onCheck, review }: {
  checked: boolean;
  ready: boolean;
  correct: boolean;
  message: ReactNode;
  messageLanguage?: string;
  onCheck: () => void;
} & { review: ReviewControls }) {
  return (
    <>
      {!checked ? <EnglishReadingCheckButton ready={ready} onCheck={onCheck} /> : null}
      <div role="status" className={checked ? "mt-12 [@media(max-height:900px)]:mt-4" : undefined}>
        {checked ? (
          <EnglishReadingAnswerFeedback
            correct={correct}
            message={message}
            messageLanguage={messageLanguage}
            review={review}
          />
        ) : null}
      </div>
    </>
  );
}

export function EnglishReadingResponseField({ id, name, label, rows = 4, placeholder, check, sentenceRange, value, onChange, review }: {
  id: string;
  name: string;
  label: string;
  rows?: number;
  placeholder?: string;
  check?: { expectedAnswer: string; feedback: string };
  sentenceRange?: string;
  value: string;
  onChange: (value: string) => void;
  review: ReviewControls;
}) {
  const t = useTranslations("learning.home");
  const direction = sentenceRange ? readingSentenceInstruction(name, sentenceRange) : undefined;
  const lengthText = direction && t(`lessonWritingResponseLength.${direction.key}`, { range: direction.range });
  const checked = Boolean(check && value.trim());
  const correct = value.trim() === check?.expectedAnswer;
  return (
    <div className="space-y-2 text-lg leading-6 text-[#333]">
      <label htmlFor={id} className="block font-medium">
        {label}{direction?.inline ? <>{" "}{lengthText}</> : null}
        {check ? <>{" "}<span className="text-sm font-normal text-[#333]/60">{t("lessonPastePassageExactly")}</span></> : null}
      </label>
      {direction && !direction.inline ? <p id={`${id}-length`}>{lengthText}</p> : null}
      <textarea
        id={id}
        aria-describedby={checked ? `${id}-feedback` : direction && !direction.inline ? `${id}-length` : undefined}
        aria-invalid={check ? checked && !correct : undefined}
        name={name}
        rows={rows}
        placeholder={placeholder ?? (check ? t("lessonEssayExcerpt.placeholder") : undefined)}
        value={value}
        onPaste={check ? (event) => {
          const text = event.clipboardData.getData("text/plain").trim();
          if (!text) return;
          // A new paste replaces the previous evidence attempt.
          event.preventDefault();
          onChange(text);
        } : undefined}
        onChange={(event) => onChange(event.target.value)}
        className={`mt-6 block w-full resize-y overscroll-y-contain rounded-3xl border-2 border-[#BFD7EB] bg-white p-5 text-lg leading-6 outline-none placeholder:text-[#333]/60 focus-visible:ring-2 focus-visible:ring-[#045E96] sm:mt-10 ${check ? "min-h-[9.375rem]" : name === "firstIdea" ? "min-h-[10.5625rem]" : "min-h-60"}`}
      />
      <p className="text-end text-base text-[#333]/60">
        {t("lessonWordCount", { count: countWords(value) })}
      </p>
      {check ? (
        <div id={`${id}-feedback`} role="status">
          {checked && (
            <EnglishReadingAnswerFeedback
              correct={correct}
              title={correct ? undefined : t("lessonEvidenceTryAgain")}
              message={correct ? check.feedback : null}
              messageLanguage="en"
              review={review}
            />
          )}
        </div>
      ) : null}
    </div>
  );
}

type ChoiceProps = {
  name: string;
  prompt: ReactNode;
  options: readonly string[];
  optionLanguage?: string;
  selected: string;
  onSelect: (index: number, checked: boolean) => void;
} & (
  | { correctAnswer?: undefined }
  | {
      correctAnswer: number | readonly number[];
      correctFeedback?: string;
      incorrectFeedback?: ReactNode;
      requireCheck?: boolean;
      checkedValue: string;
      onCheck: () => void;
      review: ReviewControls;
    }
);

export function EnglishReadingChoice(props: ChoiceProps) {
  const t = useTranslations("learning.home");
  const { name, prompt, options, optionLanguage = "en", selected, onSelect } = props;
  const grading = props.correctAnswer === undefined ? null : props;
  const requireCheck = grading?.requireCheck;
  const selectedIndices = selected.split(",");
  const allowMultiple = Array.isArray(props.correctAnswer);
  const correct = grading !== null && selected === formatEnglishReadingSelections(grading.correctAnswer);
  const checked = selected !== "" && grading?.checkedValue === selected;
  const feedback = correct ? grading?.correctFeedback : grading?.incorrectFeedback;
  const message = feedback ?? t(correct ? "lessonCorrectAnswer" : "lessonTryAgain");
  const optionSizeClass = "min-h-[3.75rem] rounded-2xl border-2 px-5 py-4 text-base leading-6 [overflow-wrap:anywhere]";
  const optionStyle = (isSelected: boolean) => {
    if (requireCheck && checked && isSelected) {
      return correct ? "border-[#15803D]/50 bg-[#D7FCE3] text-[#15803D]" : "border-[#E45C44] bg-[#FF8E7D]/10 text-[#E45C44]";
    }
    return !requireCheck && isSelected ? "border-[#045E96] bg-[#DCEBFA] text-[#333]" : "border-[#BFD7EB] bg-[#EDF4FC] text-[#333]";
  };
  return (
    <fieldset className="min-w-0">
      <legend className="mb-10 max-w-full text-lg font-medium leading-6 text-[#333] [@media(max-height:900px)]:mb-5">
        {typeof prompt === "string" ? <span lang="en">{prompt}</span> : prompt}
      </legend>
      <div className="grid gap-5 [@media(max-height:900px)]:gap-3">
      {options.map((option, index) => (
        <label key={option} className="flex min-w-0 cursor-pointer items-center gap-3 sm:gap-6">
          <input
            type={allowMultiple ? "checkbox" : "radio"}
            name={name}
            checked={selectedIndices.includes(String(index))}
            onChange={(event) => onSelect(index, event.target.checked)}
            className={`size-5 shrink-0 cursor-pointer accent-[#045E96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#045E96] ${allowMultiple ? "" : "appearance-none rounded-full border-[1.5px] border-[#717182] bg-white checked:border-[5px] checked:border-[#045E96] hover:border-[#045E96] forced-colors:appearance-auto"}`}
          />
          <span lang={optionLanguage} className={`flex min-w-0 flex-1 items-center ${optionSizeClass} ${optionStyle(selectedIndices.includes(String(index)))}`}>
            {requireCheck || !grading ? `${String.fromCharCode(65 + index)}. ` : ""}{option}
          </span>
        </label>
      ))}
      </div>
      {grading && (requireCheck ? (
        <EnglishReadingAnswerCheck
          checked={checked}
          ready={selected !== ""}
          correct={correct}
          message={message}
          messageLanguage={feedback ? "en" : undefined}
          onCheck={grading.onCheck}
          review={grading.review}
        />
      ) : (
        <div role="status" className={selected !== "" ? "mt-4" : undefined}>
          {selected !== "" ? (
            <EnglishReadingAnswerFeedback
              correct={correct}
              message={message}
              messageLanguage={feedback ? "en" : undefined}
              review={grading.review}
            />
          ) : null}
        </div>
      ))}
    </fieldset>
  );
}

