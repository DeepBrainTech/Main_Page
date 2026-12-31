"use client";

import { activityHeadingClass } from "./englishReadingTypography";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import { useReadingAutosave } from "@/hooks/useReadingAutosave";
import { restoreDraft, serializeDraft } from "@/lib/readingDraft";
import type { ReadingRecord, ReadingSummary, ReadingSnapshot } from "@/services/readingProgress";
import { COMPARE_CLAIMS_OPTIONS, EXAMINE_OWN_REASONING_OPTIONS, ORIGINAL_POSITION_OPTIONS, countEnglishReadingWords as countWords, formatEnglishReadingSelections, getEnglishReadingActivities, getReadingQuestionNumbers, isEnglishReadingActivityComplete, type EnglishReadingActivity } from "@/lib/englishReadingQuestions";
import type { EnglishReadingLesson, EnglishReadingLessonText, EnglishReadingPath, EnglishReadingStepIntro, EnglishReadingWritingResponse } from "@/types/englishReadingWriting";
import EnglishReadingPassage from "./EnglishReadingPassage";
import EnglishShortAnswerCheck from "./EnglishShortAnswerCheck";
import type { ShortAnswerResult } from "@/services/englishReadingWritingApi";
import { applyPassageAnnotation, hasHighlightedSentence, type PassageAnnotation } from "@/lib/englishReadingAnnotations";
import { EnglishReadingAnswerCheck, EnglishReadingCheckButton, EnglishReadingChoice, EnglishReadingResponseField } from "./EnglishReadingQuestionFields";
import EnglishReadingAnnotationDialog from "./EnglishReadingAnnotationDialog";
import EnglishReadingEvidenceComparison from "./EnglishReadingEvidenceComparison";
import EnglishReadingInitialEssay, { EssayEditor, type InitialEssayDraft } from "./EnglishReadingInitialEssay";
import EnglishReadingPlainEssay from "./EnglishReadingPlainEssay";
import EnglishReadingEssayRevisit from "./EnglishReadingEssayRevisit";
import EnglishReadingInitialEssayChecklist from "./EnglishReadingInitialEssayChecklist";
import EnglishReadingLessonCompletion from "./EnglishReadingLessonCompletion";
import EnglishReadingReflection from "./EnglishReadingReflection";
import EnglishReadingSelfAssessment from "./EnglishReadingSelfAssessment";
import EnglishReadingStepCover from "./EnglishReadingStepCover";
import EnglishReadingQuestionPicker from "./EnglishReadingQuestionPicker";
import EnglishReadingReviewFlag from "./EnglishReadingReviewFlag";
import EnglishReadingSplitPane from "./EnglishReadingSplitPane";
import EnglishReadingVocabularyMatching from "./EnglishReadingVocabularyMatching";
import EnglishReadingWordBank from "./EnglishReadingWordBank";
import { splitVocabularySentence } from "@/lib/readingVocabulary";
import { readingSentenceInstruction } from "@/lib/readingSentenceInstruction";
import { EnglishReadingSentenceFrames, EnglishReadingWritingInput, EnglishReadingWritingTip } from "./EnglishReadingWritingControls";
import EnglishReadingWritingFeedback from "./EnglishReadingWritingFeedback";
import { useEnglishReadingWritingFeedback } from "@/hooks/useEnglishReadingWritingFeedback";
import styles from "./EnglishReadingWritingCourse.module.css";

const READING_SCREENS = ["wordBank", "first", "second", "third"] as const;
type ReadingScreen = (typeof READING_SCREENS)[number];
const STEP_INTRO_INDEX = -1;
const ESSAY_REVISIT_INDEX = -2;

const READING_STEPS = [
  "beforeYouRead",
  "readThePassage",
  "newVocabAndPhrases",
  "discoverTheCentralIdea",
  "findTheEvidence",
  "connectTheIdeas",
  "buildYourInterpretation",
  "reflectOnYourLearning",
] as const;
type Props = {
  lesson: EnglishReadingLesson;
  pathOverviewKey?: string;
  record: ReadingRecord;
  review?: EnglishReadingPath;
  onSaved: (row: ReadingSummary) => void;
  onStarted: (row: ReadingSummary) => void;
  onClose: () => void;
};

function EvidenceTip({ highlight = false }: { highlight?: boolean }) {
  const t = useTranslations("learning.home");
  return (
    <EnglishReadingWritingTip label={t("lessonWritingTip")}>
      <div className="space-y-3">
        <p>{t(highlight ? "lessonEssayExcerpt.evidence.highlightTip" : "lessonEssayExcerpt.evidence.tip")}</p>
        <p>{t(highlight ? "lessonEssayExcerpt.evidence.highlightFallback" : "lessonEssayExcerpt.evidence.fallback")}</p>
      </div>
    </EnglishReadingWritingTip>
  );
}

export default function EnglishReadingLesson({ lesson, pathOverviewKey, record, review, onSaved, onStarted, onClose }: Props) {
  const t = useTranslations("learning.home");
  const locale = useLocale();
  const idPrefix = useId();
  const learningSkip = record.learningSkip === true;
  const locked = record.active ?? review;
  const [activePath, setActivePath] = useState<EnglishReadingPath>(locked ?? record.preferred);
  const saved = locked ? record.sessions[locked] : undefined;
  const grades = locked ? record.grades[locked] : undefined;
  const questions = useMemo(() => getEnglishReadingActivities(lesson, activePath), [lesson, activePath]);
  const resume = !review && saved ? questions.find(item => item.id === saved.activity) : undefined;
  const [showCover, setShowCover] = useState(resume ? saved!.cover : true);
  const writingInputRef = useRef<HTMLDivElement>(null);
  const [currentStep, setCurrentStep] = useState(resume?.step ?? (locked ? 1 : 0));
  const [choosingPath, setChoosingPath] = useState(!locked && Boolean(lesson.pathB));
  const showLearningTarget = currentStep === 0 && !choosingPath;
  const [showLessonCompletion, setShowLessonCompletion] = useState(false);
  const [readingScreen, setReadingScreen] = useState<ReadingScreen>(resume ? saved!.screen : "wordBank");
  const [passageStatus, setPassageStatus] = useState<"pending" | "fits" | "scrolled">("pending");
  const waitingForPassageEnd = currentStep === 2 && readingScreen === "first" && passageStatus === "pending";
  const [showAnnotationDialog, setShowAnnotationDialog] = useState(false);
  const [showInitialEssayChecklist, setShowInitialEssayChecklist] = useState(false);
  const [questionIndex, setQuestionIndex] = useState(resume ? saved!.intro || resume.index : 0);
  const [furthestQuestionIndex, setFurthestQuestionIndex] = useState(review ? questions.length - 1 : Math.max(0, questions.findIndex(item => item.id === saved?.furthest)));
  const [annotationHistory, setAnnotationHistory] = useState<PassageAnnotation[][]>([saved?.annotations ?? []]);
  const [essayAnnotations, setEssayAnnotations] = useState<PassageAnnotation[]>(saved?.essayAnnotations ?? []);
  const annotations = annotationHistory[annotationHistory.length - 1];
  const [passageWidth, setPassageWidth] = useState(50);
  const applyAnnotation = useCallback((annotation: PassageAnnotation) => {
    setAnnotationHistory((history) => [
      ...history,
      applyPassageAnnotation(history[history.length - 1], annotation),
    ]);
  }, []);
  const applyEssayAnnotation = useCallback((annotation: PassageAnnotation) => {
    setEssayAnnotations((current) => applyPassageAnnotation(current, annotation));
  }, []);
  const removeAnnotation = useCallback((index: number) => {
    setAnnotationHistory((history) => [
      ...history,
      history[history.length - 1].filter((_, position) => position !== index),
    ]);
  }, []);
  const undoAnnotation = useCallback(() => {
    setAnnotationHistory((history) => history.length > 1 ? history.slice(0, -1) : history);
  }, []);
  const [answers, setAnswers] = useState<Record<string, string>>(() => {
    const restored = { ...saved?.answers };
    const latest = grades?.writing?.result.latest;
    if (latest && (!saved?.revising || grades?.writing?.result.completed)) {
      restored[activePath === "A" ? "A.interpretationWriting" : "B.comparisonWriting"] = latest.answer;
    }
    return restored;
  });
  const [shortResults, setShortResults] = useState<Record<string, ShortAnswerResult | undefined>>(() => {
    const results: Record<string, ShortAnswerResult> = {};
    for (const key of ["connect.0", "interpretation"] as const) {
      const entry = grades?.[key];
      const id = activePath + "." + key;
      if (entry && entry.answer.trim() === answers[id]?.trim()) results[id] = entry.result;
    }
    return results;
  });
  const [essayDraft, setEssayDraft] = useState<InitialEssayDraft>(() => ({
    text: answers["B.initialEssay"] ?? "", content: restoreDraft(saved?.formatting),
  }));
  const formatting = useMemo(() => serializeDraft(essayDraft.content), [essayDraft]);
  const [wordLimitExceeded, setWordLimitExceeded] = useState(false);
  const stepHeadingRef = useRef<HTMLHeadingElement>(null);
  const questionPaneRef = useRef<HTMLElement>(null);
  const feedbackEndpoint = activePath === "A" ? lesson.interpretationWritingPrompt?.feedbackEndpoint
    : activePath === "B" ? lesson.pathB?.comparisonWritingPrompt?.feedbackEndpoint : undefined;
  const feedbackQuestionId = activePath === "B" ? "comparisonWriting" : "interpretationWriting";
  const writingKey = `${activePath}.${feedbackQuestionId}`;
  const writingFormatKey = `${writingKey}.formatting`;
  const [writingContent, setWritingContent] = useState(() =>
    answers[writingKey] === saved?.answers[writingKey] ? restoreDraft(answers[writingFormatKey]) : [],
  );
  const writingFeedback = useEnglishReadingWritingFeedback(feedbackEndpoint, locale, activePath, grades?.writing,
    saved?.revising && !grades?.writing?.result.completed);

  useEffect(() => {
    if (questionPaneRef.current) questionPaneRef.current.scrollTop = 0;
    stepHeadingRef.current?.focus();
  }, [currentStep, questionIndex, readingScreen, showLessonCompletion, showLearningTarget, showCover]);

  const setStepContent = (step: number, index: number, screen: ReadingScreen) => {
    setShowLessonCompletion(false);
    setWordLimitExceeded(false);
    setQuestionIndex(index);
    if (step === 2) setReadingScreen(screen);
    setCurrentStep(step);
  };

  const goToStep = (step: number, index = 0, screen: ReadingScreen = "wordBank") => {
    if (step > 0 && step !== currentStep) setShowCover(true);
    setStepContent(step, index, screen);
  };

  const persistAnswer = (key: string, value: string) => {
    setAnswers((current) => ({ ...current, [key]: value }));
  };

  const lessonTitle = t(`englishLessonTitles.${lesson.titleKey}`);
  const interpretationWritingPrompt = activePath === "A" ? lesson.interpretationWritingPrompt : undefined;
  const interpretationIntro = interpretationWritingPrompt?.intro;
  const reflectionActivity = activePath === "A" ? lesson.reflectionActivity : undefined;
  const showReflectionStep = Boolean(reflectionActivity) && currentStep === 8;
  const essayComparison = activePath === "B" ? lesson.pathB?.essayComparison : undefined;
  const showComparison = Boolean(essayComparison) && currentStep === 7;
  const hasStepIntro = (step: number) => step === 3 || step === 4 || step === 5
    || (step === 7 && (essayComparison || interpretationIntro));
  const showStepIntro = questionIndex === STEP_INTRO_INDEX;
  const showEssayRevisit = showComparison && questionIndex === ESSAY_REVISIT_INDEX;
  const showStepLeadIn = showStepIntro || showEssayRevisit;
  const showVocabularyIntro = currentStep === 3 && showStepIntro;
  const showInterpretationSummary = currentStep === 7 && showStepIntro;
  const showIntroSubtitle = !showInterpretationSummary || showComparison;
  const lessonText = (text: EnglishReadingLessonText) => typeof text === "string" ? text : t(text.translationKey);
  const translateIntro = (intro: EnglishReadingStepIntro) => ({
    subtitle: lessonText(intro.heading),
    paragraphs: intro.paragraphs.map(lessonText),
  });
  const lessonIntroCopy = (content: EnglishReadingLessonText | undefined, fallbackKey: string) => {
    if (content) return [lessonText(content)];
    return t.has(fallbackKey) ? [t(fallbackKey)] : [];
  };
  const analysisIntro = !showStepIntro ? null : currentStep === 3 ? {
    subtitle: t("lessonVocabularyHeading"),
    paragraphs: [t("lessonVocabularyIntro"), t("lessonVocabularyContext")],
  } : currentStep === 4 ? {
    subtitle: t("lessonFindTheBigIdea"),
    paragraphs: [
      t("lessonCentralIdeaHint"),
      t("lessonCentralIdeaDevelopment"),
      ...lessonIntroCopy(lesson.centralIdeaTask, `lessonCentralIdeaTask.${lesson.titleKey}`),
    ],
  } : currentStep === 5 ? {
    subtitle: t("lessonExploreTheEvidence"),
    paragraphs: [
      t("lessonEvidencePurpose"),
      ...lessonIntroCopy(lesson.evidenceContext, `lessonEvidenceContext.${lesson.titleKey}`),
      t("lessonEvidenceTask"),
    ],
  } : showComparison && essayComparison
      ? translateIntro(essayComparison.intro)
    : showInterpretationSummary && interpretationIntro
      ? translateIntro(interpretationIntro)
      : null;
  const answerKey = (key: string) => `${activePath}.${key}`;
  const answer = (key: string) => answers[key]
    ?? (key === answerKey(feedbackQuestionId) ? writingFeedback.history?.latest?.answer ?? "" : "");
  const questionNumbers = useMemo(() => getReadingQuestionNumbers(questions), [questions]);
  const getStepEntryIndex = (step: number) => questions.findIndex((item) => item.step === step);
  const activeQuestionIndex = questions.findIndex((item) =>
    item.step === currentStep && item.index === (showStepLeadIn ? 0 : questionIndex),
  );
  const activeQuestion = questions[activeQuestionIndex];
  const snapshot: ReadingSnapshot | null = record.active && activeQuestion ? {
    version: 1, activity: activeQuestion.id, furthest: questions[furthestQuestionIndex]?.id ?? activeQuestion.id,
    screen: readingScreen, cover: showCover, intro: showStepIntro ? -1 : showEssayRevisit ? -2 : 0,
    answers, annotations, essayAnnotations, formatting, revising: writingFeedback.isRevising,
  } : null;
  const sync = useReadingAutosave(record, activePath, snapshot, onSaved);
  const exit = () => {
    if (review || sync.finished) onClose();
    else void sync.commit(locked ? "save" : "prefer", onClose);
  };
  const reasoningStart = questions.findIndex(item => item.id === "compareReasoning");
  const reasoningNumbers = useMemo(() => reasoningStart < 0 ? []
    : getReadingQuestionNumbers(questions.slice(reasoningStart)), [questions, reasoningStart]);
  const reasoningNumber = reasoningNumbers[activeQuestionIndex - reasoningStart];
  const isShortAnswer = (item: EnglishReadingActivity) => item.kind === "exampleResponse"
    && (item.id === "connect.0" || item.id === "interpretation");
  const gradingShortAnswer = activeQuestion && isShortAnswer(activeQuestion) && !showStepLeadIn;
  const shortResult = gradingShortAnswer ? shortResults[answerKey(activeQuestion.id)] : undefined;
  const showSplitQuestionHeading = currentStep !== 2 && !showStepLeadIn && Boolean(activeQuestion);
  const reviewKey = answerKey(`review.${showStepIntro ? `intro.${currentStep}` : activeQuestion?.id ?? currentStep}`);
  const isGradedWritingQuestion = activeQuestion?.kind === "interpretationWriting"
    && Boolean(activeQuestion.prompt.feedbackEndpoint) && !showStepIntro;
  const markedForReview = answer(reviewKey) === "true";
  const toggleReview = () => persistAnswer(reviewKey, String(!markedForReview));
  const reviewControls = currentStep === 1 && activePath === "A" ? null : { markedForReview, onToggleReview: toggleReview };
  const reviewFlag = reviewControls && <EnglishReadingReviewFlag marked={markedForReview} onToggle={toggleReview} />;
  const field = (id: string, label: string, {
    rows, placeholder, check, sentenceRange,
  }: Pick<React.ComponentProps<typeof EnglishReadingResponseField>, "rows" | "placeholder" | "check" | "sentenceRange"> = {}) => {
    const valueKey = answerKey(id);
    const value = answer(valueKey);
    return (
      <EnglishReadingResponseField
        id={`${idPrefix}-${id.replace(/\./g, "-")}`}
        name={id}
        label={label}
        rows={rows}
        placeholder={placeholder}
        check={check}
        sentenceRange={sentenceRange}
        value={value}
        onChange={(nextValue) => persistAnswer(valueKey, nextValue)}
        review={reviewControls}
      />
    );
  };

  const renderWritingInput = (key: string, id: string, description: string, options?: {
    label?: string;
    shortAnswer?: boolean;
  }) => (
    <EnglishReadingWritingInput
      id={id}
      name={key}
      shortResponse
      maxLength={options?.shortAnswer ? 2000 : undefined}
      aria-invalid={options?.shortAnswer ? shortResult?.passed === false : undefined}
      value={answer(answerKey(key))}
      aria-label={options?.label}
      aria-describedby={description}
      placeholder={t("lessonWritingResponsePlaceholder")}
      onChange={(event) => {
        const value = event.target.value;
        if (options?.shortAnswer && shortResult) {
          setShortResults(current => ({ ...current, [answerKey(key)]: undefined }));
        }
        persistAnswer(answerKey(key), value);
      }}
    />
  );

  const renderConnectQuestion = (question: string) => (
    <strong className="font-medium">{t("lessonQuestionPrefix")}{" "}<span lang="en">{question}</span></strong>
  );

  const renderWritingResponse = (key: string, response: EnglishReadingWritingResponse) => {
    const id = `${idPrefix}-${key.replace(/\./g, "-")}`;
    const value = answer(answerKey(key));
    const exampleKey = answerKey(`${key}.exampleShown`);
    const exampleShown = gradingShortAnswer ? shortResult?.passed === true : answer(exampleKey) === "true";
    const exampleId = `${id}-example`;
    const isFollowUp = "instructions" in response;
    const direction = readingSentenceInstruction(key, response.sentenceRange);
    const lengthText = direction && t(`lessonWritingResponseLength.${direction.key}`, { range: direction.range });
    const lengthLine = direction && !direction.inline ? <p id={`${id}-length`}>{lengthText}</p> : null;
    const descriptions = [
      isFollowUp || response.statement ? `${id}-statement` : null,
      lengthLine ? `${id}-length` : null,
      response.sentenceStarter ? `${id}-starter` : null,
      response.sentenceFrames?.length ? `${id}-frames` : null,
      shortResult && !shortResult.passed ? `${id}-feedback` : null,
    ].filter(Boolean).join(" ");
    return (
      <div className="space-y-6 text-lg leading-6 text-[#333] sm:space-y-10">
        <div className="space-y-4">
          {isFollowUp ? (
            <ol id={`${id}-statement`} className="list-decimal space-y-1 ps-5">
              <li>{t("lessonFollowUpChooseExample")}</li>
              {response.instructions.map((instruction) => <li key={instruction} lang="en">{instruction}</li>)}
            </ol>
          ) : (
            <>
              <label htmlFor={id} className="block font-medium">
                {key === "interpretation" ? renderConnectQuestion(response.instruction) : <span lang="en">{response.instruction}</span>}
                {direction?.inline ? <>{" "}{lengthText}</> : null}
              </label>
              {response.statement ? <p id={`${id}-statement`} lang="en">{response.statement}</p> : null}
            </>
          )}
          {key !== "interpretation" && lengthLine}
          <EnglishReadingWritingTip tip={response.tip} />
          {key === "interpretation" && lengthLine}
          {response.sentenceStarter ? (
            <p id={`${id}-starter`} className="text-base">
              <strong>{t("lessonOptionalSentenceStarter")}</strong>{" "}<span lang="en">{response.sentenceStarter}</span>
            </p>
          ) : null}
          {response.sentenceFrames?.length ? (
            <div id={`${id}-frames`} lang="en">
              <EnglishReadingSentenceFrames frames={response.sentenceFrames} />
            </div>
          ) : null}
        </div>
        <div>
          {renderWritingInput(key, id, descriptions, {
            label: isFollowUp ? t("lessonWritingResponseLabel") : undefined,
            shortAnswer: gradingShortAnswer,
          })}
          {gradingShortAnswer ? (
            <EnglishShortAnswerCheck
              key={answerKey(key)}
              path={activePath}
              lesson={lesson.number}
              question={key}
              answer={value}
              range={response.sentenceRange}
              id={`${id}-feedback`}
              result={shortResult}
              onResult={result => setShortResults(current => ({ ...current, [answerKey(key)]: result }))}
            />
          ) : (
            <EnglishReadingCheckButton
              ready={exampleShown || countWords(value) >= 2}
              onCheck={() => persistAnswer(exampleKey, String(!exampleShown))}
              feedback={{ id: exampleId, expanded: exampleShown }}
            />
          )}
          <div id={exampleId} role="status">
            {exampleShown ? (
              <div className="mt-5 space-y-2 rounded-2xl bg-[#EDF4FC] p-5 text-base">
                <h3 className="font-semibold text-[#045E96]">{t("lessonExampleResponse")}</h3>
                <p lang="en">{response.example}</p>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    );
  };

  const renderReading = () => {
    if (readingScreen === "third") {
      return (
      <section key="thirdReading" className="space-y-4 text-lg leading-6 text-[#333]">
        <div className="flex items-start justify-between gap-3">
          <h2 ref={stepHeadingRef} tabIndex={-1} className="font-medium text-[#045E96] outline-offset-4">
            {t("lessonThirdReadingHeading")}
          </h2>
          {reviewFlag}
        </div>
        <p>{t("lessonThirdReadingReturn")}</p>
        <p lang="en">{lesson.thirdReadingFocus}</p>
      </section>
      );
    }
    return readingScreen === "second" ? (
      <section key="secondReading" className="space-y-4 text-lg leading-6 text-[#333]">
        <div className="flex items-start justify-between gap-3">
          <h2 ref={stepHeadingRef} tabIndex={-1} className="font-medium text-[#045E96] outline-offset-4">
            {t("lessonSecondReadingHeading")}
          </h2>
          {reviewFlag}
        </div>
        <p>{t("lessonSecondReadingInstruction")}</p>
        <p>{t("lessonSecondReadingThisTime")}</p>
        <ul className="list-disc space-y-3 pl-6">
          <li lang="en">{lesson.secondReadingFocus.highlight}</li>
          <li lang="en">{lesson.secondReadingFocus.underline}</li>
          <li>{t("lessonSecondReadingNote")}</li>
        </ul>
      </section>
    ) : (
      <div key="firstReading" className="space-y-10 text-lg leading-6 text-[#333]">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-2">
            <p>{t("lessonReadingIntro")}</p>
            <p>{t("lessonReadingPurpose")}</p>
            {passageStatus !== "fits" && <p className="text-[#045E96]">{t("lessonScrollToEnd")}</p>}
          </div>
          {reviewFlag}
        </div>
        <section className="space-y-4">
          <h2 ref={stepHeadingRef} tabIndex={-1} className="font-medium text-[#045E96] outline-offset-4">{t("lessonFirstReadingHeading")}</h2>
          <div className="space-y-2">
            <p>{t("lessonFirstReadingInstruction")}</p>
            <p>{t("lessonFirstReadingThink")}</p>
          </div>
          <p lang="en" className="pt-2 font-medium">{lesson.firstReadingQuestion}</p>
        </section>
      </div>
    );
  };

  const renderInitialEssay = () => {
    const pathB = lesson.pathB;
    if (!pathB) return null;
    if (pathB.essayComparison) {
      return (
        <EnglishReadingInitialEssay
          headingRef={stepHeadingRef}
          intro={pathB.initialEssayIntro && {
            heading: lessonText(pathB.initialEssayIntro.heading),
            paragraphs: pathB.initialEssayIntro.paragraphs.map(lessonText),
          }}
          statement={pathB.initial}
          examples={pathB.examples}
          draft={essayDraft}
          reviewFlag={reviewFlag}
          onDraftChange={(draft) => {
            setEssayAnnotations((current) => current.length ? [] : current);
            setEssayDraft(draft);
            persistAnswer(answerKey("initialEssay"), draft.text);
          }}
        />
      );
    }
    return (
      <EnglishReadingPlainEssay
        headingRef={stepHeadingRef}
        intro={lesson.beforeReading.intro}
        statement={pathB.initial}
        examples={pathB.examples}
        value={answer(answerKey("initialEssay"))}
        responseField={field("initialEssay", t("lessonEssayResponseLabel"), { rows: 14 })}
      />
    );
  };

  const renderInterpretationWriting = ({ id: key, prompt }: Extract<EnglishReadingActivity, { kind: "interpretationWriting" }>) => {
    const id = `${idPrefix}-${key}`;
    const feedbackId = `${id}-feedback`;
    const [minWords, maxWords] = prompt.wordRange;
    const draft = answer(answerKey(key));
    const wordCount = countWords(draft);
    const readOnly = writingFeedback.submitting || Boolean(writingFeedback.history?.latest && !writingFeedback.isRevising);
    const checkedAnswer = [writingFeedback.history?.original?.answer, writingFeedback.history?.latest?.answer].some(
      (submitted) => submitted?.trim().replace(/\s+/g, " ") === draft.trim().replace(/\s+/g, " "),
    );
    const originalEssay = prompt.passageTitle ? essayDraft.text : undefined;
    const missingEssay = originalEssay !== undefined && !originalEssay.trim();
    const readyToCheck = !missingEssay && !readOnly && !checkedAnswer && wordCount >= minWords && wordCount <= maxWords;
    const summaryClass = "cursor-pointer rounded-sm py-1 font-bold text-[#045E96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#045E96]";
    const interpretation = key === "interpretationWriting";
    const criteria = (
      <ol className="mt-3 list-decimal space-y-2 ps-5" lang="en">
        {prompt.criteria.map(({ title, description }) => (
          <li key={title}><strong>{title}:</strong>{" "}{description}</li>
        ))}
      </ol>
    );
    const starters = (
      <ul className="mt-3 list-disc space-y-2 ps-5" lang="en">
        {prompt.writingSupport.map(({ title, sentence }) => (
          <li key={title}><strong>{title}:</strong>{" "}{sentence}</li>
        ))}
      </ul>
    );
    const question = (
      <>
        <p id={id} lang="en" className="font-bold">{prompt.question}</p>
        <div id={`${id}-instructions`} lang="en" className={interpretation ? "space-y-6" : "space-y-4"}>
          {prompt.instructions.map((instruction) => <p key={instruction}>{instruction}</p>)}
        </div>
        <p id={`${id}-length`}>
          {t.rich("lessonInterpretationWriting.responseLength", {
            range: prompt.wordRange.join("–"),
            strong: (text) => <strong>{text}</strong>,
          })}
        </p>
      </>
    );
    return (
      <div key={key} className="space-y-6 text-lg leading-6 text-[#333] sm:space-y-10">
        {interpretation ? (
          <div className="space-y-6">
            <div className="space-y-2">
              <p>{t("lessonInterpretationWriting.authorStates")}</p>
              {prompt.quote && <blockquote lang="en">{prompt.quote}</blockquote>}
            </div>
            {question}
            <EnglishReadingWritingTip label={t("lessonWritingTip")}>
              <p><strong>{t("lessonWritingTip")}:</strong>{" "}<span lang="en">{prompt.tip}</span></p>
              <h3 className="mt-4 font-bold">{t("lessonInterpretationWriting.criteria")}</h3>
              {criteria}
              <h3 className="mt-4 font-bold">{t("lessonInterpretationWriting.writingSupport")}</h3>
              {starters}
            </EnglishReadingWritingTip>
          </div>
        ) : (
          <div className="space-y-4">
            <details open>
              <summary className={summaryClass}>{t("lessonInterpretationWriting.heading")}</summary>
              <div className="mt-3 space-y-4">
                {prompt.passageTitle && (
                  <p id={`${id}-source`}>
                    {t.rich("lessonComparisonWriting.compareWithPassage", {
                      title: prompt.passageTitle,
                      em: (title) => <em lang="en">{title}</em>,
                    })}
                  </p>
                )}
                {question}
                <EnglishReadingWritingTip tip={prompt.tip} />
              </div>
            </details>
            <details>
              <summary className={summaryClass}>{t("lessonInterpretationWriting.criteria")}</summary>
              {criteria}
            </details>
            <details>
              <summary className={summaryClass}>{t("lessonInterpretationWriting.writingSupport")}</summary>
              {starters}
            </details>
          </div>
        )}
        <div>
          <EssayEditor
            inputRef={writingInputRef}
            labelledBy={id}
            promptId={`${prompt.passageTitle ? `${id}-source ` : ""}${id}-instructions ${id}-length`}
            readOnly={readOnly}
            draft={{ text: draft, content: writingContent }}
            acceptText={(text) => {
              const exceedsLimit = countWords(text) > maxWords;
              setWordLimitExceeded(exceedsLimit);
              return !exceedsLimit;
            }}
            onDraftChange={({ text, content }) => {
              setWritingContent(content);
              const encoded = serializeDraft(content);
              setAnswers(current => ({
                ...current, [writingKey]: text, [writingFormatKey]: encoded.length <= 32000 ? encoded : "",
              }));
            }}
          />
          <div className="mt-2 flex flex-wrap justify-between gap-x-3 text-base">
            <p role="status" className="text-[#8B2B20]">{wordLimitExceeded ? t("lessonInterpretationWriting.wordLimit", { max: maxWords }) : null}</p>
            <p className="text-[#333]/60">{t("lessonInterpretationWriting.wordCount", { count: wordCount, max: maxWords })}</p>
          </div>
          {prompt.feedbackEndpoint ? (
            <>
              {missingEssay ? <p className="mt-3 text-base">{t("lessonComparisonWriting.missingEssay")}</p> : null}
              <EnglishReadingCheckButton ready={readyToCheck} onCheck={() => void writingFeedback.check(draft, originalEssay)} feedback={{ id: feedbackId }} />
              <EnglishReadingWritingFeedback
                id={feedbackId}
                history={writingFeedback.history}
                submitting={writingFeedback.submitting}
                isRevising={writingFeedback.isRevising}
                error={writingFeedback.error}
                comparison={key === "comparisonWriting"}
              />
            </>
          ) : null}
        </div>
      </div>
    );
  };

  const getStepTitle = (step: number) => {
    if (activePath === "B" && step === 1) return t("lessonWriteInitialEssay");
    if (activePath === "B" && step === 7) return t("lessonCompareYourWriting");
    return t(`readingStepLabels.${READING_STEPS[step - 1]}`);
  };
  const showWordBank = currentStep === 2 && readingScreen === "wordBank";
  const showRichInitialEssay = Boolean(essayComparison) && currentStep === 1;
  const showScenario = currentStep === 1 && activePath === "A";
  const showOriginalPositionReflection = activeQuestion?.kind === "returnToOriginalPosition";
  const showPositionChoiceExplanation = activeQuestion?.kind === "authorResponse" && activeQuestion.topic === "explainPositionChoice";
  const showPathBReflection = showOriginalPositionReflection || showPositionChoiceExplanation;
  const showSelfAssessment = activeQuestion?.kind === "selfAssessment";
  const showCenteredIntro = showLearningTarget || showScenario || showWordBank || showReflectionStep || showSelfAssessment || showLessonCompletion;
  const showSplitPane = currentStep >= 2 && !showCenteredIntro;
  const getActivityHeading = () => {
    if (!activeQuestion) return null;
    const { step, index, id, kind, title } = activeQuestion;
    const activity = (number: string, name: string) => t("lessonActivityTitle", { number, title: name });
    switch (step) {
      case 1:
        return t("lessonNumberedQuestion", { number: 2, title: t("lessonActivities.predict") });
      case 3:
        return kind === "matching" ? activity("3.2", t("lessonVocabularyMatchHeading"))
          : activity("3.1", t("lessonActivities.context"));
      case 4:
        return id === "centralIdeaChoice" ? activity("4.1", t("lessonActivities.identify"))
          : activity("4.2", t("lessonActivities.explain"));
      case 5:
        return id.startsWith("evidence.") ? activity("5.1", t("lessonActivities.find"))
          : activity("5.2", t("lessonActivities.connect"));
      case 6: {
        const key = `lessonActivities.connectIdeas.${lesson.titleKey}.${index + 1}`;
        const name = index < 2 && t.has(key) ? t(key) : title;
        return name ? activity(`6.${index + 1}`, name) : getStepTitle(step);
      }
      case 7:
        if (activePath === "A") return t(kind === "interpretationWriting" ? "lessonInterpretationWriting.heading" : "lessonWritingResponseLabel");
        switch (id) {
          case "comparisonTable.0":
          case "comparisonTable.1":
            return activity("7.1", t("lessonEssayRevisit.title"));
          case "comparisonTable.2":
          case "authorPosition.explanation":
          case "authorPosition.evidence":
            return activity("7.2", t("lessonActivities.argument"));
          case "compareClaims":
          case "compareRelationship":
            return activity("7.3", t("lessonCompareClaims.title"));
          case "compareSupportingEvidence":
          case "authorSupportingEvidence":
          case "compareExamples":
            return activity("7.4", t("lessonEssayExcerpt.compareSupportingEvidence.title"));
          case "compareReasoning":
          case "explainReasoning":
          case "examineOwnReasoning":
          case "explainOwnReasoning":
          case "identifyImprovement":
            return activity("7.5", t("lessonActivities.reasoning"));
          case "comparisonWriting":
            return activity("7.6", t("lessonActivities.comparison"));
        }
        return getStepTitle(step);
      case 8:
        return kind === "selfAssessmentCheckbox" ? activity("8.2", t("lessonSelfAssessment"))
          : activity("8.1", t(activePath === "B" ? "lessonActivities.position" : "lessonActivities.firstIdea"));
      default:
        return getStepTitle(step);
    }
  };
  const renderQuestionHeading = () => {
    if (!activeQuestion) return null;
    const { step, index, id, kind, title } = activeQuestion;
    const heading = getActivityHeading();
    const hasSubtaskTitle = (step === 5 && kind !== "matching")
      || (step === 6 && index === 1)
      || id === "compareRelationship";
    const reasoningTitle = id === "examineOwnReasoning" ? t("lessonExamineOwnReasoning.title")
      : activeQuestion.kind === "authorResponse" && ["explainReasoning", "explainOwnReasoning", "identifyImprovement"].includes(id)
        ? t(`lessonAuthorResponse.${activeQuestion.topic}.title`) : null;
    const subtitle = reasoningTitle ? t("lessonNumberedQuestion", { number: reasoningNumber, title: reasoningTitle })
      : id === "vocabularyMatch" ? t("lessonVocabularyMatchHeading")
      : id === "comparisonTable.0" || id === "comparisonTable.1" ? t("lessonQuestionNumber", { number: index + 1 })
      : ((step === 3 && kind === "choice") || id.startsWith("evidence.")) && title
      ? t.rich("lessonQuestionTitle", {
        number: index + 1, title, english: (chunks) => <span lang="en">{chunks}</span>,
      })
      : id === "authorSupportingEvidence" ? t("lessonNumberedQuestion", { number: 2, title: t("lessonAuthorResponse.supportingEvidence.title") })
      : activeQuestion.kind === "compareExamples" ? t("lessonNumberedQuestion", { number: 3, title: t("lessonCompareExamples.title") })
      : activeQuestion?.kind === "authorResponse" ? t(`lessonAuthorResponse.${activeQuestion.topic}.title`)
      : activeQuestion?.kind === "highlightEvidence" && !activeQuestion.prompt ? t("lessonAuthorResponse.findEvidence.title")
      : title && hasSubtaskTitle ? <span lang="en">{title}</span> : null;
    const isQuestionLabel = step === 1 || (step === 7 && activePath === "A" && kind !== "interpretationWriting");
    const headingStyle = isQuestionLabel
      ? "min-w-0 break-words text-lg font-medium leading-6 outline-offset-4"
      : activityHeadingClass;
    return (
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-[#045E96]">
        <h2 ref={stepHeadingRef} tabIndex={-1} className={`${headingStyle} ${subtitle ? "basis-full mb-5 @lg:mb-7" : "flex-1"}`}>
          {heading}
        </h2>
        {subtitle && <p className="min-w-0 flex-1 break-words text-lg font-medium leading-6">{subtitle}</p>}
        {reviewFlag}
      </div>
    );
  };
  const isLastQuestion = activeQuestionIndex >= 0 && activeQuestionIndex === questions.length - 1;
  const firstUnchecked = questions.findIndex(item => isShortAnswer(item) && !shortResults[answerKey(item.id)]?.passed);
  const lastNavigableQuestionIndex = learningSkip ? questions.length - 1
    : firstUnchecked < 0 ? furthestQuestionIndex : Math.min(furthestQuestionIndex, firstUnchecked);
  const writingHistory = writingFeedback.history;
  const requiresRevision = !learningSkip && isGradedWritingQuestion && Boolean(writingHistory?.latest && !writingHistory.completed);
  const canRevise = requiresRevision && !writingFeedback.isRevising && !writingFeedback.submitting;
  const writingBlocksNext = isGradedWritingQuestion && (requiresRevision || writingFeedback.submitting);
  const questionComplete = activeQuestion && isEnglishReadingActivityComplete(
    activeQuestion, (id) => answer(answerKey(id)), writingHistory?.completed ?? false,
  );
  const canGoNext = !writingBlocksNext && (learningSkip || (
    !waitingForPassageEnd && (!gradingShortAnswer || shortResult?.passed)
    && (currentStep === 0 || showWordBank || showStepLeadIn || questionComplete)
  ));
  const reviseWriting = () => {
    const latest = writingHistory?.latest;
    if (!canRevise || !latest) return;
    persistAnswer(answerKey(feedbackQuestionId), latest.answer);
    writingFeedback.startRevision();
    requestAnimationFrame(() => writingInputRef.current?.focus());
  };
  const showQuestionPicker = activeQuestionIndex >= 0 && !showCover && !showWordBank && !showStepLeadIn && !showLessonCompletion;
  const markedQuestions = new Set(questions.flatMap((item, index) =>
    item.step !== 1 && answer(answerKey(`review.${item.id}`)) === "true" ? [index] : [],
  ));
  const goToQuestion = (index: number) => {
    const item = questions[index];
    if (!item || index === activeQuestionIndex || index > lastNavigableQuestionIndex) return;
    setStepContent(item.step, item.index, "first");
  };

  const advanceToNextQuestion = () => {
    const nextIndex = activeQuestionIndex + 1;
    const nextQuestion = questions[nextIndex];
    if (!nextQuestion) return;
    setFurthestQuestionIndex((furthest) => Math.max(furthest, nextIndex));
    goToStep(nextQuestion.step, nextQuestion.index === 0 && hasStepIntro(nextQuestion.step) ? STEP_INTRO_INDEX : nextQuestion.index);
  };

  const next = () => {
    if (!canGoNext) return;
    if (!learningSkip && activePath === "B" && currentStep === 1 && activeQuestion?.kind === "initialEssay") {
      setShowInitialEssayChecklist(true);
      return;
    }
    if (currentStep === 2 && readingScreen === "second") {
      const hasHighlight = annotations.some(({ tool }) => tool === "highlight");
      const hasUnderline = annotations.some(({ tool }) => tool === "underline");
      if (learningSkip || (hasHighlight && hasUnderline)) setReadingScreen("third");
      else setShowAnnotationDialog(true);
      return;
    }
    if (choosingPath) setChoosingPath(false);
    else if (showLearningTarget) void sync.commit("start", onStarted);
    else if (showWordBank) setReadingScreen("first");
    else if (currentStep === 2 && readingScreen === "first") setReadingScreen("second");
    else if (showStepIntro) goToStep(currentStep, showComparison ? ESSAY_REVISIT_INDEX : 0);
    else if (showEssayRevisit) goToStep(currentStep);
    else if (isLastQuestion) {
      if (review || sync.finished) setShowLessonCompletion(true);
      else void sync.commit("complete", () => setShowLessonCompletion(true));
    }
    else advanceToNextQuestion();
  };
  const back = () => {
    if (showLessonCompletion) setShowLessonCompletion(false);
    else if (currentStep === 2 && readingScreen === "third") setReadingScreen("second");
    else if (currentStep === 2 && readingScreen === "second") setReadingScreen("first");
    else if (currentStep === 2 && readingScreen === "first") setReadingScreen("wordBank");
    else if (activeQuestionIndex === 0) exit();
    else if (showLearningTarget && lesson.pathB) setChoosingPath(true);
    else if (choosingPath) setShowCover(true);
    else if (currentStep === 0) onClose();
    else {
      const previous = questions[activeQuestionIndex - 1];
      if (previous) setStepContent(previous.step, previous.index, "third");
    }
  };

  const renderMatching = ({ id: prefix, exercise, evidence: evidenceMatching }: Extract<EnglishReadingActivity, { kind: "matching" }>) => {
    const keys = exercise.terms.map((_, index) => answerKey(`${prefix}.${index}`));
    const matches = keys.map(answer);
    const ready = matches.every((match) => match !== "") && new Set(matches).size === keys.length;
    const checked = ready && keys.every((key, index) => answer(`${key}.checked`) === matches[index]);
    const correct = matches.every((match, index) => match === String(exercise.correctDefinitionIndices[index]));
    const message = evidenceMatching
      ? correct ? evidenceMatching.feedbackCorrect : evidenceMatching.feedbackIncorrect
      : t(correct ? "lessonMatchCorrect" : "lessonMatchTryAgain");
    return (
      <>
        {evidenceMatching ? (
          <p lang="en" className="text-lg leading-6 text-[#333]">{evidenceMatching.instruction}</p>
        ) : (
          <div className="space-y-2 text-lg leading-6 text-[#333]">
            <p className="font-medium">{t("lessonVocabularyMatchInstruction")}</p>
            <p>{t("lessonVocabularyMatchHint")}</p>
          </div>
        )}
        <EnglishReadingVocabularyMatching
          key={prefix}
          exercise={exercise}
          columnHeadings={evidenceMatching?.columnHeadings}
          matches={matches}
          checked={checked}
          onMatch={(term, definition) => {
            setAnswers((current) => {
              const value = String(definition);
              const updated = { ...current };
              // Keep each definition assigned to at most one term.
              keys.forEach((key, index) => {
                if (index === term) updated[key] = current[key] === value ? "" : value;
                else if (current[key] === value) updated[key] = "";
                updated[`${key}.checked`] = "";
              });
              return updated;
            });
          }}
        />
        <EnglishReadingAnswerCheck
          checked={checked}
          ready={ready}
          correct={correct}
          message={message}
          messageLanguage={evidenceMatching ? "en" : undefined}
          onCheck={() => {
            setAnswers((current) => ({
              ...current,
              ...Object.fromEntries(keys.map((key) => [`${key}.checked`, current[key]])),
            }));
          }}
          review={reviewControls}
        />
      </>
    );
  };

  const renderActivity = (activity: EnglishReadingActivity) => {
    const { id } = activity;
    switch (activity.kind) {
      case "choice": {
        const prompts = activity.feedbackIncorrectPrompts;
        const incorrectFeedback = prompts ? (
          <div className="space-y-2">
            <p>{activity.feedbackIncorrect}</p>
            <p>{prompts.heading}</p>
            <ul className="list-disc space-y-1 ps-5">
              {prompts.items.map((item) => <li key={item}>{item}</li>)}
            </ul>
          </div>
        ) : activity.feedbackIncorrect;
        const scenarioIntro = activity.step === 6 && activity.index === 0 ? lesson.connectIdeasIntro : undefined;
        const prompt = id === "compareReasoning" || id === "beforeReadingChoice" ? t.rich("lessonQuestionTitleWithoutPeriod", {
          number: id === "beforeReadingChoice" ? 1 : reasoningNumber, title: activity.prompt, english: (chunks) => <span lang="en">{chunks}</span>,
        }) : activity.step === 6 ? renderConnectQuestion(activity.prompt) : activity.reviewInstruction ? (
          <>
            <span lang="en" className="block">{activity.prompt}</span>
            <span lang="en" className="mt-2 block font-normal">{activity.reviewInstruction}</span>
          </>
        ) : activity.titleWithPeriod ? (
          <>
            {activity.sentence ? (
              <span className="mb-6 block font-normal">
                {t("lessonVocabularyReadContext")}
                <span lang="en" className="mt-2 block">
                  {splitVocabularySentence(activity.sentence, activity.prompt, activity.title).map((part, index) =>
                    index % 2 ? <strong key={index} className="font-normal">{part}</strong> : part,
                  )}
                </span>
              </span>
            ) : null}
            <span lang="en" className="block font-medium">{activity.prompt}</span>
          </>
        ) : activity.prompt;
        const valueKey = answerKey(id);
        const checkedKey = answerKey(`${id}.checked`);
        const selected = answer(valueKey);
        const choice = (
          <EnglishReadingChoice
            name={`${idPrefix}-${id}`}
            prompt={prompt}
            options={activity.options}
            correctAnswer={activity.correctAnswer}
            correctFeedback={activity.feedbackCorrect}
            incorrectFeedback={incorrectFeedback}
            requireCheck={activity.requireCheck}
            selected={selected}
            checkedValue={answer(checkedKey)}
            onSelect={(index, isChecked) => {
              setAnswers((current) => {
                let value = String(index);
                if (typeof activity.correctAnswer !== "number") {
                  const previous = current[valueKey];
                  const selections = new Set(previous ? previous.split(",").map(Number) : []);
                  if (isChecked) selections.add(index);
                  else selections.delete(index);
                  value = formatEnglishReadingSelections(selections);
                }
                return { ...current, [valueKey]: value, ...(activity.requireCheck ? { [checkedKey]: "" } : {}) };
              });
            }}
            onCheck={() => persistAnswer(checkedKey, selected)}
            review={reviewControls}
          />
        );
        if (!scenarioIntro && !activity.intro && !activity.scenario && !activity.excerpt && !activity.reviewInstruction) return choice;

        return (
          <div key={id} className="space-y-6">
            {scenarioIntro ? (
              <div className="space-y-2 whitespace-pre-line text-lg leading-6 text-[#333]">
                {scenarioIntro.paragraphs.map(lessonText).map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
              </div>
            ) : null}
            {activity.intro ? (
              <div lang="en" className="space-y-3 text-lg leading-6 text-[#333]">
                <h3 className="font-medium">{activity.intro.heading}</h3>
                <p>{activity.intro.text}</p>
              </div>
            ) : null}
            {activity.reviewInstruction ? (
              <div className="space-y-3 text-lg leading-6 text-[#333]">
                <h3 className="font-medium">{t("lessonAuthorPosition.heading")}</h3>
                <p>{t("lessonAuthorPosition.instructions")}</p>
              </div>
            ) : null}
            {activity.scenario ? (
              <div lang="en" className="space-y-4 text-lg leading-6 text-[#333]">
                {activity.scenario.intro.split("\n").filter(Boolean).map(paragraph => (
                  <p key={paragraph}>
                    {paragraph.startsWith("Read what each ") ? <strong>{paragraph}</strong> : paragraph}
                  </p>
                ))}
                {activity.scenario.statements.map(({ speaker, quote }) => (
                  <div key={speaker} className="space-y-1">
                    <p className="font-semibold">{speaker}</p>
                    <blockquote>{quote}</blockquote>
                  </div>
                ))}
              </div>
            ) : null}
            {activity.excerpt ? (
              <div className="space-y-3 text-lg leading-6 text-[#333]">
                <p lang={activity.excerpt.intro ? "en" : undefined} className="font-medium">
                  {activity.excerpt.intro ?? t(activity.reviewInstruction ? "lessonAuthorPosition.excerptIntro" : "lessonReadPassageExcerpt")}
                </p>
                <blockquote lang="en">{activity.excerpt.quote}</blockquote>
                {activity.excerpt.context ? <p lang="en">{activity.excerpt.context}</p> : null}
              </div>
            ) : null}
            {choice}
          </div>
        );
      }
      case "response": {
        const label = activity.label ?? t(activity.instruction ? "lessonWritingResponseLabel" : "lessonEvidenceConnection");
        const input = field(id, label, activity);
        return activity.instruction ? (
          <div key={id} className="space-y-5">
            <p lang="en" className="leading-7">{activity.instruction}</p>
            {input}
          </div>
        ) : input;
      }
      case "exampleResponse":
        return renderWritingResponse(id, activity.response);
      case "highlightEvidence": {
        const highlights = annotations.filter(({ tool }) => tool === "highlight");
        const highlightKey = highlights.map(({ start, end }) => `${start}-${end}`).join(",");
        const value = answer(answerKey(id));
        const correct = value === "correct";
        const checked = correct || value === `incorrect:${highlightKey}`;
        const authorEvidence = lesson.pathB?.authorEvidenceExamples;
        return (
          <div className="space-y-4">
            {activity.prompt ? <p lang="en">{activity.prompt}</p> : (
              <>
                <p>{t("lessonHighlightAuthorEvidence")}</p>
                {authorEvidence?.length ? (
                  <ul className="list-disc space-y-1 ps-6">
                    {authorEvidence.map((item) => <li key={lessonText(item)}>{lessonText(item)}</li>)}
                  </ul>
                ) : null}
              </>
            )}
            <p>{t("lessonHighlightEvidence")}</p>
            {id === "authorPosition.evidence" && <EvidenceTip highlight />}
            <EnglishReadingAnswerCheck
              checked={checked}
              ready={highlights.length > 0}
              correct={correct}
              message={correct
                ? activity.feedback ?? t("lessonHighlightEvidenceCorrect")
                : t("lessonHighlightEvidenceRetry")}
              messageLanguage={correct && activity.feedback ? "en" : undefined}
              onCheck={() => {
                const passage = lesson.passage.join("");
                const matched = activity.sentences.some((sentence) => hasHighlightedSentence(passage, sentence, highlights));
                persistAnswer(answerKey(id), matched ? "correct" : `incorrect:${highlightKey}`);
              }}
              review={reviewControls}
            />
          </div>
        );
      }
      case "matching":
        return renderMatching(activity);
      case "reading":
        return renderReading();
      case "interpretationWriting":
        return renderInterpretationWriting(activity);
      case "initialEssay":
        return renderInitialEssay();
      case "essayExcerpt":
      case "authorResponse": {
        const { topic } = activity;
        const isEssayExcerpt = activity.kind === "essayExcerpt";
        const translationKey = `${isEssayExcerpt ? "lessonEssayExcerpt" : "lessonAuthorResponse"}.${topic}`;
        const authorResponseKey = lesson.pathB?.authorResponseKey;
        const responseCopyKey = (field: string) => {
          const scopedKey = `${authorResponseKey}.${topic}.${field}`;
          return !isEssayExcerpt && authorResponseKey && t.has(scopedKey) ? scopedKey : `${translationKey}.${field}`;
        };
        const authorEvidenceExamples = lesson.pathB?.authorEvidenceExamples?.map(lessonText)
          ?? ["gasPressure", "vanDerWaals", "newton"].map((example) => t(`lessonAuthorResponse.findEvidence.examples.${example}`));
        const isFindEvidence = topic === "findEvidence";
        const isExplainReasoning = topic === "explainReasoning";
        const isExplainOwnReasoning = topic === "explainOwnReasoning";
        const isIdentifyImprovement = topic === "identifyImprovement";
        const isExplainPositionChoice = topic === "explainPositionChoice";
        const direction = readingSentenceInstruction(topic);
        const lengthText = direction && t(`lessonWritingResponseLength.${direction.key}`, { range: direction.range });
        const instructions = t(`${translationKey}.instructions`);
        const frameKeys = isExplainPositionChoice ? ["before", "after", "example"]
          : isExplainOwnReasoning ? ["choice", "example", "connection"]
          : isExplainReasoning ? ["choice", "reasoning"]
          : topic === "explainChoice" ? ["choice", "detail", "alternative"] : [];
        const isSupportingEvidence = topic === "compareSupportingEvidence";
        const inputId = `${idPrefix}-comparison-${topic}`;
        const instructionsId = `${inputId}-instructions`;
        const valueKey = answerKey(isEssayExcerpt ? `${id}.mine` : id);
        const label = (
          <label htmlFor={inputId} className={isEssayExcerpt ? `block font-medium ${isSupportingEvidence ? "" : "pt-2"}` : "sr-only"}>
            {isSupportingEvidence ? t("lessonNumberedQuestion", { number: 1, title: t("lessonEssayExcerpt.compareSupportingEvidence.prompt") })
              : t(isEssayExcerpt ? `${translationKey}.title` : "lessonWritingResponseLabel")}
          </label>
        );
        return (
          <div key={id} className="space-y-8 text-lg leading-6 text-[#333] 2xl:space-y-10">
            {isSupportingEvidence ? (
              <div className="space-y-4">
                <h3 className="text-lg font-medium">{t("lessonEssayExcerpt.compareSupportingEvidence.heading")}</h3>
                <div className="space-y-2">
                  <p>{t("lessonEssayExcerpt.compareSupportingEvidence.intro")}</p>
                  <p>{t("lessonEssayExcerpt.compareSupportingEvidence.compare")}</p>
                  <p>{t("lessonEssayExcerpt.compareSupportingEvidence.task")}</p>
                </div>
                <div className="space-y-2">
                  <h4 className="font-medium">{t("lessonEssayExcerpt.compareSupportingEvidence.beforeHeading")}</h4>
                  <ol className="list-decimal space-y-1 ps-6">
                    <li>{t("lessonEssayExcerpt.compareSupportingEvidence.keepInView")}</li>
                    <li>{t("lessonEssayExcerpt.compareSupportingEvidence.defineExample")}</li>
                    <li>{t("lessonEssayExcerpt.compareSupportingEvidence.workInOrder")}</li>
                  </ol>
                </div>
              </div>
            ) : null}
            <div className="space-y-4">
              {isSupportingEvidence ? label : null}
              <div id={instructionsId} className="space-y-3">
                {isSupportingEvidence ? <p>{t("lessonEssayExcerpt.compareSupportingEvidence.returnToEssay")}</p> : null}
                <p>{instructions}{direction?.inline ? <>{" "}{lengthText}</> : null}</p>
                {direction && !direction.inline ? <p>{lengthText}</p> : null}
                {isExplainPositionChoice ? <p>{t(`${translationKey}.keepGuidance`)}</p> : null}
                {isFindEvidence ? (
                  <>
                    <p>{t("lessonAuthorResponse.findEvidence.examplesIntro")}</p>
                    <ul className="list-disc space-y-1 ps-6">
                      {authorEvidenceExamples.map((example) => (
                        <li key={example}>{example}</li>
                      ))}
                    </ul>
                  </>
                ) : null}
                {frameKeys.length > 0 ? (
                  <EnglishReadingSentenceFrames
                    label={isExplainPositionChoice ? t(`${translationKey}.startersLabel`) : undefined}
                    frames={frameKeys.map((frame) => t(`${translationKey}.frames.${frame}`))}
                  />
                ) : null}
                {isIdentifyImprovement ? (
                  <p className="text-base">
                    <strong>{t("lessonOptionalSentenceStarter")}</strong>{" "}{t(`${translationKey}.sentenceStarter`)}
                  </p>
                ) : null}
              </div>
              {isSupportingEvidence ? null : label}
              {topic === "evidence" ? (
                <EvidenceTip />
              ) : (
                <EnglishReadingWritingTip label={t("lessonWritingTip")}>
                  <p>{t(responseCopyKey("tip"))}</p>
                </EnglishReadingWritingTip>
              )}
            </div>
            <EnglishReadingWritingInput
              id={inputId}
              shortResponse={frameKeys.length > 0 || isIdentifyImprovement}
              name={id}
              required
              aria-describedby={instructionsId}
              placeholder={t(frameKeys.length > 0 || isIdentifyImprovement ? "lessonAuthorResponse.writePlaceholder" : "lessonEssayExcerpt.placeholder")}
              value={answer(valueKey)}
              onChange={(event) => persistAnswer(valueKey, event.target.value)}
            />
            {isIdentifyImprovement ? (
              <div className="space-y-2 rounded-2xl bg-[#EDF4FC] p-5 text-base">
                <h3 className="font-semibold text-[#045E96]">{t(`${translationKey}.exampleLabel`)}</h3>
                <p>{t(responseCopyKey("example"))}</p>
              </div>
            ) : null}
          </div>
        );
      }
      case "compareClaims": {
        const valueKey = answerKey(id);
        return (
          <div key={id} className="space-y-5 text-[#333]">
            <h3 className="text-lg font-medium">{t("lessonCompareClaims.heading")}</h3>
            <p>{t("lessonCompareClaims.instructions")}</p>
            <EnglishReadingChoice
              name={valueKey}
              prompt={<span>{t("lessonCompareClaims.prompt")}</span>}
              options={COMPARE_CLAIMS_OPTIONS.map((option) => t(`lessonCompareClaims.options.${option}`))}
              optionLanguage={locale}
              selected={answer(valueKey)}
              onSelect={(index) => persistAnswer(valueKey, String(index))}
            />
          </div>
        );
      }
      case "examineOwnReasoning": {
        const valueKey = answerKey(id);
        return (
          <div key={id} className="space-y-5 text-[#333]">
            <p>{t("lessonExamineOwnReasoning.instructions")}</p>
            <EnglishReadingChoice
              name={valueKey}
              prompt={<span>{t("lessonExamineOwnReasoning.prompt")}</span>}
              options={EXAMINE_OWN_REASONING_OPTIONS.map((option) => t(`lessonExamineOwnReasoning.options.${option}`))}
              optionLanguage={locale}
              selected={answer(valueKey)}
              onSelect={(index) => persistAnswer(valueKey, String(index))}
            />
          </div>
        );
      }
      case "compareExamples":
        return (
          <EnglishReadingEvidenceComparison
            key={id}
            name={id}
            valueFor={(key) => answer(answerKey(`${id}.${key}`))}
            onChange={(key, value) => persistAnswer(answerKey(`${id}.${key}`), value)}
          />
        );
      case "comparison":
      case "comparisonRow": {
        const originalEssay = showComparison ? null : (
          <details className="rounded-xl bg-[#F2F7FC] p-4">
            <summary className="cursor-pointer font-semibold text-[#045E96]">{t("lessonOriginalEssay")}</summary>
            <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6">{answer(answerKey("initialEssay")) || t("lessonOriginalEssayEmpty")}</p>
          </details>
        );
        if (activity.kind === "comparison") {
          return (
            <div key={id} className="space-y-5">
              <p lang="en" className="leading-7">{activity.prompt}</p>
              {originalEssay}
              {field(id, t("lessonWritingResponseLabel"), { rows: 12 })}
            </div>
          );
        }
        const rowKeys = ["lessonComparisonExampleRow", "lessonComparisonIdeaRow", "lessonComparisonReasoningRow"];
        return (
          <div key={id} className="space-y-5">
            <h3 className="font-semibold text-[#045E96]">{t(rowKeys[activity.rowIndex])}</h3>
            {originalEssay}
            {field(`${id}.mine`, t("lessonYourEssayColumn"), { rows: 3 })}
            {field(`${id}.author`, t("lessonAuthorsPassageColumn"), { rows: 3 })}
          </div>
        );
      }
      case "returnToOriginalPosition": {
        const valueKey = answerKey(id);
        return (
          <>
            <p>
              {t.rich("lessonReturnToOriginalPosition.intro", {
                statement: lesson.pathB?.initial ?? "",
                quote: (text) => <span lang="en">{text}</span>,
              })}
            </p>
            <EnglishReadingChoice
              name={valueKey}
              prompt={<span>{t("lessonReturnToOriginalPosition.question")}</span>}
              options={ORIGINAL_POSITION_OPTIONS.map((option) => t(`lessonReturnToOriginalPosition.options.${option}`))}
              optionLanguage={locale}
              selected={answer(valueKey)}
              onSelect={(index) => persistAnswer(valueKey, String(index))}
            />
          </>
        );
      }
      case "reflection": {
        const original = answer(answerKey(activePath === "B" ? "initialEssay" : "firstIdea"));
        return activity.activity ? (
          <EnglishReadingReflection
            key={id}
            activity={activity.activity}
            headingRef={stepHeadingRef}
            original={original}
            value={answer(answerKey(id))}
            onChange={(value) => persistAnswer(answerKey(id), value)}
          />
        ) : (
          <div key={id} className="space-y-5">
            {original ? <p className="whitespace-pre-wrap break-words leading-7">{t(activePath === "B" ? "lessonOriginalEssay" : "lessonYourFirstIdea")}: <span className="italic">{original}</span></p> : null}
            <p lang="en" className="leading-7">{lesson.reflection}</p>
            {field(id, t("lessonReflectionResponseLabel"), { sentenceRange: lesson.reflectionSentenceRange })}
          </div>
        );
      }
      case "selfAssessment":
        return (
          <EnglishReadingSelfAssessment
            key={id}
            headingRef={stepHeadingRef}
            goals={activity.goals.map(({ id: goalId, label }) => ({ id: goalId, label: lessonText(label) }))}
            getChoice={(goal) => answer(answerKey(`${id}.${goal}`))}
            onChoose={(goal, choice) => persistAnswer(answerKey(`${id}.${goal}`), choice)}
          />
        );
      case "selfAssessmentCheckbox": {
        const goalKeys = ["lessonSelfAssessmentOne", "lessonSelfAssessmentTwo", "lessonSelfAssessmentThree"];
        const key = answerKey(id);
        return (
          <fieldset key={key} className="rounded-xl bg-[#F2F7FC] p-5">
            <legend className="px-1 font-semibold text-[#045E96]">{t("lessonSelfAssessment")}</legend>
            <label className="flex min-h-11 cursor-pointer items-center gap-3">
              <input type="checkbox" checked={answer(key) === "true"} onChange={(event) => persistAnswer(key, String(event.target.checked))} className="size-5 shrink-0 accent-[#045E96]" />
              {t(goalKeys[activity.goalIndex])}
            </label>
          </fieldset>
        );
      }
    }
  };
  const questionContent = !showCover && activeQuestion && !showStepLeadIn && !showWordBank && !showLessonCompletion
    ? renderActivity(activeQuestion)
    : null;

  const stepLength = currentStep === 2 ? READING_SCREENS.length : questions.filter(({ step }) => step === currentStep).length;
  const stepPosition = showCover || showStepLeadIn ? 0 : (currentStep === 2 ? READING_SCREENS.indexOf(readingScreen) : questionIndex) + 1;
  const stepProgress = stepLength > 0 ? Math.min(stepPosition / stepLength, 1) : 0;
  const stepProgressId = `${idPrefix}-step-progress`;

  const renderConnector = (from: number, half: 0 | 1) => {
    if (from < 1 || from >= READING_STEPS.length) {
      return <span aria-hidden className="h-1 flex-1" />;
    }
    const targetIndex = getStepEntryIndex(from + 1);
    const trackColor = targetIndex >= 0 && targetIndex <= furthestQuestionIndex ? "bg-[#EDF4FC]" : "bg-[#E5E7EB]";
    const fill = Math.max(0, Math.min(1, stepProgress * 2 - half));
    return (
      <span aria-hidden className={`h-1 flex-1 ${trackColor}`}>
        {from === currentStep ? (
          <span
            className="block h-full bg-[#045E96] motion-safe:transition-[width] motion-safe:duration-200"
            style={{ width: `${fill * 100}%` }}
          />
        ) : null}
      </span>
    );
  };
  return (
    <div data-fullscreen-lesson className={`relative flex min-h-dvh w-full bg-gradient-to-br from-[#F2F7FC] to-[#E3EEF5] font-app-body ${!showCover && showSplitPane ? "lg:h-dvh lg:min-h-[34rem]" : ""} ${showCover || choosingPath || showCenteredIntro ? "px-4 py-4 sm:px-6 xl:px-10 xl:py-10 [@media(max-height:900px)]:py-3" : "p-4 sm:p-6 xl:p-10"} ${showLessonCompletion ? styles.lessonCompletionPage : ""}`}>
      <div className={`mx-auto flex w-full max-w-[120rem] flex-col ${showCover || choosingPath || showCenteredIntro ? "gap-4 xl:gap-6 [@media(max-height:900px)]:gap-3" : "gap-4"}`}>
        <header className="flex shrink-0 flex-col gap-5 rounded-2xl bg-white px-4 py-4 shadow-[0_2px_3px_rgba(0,0,0,0.06)] sm:px-6 lg:flex-row lg:items-center lg:justify-between xl:px-8 xl:py-6 [@media(max-height:900px)]:gap-3 [@media(max-height:900px)]:py-2.5">
          <div className="min-w-0 xl:w-[22rem]">
            <p className="text-base text-[#333]/60">{t("lessonNumber", { number: lesson.number })}</p>
            <h1 className="mt-1 break-words text-xl font-medium text-[#333] sm:text-2xl">{lessonTitle}</h1>
          </div>
          <nav aria-label={t("lessonStepsLabel")} className="relative w-full min-w-0 overflow-x-auto lg:w-[53%] lg:shrink-0">
            <ol className="flex min-w-[44rem] items-start lg:min-w-0">
              {READING_STEPS.map((stepKey, index) => {
                const stepNumber = index + 1;
                const firstQuestionInStep = getStepEntryIndex(stepNumber);
                const stepLocked = firstQuestionInStep < 0 || firstQuestionInStep > lastNavigableQuestionIndex;
                const isCurrent = currentStep === stepNumber;
                const circleColor = isCurrent ? "bg-[#045E96] text-[#EDF4FC]"
                  : stepLocked || firstQuestionInStep > furthestQuestionIndex ? "bg-[#E5E7EB] text-[#333]/60"
                    : "bg-[#EDF4FC] text-[#045E96]";
                const circleClass = `grid size-10 shrink-0 place-items-center rounded-full text-xl font-semibold ${circleColor}`;
                const stepTitle = choosingPath ? t(`readingStepLabels.${stepKey}`) : getStepTitle(stepNumber);
                return (
                  <li key={stepKey} className="flex min-w-0 flex-1 flex-col items-center text-center">
                    <div className="flex w-full items-center">
                      {renderConnector(stepNumber - 1, 1)}
                      {currentStep > 0 && !showCover ? (
                        <button
                          type="button"
                          aria-current={isCurrent ? "step" : undefined}
                          aria-label={stepTitle}
                          aria-describedby={isCurrent ? stepProgressId : undefined}
                          disabled={stepLocked}
                           onClick={() => {
                             setShowCover(true);
                             if (hasStepIntro(stepNumber)) goToStep(stepNumber, STEP_INTRO_INDEX);
                             else goToStep(stepNumber);
                           }}
                          className={`${circleClass} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#045E96] disabled:cursor-not-allowed`}
                        >
                          {stepNumber}
                        </button>
                      ) : (
                        <span aria-current={isCurrent ? "step" : undefined} className={circleClass}>{stepNumber}</span>
                      )}
                      {renderConnector(stepNumber, 0)}
                    </div>
                    <span className={`mt-2 max-w-[6.5rem] text-sm leading-5 xl:text-base ${isCurrent ? "text-[#045E96]" : "text-[#333]"}`}>{stepTitle}</span>
                    {isCurrent ? <span id={stepProgressId} className="sr-only">{t("lessonStepProgress", { progress: stepProgress })}</span> : null}
                  </li>
                );
              })}
            </ol>
          </nav>
        </header>

        {showCover ? (
          <EnglishReadingStepCover
            step={currentStep}
            path={activePath}
            title={currentStep === 0 ? t("chooseLearningPathHeading") : currentStep === 3 ? t("lessonVocabularyStepTitle") : getStepTitle(currentStep)}
            onStart={() => setShowCover(false)}
          />
        ) : (
        <div className={`flex flex-1 flex-col rounded-2xl bg-white ${choosingPath ? "px-5 py-7 sm:px-7 xl:py-14" : showLessonCompletion ? "min-h-80" : showCenteredIntro ? "min-h-0 px-4 py-7 sm:px-7 xl:py-14 [@media(max-height:900px)]:py-4" : showSplitPane || showRichInitialEssay ? "min-h-0" : "min-h-[28rem] px-4 py-7 sm:px-7 sm:py-8 lg:px-10 xl:px-12"}`}>
          {showLessonCompletion ? (
            <EnglishReadingLessonCompletion headingRef={stepHeadingRef} />
          ) : (
          <form aria-label={`${lesson.number} ${lessonTitle}`} onSubmit={(event) => event.preventDefault()} className="flex min-h-0 flex-1 flex-col">
          {showLearningTarget ? (
            <section className="mx-auto my-auto w-full max-w-[48rem] space-y-5 py-8">
              <h2 ref={stepHeadingRef} tabIndex={-1} className="text-2xl font-bold text-[#045E96] outline-offset-4 sm:text-3xl">
                {t("lessonLearningTarget")}
              </h2>
              <p lang="en" className="text-lg leading-relaxed text-[#333] sm:text-xl sm:leading-relaxed">{lesson.target}</p>
            </section>
          ) : choosingPath ? (
            <div className="mx-auto w-full max-w-[55rem] space-y-6 text-base text-[#333] sm:text-lg sm:leading-6">
              <div className="space-y-2">
                <h2 ref={stepHeadingRef} tabIndex={-1} className="font-medium outline-offset-4">{t("chooseLearningPathIntro")}</h2>
                <p>{t(pathOverviewKey ?? "chooseLearningPathOverview")}</p>
                  <p>{t("readingPathRule")}</p>
              </div>
              <section className="space-y-2"><h3 className="font-medium">{t("learningPathATitle")}</h3><p>{t("learningPathADescription")}</p></section>
              {lesson.pathB ? <section className="space-y-2"><h3 className="font-medium">{t("learningPathBTitle")}</h3><p>{t("learningPathBDescription")}</p></section> : null}
              <fieldset className="mx-auto grid w-full max-w-[41.25rem] grid-cols-2 gap-4 pt-5 sm:gap-[3.75rem] xl:pt-14">
                <legend className="sr-only">{t("lessonChoosePathLabel")}</legend>
                {(lesson.pathB ? (["A", "B"] as const) : (["A"] as const)).map((path) => {
                  const pathTitle = t(path === "A" ? "learningPathAButton" : "learningPathBButton");
                  return (
                    <label key={path} className={`relative flex min-h-14 sm:min-h-[4.0625rem] cursor-pointer items-center justify-center rounded-full border-2 px-3 py-3 text-center text-lg sm:text-xl font-medium transition focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#045E96] ${activePath === path ? "border-[#045E96] bg-[#045E96] text-white" : "border-[#BFD7EB] bg-white text-[#045E96] hover:bg-[#F2F7FC]"}`}>
                      <input type="radio" name="lesson-path" checked={activePath === path} onChange={() => setActivePath(path)} className="sr-only" />
                      <span>{pathTitle}{record.completed.includes(path) ? " ✓" : ""}</span>
                    </label>
                  );
                })}
              </fieldset>
            </div>
          ) : showScenario ? (
            <section className="mx-auto w-full max-w-[55rem] text-lg leading-6 text-[#333]">
              {questionIndex === 0 && (
                <>
                  <div className="mb-5 flex items-center justify-between gap-2 [@media(max-height:900px)]:mb-3">
                    <h2 ref={stepHeadingRef} tabIndex={-1} className="text-lg font-medium leading-6">
                      {t("lessonThinkAboutIt")}
                    </h2>
                  </div>
                  <div className="mb-6 space-y-1.5 leading-6 [@media(max-height:900px)]:mb-3 [@media(max-height:900px)]:space-y-1 [@media(max-height:900px)]:leading-snug">
                    <p lang="en">{lesson.beforeReading.intro}</p>
                    <p>{t("lessonImagineScenario")}</p>
                    <p lang="en">“<span className="italic">{lesson.beforeReading.scenario}</span>”</p>
                  </div>
                </>
              )}
              <div className="space-y-5">
                {questionIndex > 0 && renderQuestionHeading()}
                {questionContent}
              </div>
            </section>
          ) : showWordBank ? (
            <EnglishReadingWordBank entries={lesson.wordBank} headingRef={stepHeadingRef} />
          ) : showReflectionStep || showSelfAssessment ? (
            questionContent
          ) : showRichInitialEssay ? (
            questionContent
          ) : showSplitPane ? (
            <EnglishReadingSplitPane passageWidth={passageWidth} onResize={setPassageWidth} passage={(
              <EnglishReadingPassage
                key={showComparison ? "comparison" : "reading"}
                title={`${lessonTitle.replace(/\?$/, "")}: ${lesson.subtitle}`}
                paragraphs={lesson.passage}
                wordBank={lesson.wordBank}
                annotations={annotations}
                onApply={applyAnnotation}
                onRemove={removeAnnotation}
                canUndo={annotationHistory.length > 1}
                onUndo={undoAnnotation}
                onReachEnd={waitingForPassageEnd ? setPassageStatus : undefined}
                comparisonEssay={showComparison && lesson.pathB ? {
                  draft: essayDraft,
                  statement: lesson.pathB.initial,
                  examples: lesson.pathB.examples,
                } : undefined}
                essayAnnotations={essayAnnotations}
                onApplyEssay={applyEssayAnnotation}
                showEssayHint={showEssayRevisit}
              />
            )}>
              <section ref={questionPaneRef} aria-label={t("lessonQuestionPanel")} tabIndex={0} className={`${styles.scrollableLessonPanel} @container space-y-1.5 rounded-b-2xl p-5 text-lg leading-6 text-[#333] sm:p-7 lg:rounded-bl-none 2xl:p-14 2xl:ps-[4.5rem]`}>
                {showEssayRevisit ? (
                  <EnglishReadingEssayRevisit headingRef={stepHeadingRef} draft={essayDraft} />
                ) : analysisIntro ? (
                  <div className="space-y-6">
                    <h2 ref={stepHeadingRef} tabIndex={-1} className={activityHeadingClass}>
                      {showInterpretationSummary && !showComparison ? analysisIntro.subtitle : getActivityHeading()}
                    </h2>
                    <div className="space-y-4">
                      {showIntroSubtitle && (
                        <h3 className="text-lg font-medium leading-6 text-[#045E96]">{analysisIntro.subtitle}</h3>
                      )}
                      <div className="space-y-2 text-lg leading-6 text-[#333]">
                        {analysisIntro.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                      </div>
                      {showVocabularyIntro ? (
                        <div className="space-y-2 text-lg leading-6 text-[#333]">
                          <p>{t("lessonVocabularyActivityLead")}</p>
                          <ol className="list-decimal space-y-1 ps-6">
                            <li>{t("lessonVocabularyReadSentence")}</li>
                            <li>{t("lessonVocabularyLookForClues")}</li>
                            <li>{t("lessonVocabularyChooseMeaning")}</li>
                            <li>{t("lessonVocabularyReviewExplanation")}</li>
                          </ol>
                        </div>
                      ) : null}
                      {showComparison ? (
                        <p className="text-lg leading-6 text-[#333]">
                          {t.rich("lessonComparisonIntro.target", { strong: (chunks) => <strong className="font-medium">{chunks}</strong> })}
                        </p>
                      ) : null}
                    </div>
                  </div>
                ) : showPathBReflection ? (
                  <div className="space-y-6 text-lg leading-6 text-[#333]">
                    {showOriginalPositionReflection ? (
                      <h2 ref={stepHeadingRef} tabIndex={-1} className={activityHeadingClass}>
                        {t("lessonActivityTitle", { number: "8.1", title: t("lessonActivities.position") })}
                      </h2>
                    ) : null}
                    {showPositionChoiceExplanation ? renderQuestionHeading() : null}
                    {questionContent}
                  </div>
                ) : showSplitQuestionHeading ? renderQuestionHeading() : null}
                {showPathBReflection ? null : questionContent}
              </section>
            </EnglishReadingSplitPane>
          ) : (
            <div className="mx-auto w-full max-w-[74rem]">
              <div className="mb-7 flex justify-end">
                <span className="rounded-full bg-[#EDF4FC] px-3 py-1 text-sm font-medium text-[#045E96]">{t("learningPathBButton")}</span>
              </div>
              {questionContent}
            </div>
          )}

          </form>
          )}
        </div>
        )}
        {sync.error && <p role="alert" className="text-center text-red-800">{t(sync.error)}</p>}
        <footer className={`${styles.questionFooter} ${showQuestionPicker ? styles.withPicker : ""} shrink-0 ${choosingPath ? "xl:text-xl" : ""} ${showLessonCompletion ? styles.lessonCompletionFooter : ""}`}>
          <button type="button" className={`min-h-11 rounded-full bg-white px-3 py-2 font-medium text-[#045E96] hover:bg-[#F2F7FC] sm:px-10 xl:min-h-[3.0625rem] ${showCover ? "relative z-20" : ""}`}
            disabled={sync.busy || writingFeedback.submitting} onClick={exit}>
            {t(review ? "lessonReturnHome" : "lessonSaveExit")}
          </button>
          {sync.saving && <span role="status" className="sr-only">{t("readingSaving")}</span>}
          {showQuestionPicker && (
            <div className="order-last min-w-0 basis-full lg:order-none">
              <EnglishReadingQuestionPicker
                current={activeQuestionIndex}
                furthest={lastNavigableQuestionIndex}
                numbers={questionNumbers}
                markedQuestions={markedQuestions}
                onChoose={goToQuestion}
              />
            </div>
          )}
          {!showCover && (
            <div className="ms-auto flex justify-end gap-2 sm:gap-3">
              <button type="button" disabled={sync.busy} onClick={back} className="min-h-11 rounded-full border-2 border-[#BFD7EB] px-3 py-2 font-medium sm:px-4 text-[#045E96] hover:bg-[#F2F7FC] sm:w-[var(--nav-button-width)]">
                {t("lessonBack")}
              </button>
              <button type="button" onClick={showLessonCompletion ? onClose : requiresRevision ? reviseWriting : next} disabled={sync.busy || (!showLessonCompletion && (requiresRevision ? !canRevise : !canGoNext))} className="min-h-11 rounded-full bg-[#045E96] px-3 py-2 font-medium sm:px-4 text-white enabled:hover:bg-[#106FAA] disabled:cursor-not-allowed disabled:bg-[#C4C4C4] disabled:text-[#555] sm:w-[var(--nav-button-width)]">
                {t(showLessonCompletion ? "lessonReturnHome" : requiresRevision ? "lessonReviseWriting" : isLastQuestion ? "lessonFinish" : "lessonNextStep")}
              </button>
            </div>
          )}
        </footer>
        {showAnnotationDialog ? <EnglishReadingAnnotationDialog onClose={() => setShowAnnotationDialog(false)} /> : null}
        {showInitialEssayChecklist ? (
          <EnglishReadingInitialEssayChecklist
            onClose={() => setShowInitialEssayChecklist(false)}
            onSubmit={() => {
              setShowInitialEssayChecklist(false);
              advanceToNextQuestion();
            }}
          />
        ) : null}
      </div>
    </div>
  );
}
