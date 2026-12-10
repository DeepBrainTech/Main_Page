"use client";

import { useCallback, useEffect, useId, useMemo, useRef, useState, type Ref } from "react";
import { useLocale, useTranslations } from "next-intl";
import { COMPARE_CLAIMS_OPTIONS, EXAMINE_OWN_REASONING_OPTIONS, ORIGINAL_POSITION_OPTIONS, countEnglishReadingWords as countWords, formatEnglishReadingSelections, getEnglishReadingActivities, isEnglishReadingActivityComplete, type EnglishReadingActivity } from "@/lib/englishReadingQuestions";
import type { EnglishReadingLesson, EnglishReadingLessonText, EnglishReadingPath, EnglishReadingStepIntro, EnglishReadingWritingResponse } from "@/types/englishReadingWriting";
import EnglishReadingPassage from "./EnglishReadingPassage";
import { applyPassageAnnotation, hasHighlightedSentence, type PassageAnnotation } from "@/lib/englishReadingAnnotations";
import { EnglishReadingAnswerCheck, EnglishReadingCheckButton, EnglishReadingChoice, EnglishReadingResponseField } from "./EnglishReadingQuestionFields";
import EnglishReadingAnnotationDialog from "./EnglishReadingAnnotationDialog";
import EnglishReadingEvidenceComparison from "./EnglishReadingEvidenceComparison";
import EnglishReadingInitialEssay, { type InitialEssayDraft } from "./EnglishReadingInitialEssay";
import EnglishReadingPlainEssay from "./EnglishReadingPlainEssay";
import EnglishReadingEssayRevisit from "./EnglishReadingEssayRevisit";
import EnglishReadingInitialEssayChecklist from "./EnglishReadingInitialEssayChecklist";
import EnglishReadingLessonCompletion from "./EnglishReadingLessonCompletion";
import EnglishReadingQuestionPicker from "./EnglishReadingQuestionPicker";
import EnglishReadingReflection from "./EnglishReadingReflection";
import EnglishReadingSelfAssessment from "./EnglishReadingSelfAssessment";
import EnglishReadingReviewFlag from "./EnglishReadingReviewFlag";
import EnglishReadingSplitPane from "./EnglishReadingSplitPane";
import EnglishReadingVocabularyMatching from "./EnglishReadingVocabularyMatching";
import EnglishReadingWordBank from "./EnglishReadingWordBank";
import { EnglishReadingResponseLength, EnglishReadingSentenceFrames, EnglishReadingWritingInput, EnglishReadingWritingTip } from "./EnglishReadingWritingControls";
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
const allowIncompleteQuestionNavigation = process.env.learning_skip === "true";
type Props = {
  lesson: EnglishReadingLesson;
  unitTitleKey: string;
  pathOverviewKey?: string;
  initialPath: EnglishReadingPath | null;
  onPathStarted: (path: EnglishReadingPath) => void;
  onClose: () => void;
};

export default function EnglishReadingLesson({ lesson, unitTitleKey, pathOverviewKey, initialPath, onPathStarted, onClose }: Props) {
  const t = useTranslations("learning.home");
  const locale = useLocale();
  const idPrefix = useId();
  const startingPath = lesson.pathB ? initialPath : "A";
  const [activePath, setActivePath] = useState<EnglishReadingPath | null>(startingPath);
  const writingInputRef = useRef<HTMLTextAreaElement>(null);
  const [currentStep, setCurrentStep] = useState(startingPath ? 1 : 0);
  const [showLessonCompletion, setShowLessonCompletion] = useState(false);
  const [readingScreen, setReadingScreen] = useState<ReadingScreen>("wordBank");
  const [showAnnotationDialog, setShowAnnotationDialog] = useState(false);
  const [showInitialEssayChecklist, setShowInitialEssayChecklist] = useState(false);
  const [questionIndex, setQuestionIndex] = useState(0);
  const [furthestQuestionIndex, setFurthestQuestionIndex] = useState(0);
  const [annotationHistory, setAnnotationHistory] = useState<PassageAnnotation[][]>([[]]);
  const [essayAnnotations, setEssayAnnotations] = useState<PassageAnnotation[]>([]);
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
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const initialEssayDraft = useRef<InitialEssayDraft>({ text: "", content: [] });
  const [wordLimitExceeded, setWordLimitExceeded] = useState(false);
  const stepHeadingRef = useRef<HTMLHeadingElement>(null);
  const questionPaneRef = useRef<HTMLElement>(null);
  const feedbackEndpoint = activePath === "A" ? lesson.interpretationWritingPrompt?.feedbackEndpoint
    : activePath === "B" ? lesson.pathB?.comparisonWritingPrompt?.feedbackEndpoint : undefined;
  const feedbackQuestionId = activePath === "B" ? "comparisonWriting" : "interpretationWriting";
  const writingFeedback = useEnglishReadingWritingFeedback(feedbackEndpoint, locale);

  useEffect(() => {
    if (questionPaneRef.current) questionPaneRef.current.scrollTop = 0;
    stepHeadingRef.current?.focus();
  }, [activePath, currentStep, questionIndex, readingScreen, showLessonCompletion]);

  const goToStep = (step: number, index = 0, screen: ReadingScreen = "wordBank") => {
    setShowLessonCompletion(false);
    setWordLimitExceeded(false);
    setQuestionIndex(index);
    if (step === 2) setReadingScreen(screen);
    setCurrentStep(step);
  };

  const persistAnswer = (key: string, value: string) => {
    setAnswers((current) => ({ ...current, [key]: value }));
  };

  const beginSelectedPath = () => {
    if (!activePath) return;
    onPathStarted(activePath);
    goToStep(1);
  };

  const lessonTitle = t(`englishLessonTitles.${lesson.titleKey}`);
  const interpretationWritingPrompt = activePath === "A" ? lesson.interpretationWritingPrompt : undefined;
  const interpretationIntro = interpretationWritingPrompt?.intro;
  const reflectionActivity = activePath === "A" ? lesson.reflectionActivity : undefined;
  const showReflectionStep = Boolean(reflectionActivity) && currentStep === 8;
  const essayComparison = activePath === "B" ? lesson.pathB?.essayComparison : undefined;
  const showComparison = Boolean(essayComparison) && currentStep === 7;
  const hasStepIntro = (step: number) => step === 3 || step === 4 || step === 5
    || (step === 6 && Boolean(lesson.connectIdeasIntro)) || (step === 7 && (essayComparison || interpretationIntro));
  const showStepIntro = questionIndex === STEP_INTRO_INDEX;
  const showEssayRevisit = showComparison && questionIndex === ESSAY_REVISIT_INDEX;
  const showStepLeadIn = showStepIntro || showEssayRevisit;
  const showVocabularyIntro = currentStep === 3 && showStepIntro;
  const showInterpretationSummary = currentStep === 7 && showStepIntro;
  const lessonText = (text: EnglishReadingLessonText) => typeof text === "string" ? text : t(text.translationKey);
  const translateIntro = (intro: EnglishReadingStepIntro, title: string) => ({
    title,
    subtitle: lessonText(intro.heading),
    paragraphs: intro.paragraphs.map(lessonText),
  });
  const lessonIntroCopy = (content: EnglishReadingLessonText | undefined, fallbackKey: string) => {
    if (content) return [lessonText(content)];
    return t.has(fallbackKey) ? [t(fallbackKey)] : [];
  };
  const analysisIntro = !showStepIntro ? null : currentStep === 3 ? {
    title: t("lessonVocabularyStepTitle"),
    subtitle: t("lessonVocabularyHeading"),
    paragraphs: [t("lessonVocabularyIntro"), t("lessonVocabularyContext")],
  } : currentStep === 4 ? {
    title: t("lessonCentralIdeaStepTitle"),
    subtitle: t("lessonFindTheBigIdea"),
    paragraphs: [
      t("lessonCentralIdeaHint"),
      t("lessonCentralIdeaDevelopment"),
      ...lessonIntroCopy(lesson.centralIdeaTask, `lessonCentralIdeaTask.${lesson.titleKey}`),
    ],
  } : currentStep === 5 ? {
    title: t("lessonEvidenceStepTitle"),
    subtitle: t("lessonExploreTheEvidence"),
    paragraphs: [
      t("lessonEvidencePurpose"),
      ...lessonIntroCopy(lesson.evidenceContext, `lessonEvidenceContext.${lesson.titleKey}`),
      t("lessonEvidenceTask"),
    ],
  } : currentStep === 6 && lesson.connectIdeasIntro
    ? translateIntro(lesson.connectIdeasIntro, t("lessonConnectIdeasStepTitle"))
    : showComparison && essayComparison
      ? translateIntro(essayComparison.intro, t("lessonStepTitle", { step: 7, title: t("lessonCompareYourWriting") }))
    : showInterpretationSummary && interpretationIntro
      ? translateIntro(interpretationIntro, t("lessonStepTitle", { step: 7, title: t("readingStepLabels.buildYourInterpretation") }))
      : null;
  const answerKey = (key: string) => `${activePath}.${key}`;
  const answer = (key: string) => answers[key]
    ?? (key === answerKey(feedbackQuestionId) ? writingFeedback.history?.latest?.answer ?? "" : "");
  const questions = useMemo(() => getEnglishReadingActivities(lesson, activePath), [lesson, activePath]);
  const getStepEntryIndex = (step: number) => questions.findIndex((item) => item.step === step);
  const activeQuestionIndex = questions.findIndex((item) =>
    item.step === currentStep && item.index === (showStepLeadIn ? 0 : questionIndex),
  );
  const activeQuestion = questions[activeQuestionIndex];
  const showSplitQuestionHeading = currentStep !== 2 && !showStepLeadIn && Boolean(activeQuestion);
  const reviewKey = answerKey(`review.${showStepIntro ? `intro.${currentStep}` : activeQuestion?.id ?? currentStep}`);
  const questionTitle = activeQuestion?.title;
  const showVocabularyMatching = activeQuestion?.kind === "matching" && !activeQuestion.evidence;
  const isGradedWritingQuestion = activeQuestion?.kind === "interpretationWriting"
    && Boolean(activeQuestion.prompt.feedbackEndpoint) && !showStepIntro;
  const markedForReview = answer(reviewKey) === "true";
  const toggleReview = () => persistAnswer(reviewKey, String(!markedForReview));
  const reviewFlag = <EnglishReadingReviewFlag marked={markedForReview} onToggle={toggleReview} />;
  const review = { markedForReview, onToggleReview: toggleReview };
  const field = (id: string, label: string, {
    rows, placeholder, check, sentenceRange,
  }: Pick<React.ComponentProps<typeof EnglishReadingResponseField>, "rows" | "placeholder" | "check" | "sentenceRange"> = {}) => {
    const valueKey = answerKey(id);
    const checkedKey = `${valueKey}.checked`;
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
        checkedValue={answer(checkedKey)}
        onChange={(nextValue) => {
          if (check) setAnswers((current) => ({ ...current, [valueKey]: nextValue, [checkedKey]: "" }));
          else persistAnswer(valueKey, nextValue);
        }}
        onCheck={() => persistAnswer(checkedKey, value)}
        review={review}
      />
    );
  };

  const renderWritingInput = (key: string, id: string, description: string, options?: {
    label?: string;
    maxWords?: number;
    readOnly?: boolean;
    ref?: Ref<HTMLTextAreaElement>;
  }) => (
    <EnglishReadingWritingInput
      ref={options?.ref}
      id={id}
      name={key}
      readOnly={options?.readOnly}
      value={answer(answerKey(key))}
      aria-label={options?.label}
      aria-describedby={description}
      placeholder={t("lessonWritingResponsePlaceholder")}
      onChange={(event) => {
        const value = event.target.value;
        const maxWords = options?.maxWords;
        if (maxWords !== undefined) {
          const exceedsLimit = countWords(value) > maxWords;
          setWordLimitExceeded(exceedsLimit);
          if (exceedsLimit) return;
        }
        persistAnswer(answerKey(key), value);
      }}
    />
  );

  const renderWritingResponse = (key: string, response: EnglishReadingWritingResponse) => {
    const id = `${idPrefix}-${key.replace(/\./g, "-")}`;
    const value = answer(answerKey(key));
    const exampleKey = answerKey(`${key}.exampleShown`);
    const exampleShown = answer(exampleKey) === "true";
    const exampleId = `${id}-example`;
    const isFollowUp = "instructions" in response;
    const evidenceQuestionNumber = isFollowUp
      ? questions.findIndex((item) => item.id === "evidenceConnection") + 1
      : 0;
    const descriptions = [
      isFollowUp || response.statement ? `${id}-statement` : null,
      `${id}-length`,
      response.sentenceStarter ? `${id}-starter` : null,
      response.sentenceFrames?.length ? `${id}-frames` : null,
    ].filter(Boolean).join(" ");
    return (
      <div className="space-y-6 text-base leading-6 text-[#333] sm:space-y-10 lg:text-lg">
        <div className="space-y-4">
          {isFollowUp ? (
            <ol id={`${id}-statement`} className="list-decimal space-y-1 ps-5">
              <li>{t("lessonFollowUpChooseExample", { number: evidenceQuestionNumber })}</li>
              {response.instructions.map((instruction) => <li key={instruction} lang="en">{instruction}</li>)}
            </ol>
          ) : (
            <>
              <label htmlFor={id} lang="en" className="block font-medium">{response.instruction}</label>
              {response.statement ? <p id={`${id}-statement`} lang="en">{response.statement}</p> : null}
            </>
          )}
          <EnglishReadingResponseLength id={`${id}-length`} range={response.sentenceRange} />
          <EnglishReadingWritingTip tip={response.tip} />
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
          })}
          <EnglishReadingCheckButton
            ready={exampleShown || countWords(value) >= 2}
            onCheck={() => persistAnswer(exampleKey, String(!exampleShown))}
            feedback={{ id: exampleId, expanded: exampleShown }}
          />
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
      <section key="thirdReading" className="space-y-4 text-base leading-6 text-[#333] lg:text-lg">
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
      <section key="secondReading" className="space-y-4 text-base leading-6 text-[#333] lg:text-lg">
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
      <div key="firstReading" className="space-y-10 text-base leading-6 text-[#333] lg:text-lg">
        <div className="flex items-start justify-between gap-3">
          <div className="space-y-2">
            <p>{t("lessonReadingIntro")}</p>
            <p>{t("lessonReadingPurpose")}</p>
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
          reviewFlag={reviewFlag}
          draft={initialEssayDraft.current}
          onDraftChange={(draft) => {
            setEssayAnnotations((current) => current.length ? [] : current);
            initialEssayDraft.current = draft;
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
        reviewFlag={reviewFlag}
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
    const originalEssay = prompt.passageTitle ? initialEssayDraft.current.text : undefined;
    const missingEssay = originalEssay !== undefined && !originalEssay.trim();
    const readyToCheck = !missingEssay && !readOnly && !checkedAnswer && wordCount >= minWords && wordCount <= maxWords;
    const summaryClass = "cursor-pointer rounded-sm py-1 font-bold text-[#045E96] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#045E96]";
    return (
      <div key={key} className="space-y-6 text-base leading-6 text-[#333] sm:space-y-10 lg:text-lg">
        <div className="space-y-4">
          <details open>
            <summary className={summaryClass}>{t("lessonInterpretationWriting.heading")}</summary>
            <div className="mt-3 space-y-4">
              {prompt.passageTitle ? (
                <p id={`${id}-source`}>
                  {t.rich("lessonComparisonWriting.compareWithPassage", {
                    title: prompt.passageTitle,
                    em: (title) => <em lang="en">{title}</em>,
                  })}
                </p>
              ) : prompt.quote ? (
                <>
                  <p>{t("lessonInterpretationWriting.authorStates")}</p>
                  <blockquote lang="en">{prompt.quote}</blockquote>
                </>
              ) : null}
              <label htmlFor={id} lang="en" className="block font-bold">{prompt.question}</label>
              <div id={`${id}-instructions`} lang="en" className="space-y-4">
                {prompt.instructions.map((instruction) => <p key={instruction}>{instruction}</p>)}
              </div>
              <p id={`${id}-length`}>
                {t.rich("lessonInterpretationWriting.responseLength", {
                  range: prompt.wordRange.join("–"),
                  strong: (text) => <strong>{text}</strong>,
                })}
              </p>
              {prompt.passageTitle ? (
                <EnglishReadingWritingTip label={t("lessonWritingTip")}>
                  <p>{t("lessonComparisonWriting.reviewQuestions")}{" "}<span lang="en">{prompt.tip}</span></p>
                </EnglishReadingWritingTip>
              ) : <EnglishReadingWritingTip tip={prompt.tip} />}
            </div>
          </details>
          <details>
            <summary className={summaryClass}>{t("lessonInterpretationWriting.criteria")}</summary>
            <ol className="mt-3 list-decimal space-y-2 ps-5" lang="en">
              {prompt.criteria.map(({ title, description }) => (
                <li key={title}><strong>{title}:</strong>{" "}{description}</li>
              ))}
            </ol>
          </details>
          <details>
            <summary className={summaryClass}>{t("lessonInterpretationWriting.writingSupport")}</summary>
            <ul className="mt-3 list-disc space-y-2 ps-5" lang="en">
              {prompt.writingSupport.map(({ title, sentence }) => (
                <li key={title}><strong>{title}:</strong>{" "}{sentence}</li>
              ))}
            </ul>
          </details>
        </div>
        <div>
          {renderWritingInput(key, id, `${prompt.passageTitle ? `${id}-source ` : ""}${id}-instructions ${id}-length`, { maxWords, readOnly, ref: writingInputRef })}
          <div className="mt-2 flex flex-wrap justify-between gap-x-3 text-sm">
            <p role="status" className="text-[#8B2B20]">{wordLimitExceeded ? t("lessonInterpretationWriting.wordLimit", { max: maxWords }) : null}</p>
            <p className="text-[#555]">{t("lessonInterpretationWriting.wordCount", { count: wordCount, max: maxWords })}</p>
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
  const showCenteredIntro = showScenario || showWordBank || showReflectionStep || showSelfAssessment || showLessonCompletion;
  const showSplitPane = currentStep >= 2 && !showCenteredIntro;
  const renderQuestionHeading = (Heading: "h2" | "h3" = "h2") => {
    const number = activeQuestionIndex + 1;
    const localizedTitle = activeQuestion?.kind === "compareClaims" ? t("lessonCompareClaims.title")
      : activeQuestion?.kind === "interpretationWriting" ? activeQuestion.prompt.title
      : activeQuestion?.kind === "compareExamples" ? t("lessonCompareExamples.title")
      : activeQuestion?.kind === "examineOwnReasoning" ? t("lessonExamineOwnReasoning.title")
      : activeQuestion?.kind === "authorResponse" ? t(`lessonAuthorResponse.${activeQuestion.topic}.title`)
      : activeQuestion?.kind === "highlightEvidence" && !activeQuestion.prompt ? t("lessonAuthorResponse.findEvidence.title")
      : activeQuestion?.kind === "essayExcerpt" && activeQuestion.topic === "compareSupportingEvidence"
        ? t("lessonEssayExcerpt.compareSupportingEvidence.title") : null;
    const title = localizedTitle ? t("lessonAuthorResponse.heading", { number, title: localizedTitle })
      : showVocabularyMatching ? t("lessonVocabularyMatchHeading")
      : questionTitle ? t.rich(activeQuestion?.titleWithPeriod ? "lessonQuestionTitle" : "lessonQuestionTitleWithoutPeriod", {
        number,
        title: questionTitle,
        english: (chunks) => <span lang="en">{chunks}</span>,
      }) : t("lessonQuestionNumber", { number });
    return (
      <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-2">
        <Heading ref={stepHeadingRef} tabIndex={-1} className="min-w-0 break-words py-2.5 text-lg font-medium leading-snug text-[#045E96] outline-offset-4">
          {title}
        </Heading>
        {reviewFlag}
      </div>
    );
  };
  const isLastQuestion = activeQuestionIndex >= 0 && activeQuestionIndex === questions.length - 1;
  const lastNavigableQuestionIndex = allowIncompleteQuestionNavigation ? questions.length - 1 : furthestQuestionIndex;
  const writingHistory = writingFeedback.history;
  const requiresRevision = isGradedWritingQuestion && Boolean(writingHistory?.latest && !writingHistory.completed);
  const canRevise = requiresRevision && !writingFeedback.isRevising && !writingFeedback.submitting;
  const writingBlocksNext = isGradedWritingQuestion && (requiresRevision || writingFeedback.submitting);
  const canGoNext = !writingBlocksNext && (currentStep === 0
    ? activePath !== null
    : showWordBank || showStepLeadIn || Boolean(activeQuestion && isEnglishReadingActivityComplete(activeQuestion, (id) => answer(answerKey(id)), writingHistory?.completed ?? false))
      || (allowIncompleteQuestionNavigation && activeQuestionIndex >= 0 && !isLastQuestion));
  const reviseWriting = () => {
    const latest = writingHistory?.latest;
    if (!canRevise || !latest) return;
    persistAnswer(answerKey(feedbackQuestionId), latest.answer);
    writingFeedback.startRevision();
    writingInputRef.current?.focus();
  };
  const markedQuestions = new Set(questions.flatMap((item, index) =>
    answer(answerKey(`review.${item.id}`)) === "true" ? [index] : [],
  ));

  const goToQuestion = (index: number, screen: ReadingScreen = "first") => {
    if (index > lastNavigableQuestionIndex) return;
    const item = questions[index];
    if (item) goToStep(item.step, item.index, screen);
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
    if (activePath === "B" && currentStep === 1 && activeQuestion?.kind === "initialEssay") {
      setShowInitialEssayChecklist(true);
      return;
    }
    if (currentStep === 2 && readingScreen === "second") {
      const hasHighlight = annotations.some(({ tool }) => tool === "highlight");
      const hasUnderline = annotations.some(({ tool }) => tool === "underline");
      if (allowIncompleteQuestionNavigation || (hasHighlight && hasUnderline)) setReadingScreen("third");
      else setShowAnnotationDialog(true);
      return;
    }
    if (currentStep === 0) beginSelectedPath();
    else if (showWordBank) setReadingScreen("first");
    else if (currentStep === 2 && readingScreen === "first") setReadingScreen("second");
    else if (showStepIntro) goToStep(currentStep, showComparison ? ESSAY_REVISIT_INDEX : 0);
    else if (showEssayRevisit) goToStep(currentStep);
    else if (isLastQuestion) setShowLessonCompletion(true);
    else advanceToNextQuestion();
  };
  const back = () => {
    if (showLessonCompletion) setShowLessonCompletion(false);
    else if (currentStep === 2 && readingScreen === "third") setReadingScreen("second");
    else if (currentStep === 2 && readingScreen === "second") setReadingScreen("first");
    else if (currentStep === 2 && readingScreen === "first") setReadingScreen("wordBank");
    else if (showEssayRevisit) goToStep(currentStep, STEP_INTRO_INDEX);
    else if (questionIndex === 0 && hasStepIntro(currentStep)) goToStep(currentStep, showComparison ? ESSAY_REVISIT_INDEX : STEP_INTRO_INDEX);
    else if (activeQuestionIndex <= 0) onClose();
    else goToQuestion(activeQuestionIndex - 1, "third");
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
          <p lang="en" className="text-base leading-6 text-[#333] lg:text-lg">{evidenceMatching.instruction}</p>
        ) : null}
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
          review={review}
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
        const prompt = activity.reviewInstruction ? (
          <>
            <span lang="en" className="block">{activity.prompt}</span>
            <span lang="en" className="mt-2 block font-normal">{activity.reviewInstruction}</span>
          </>
        ) : activity.titleWithPeriod ? (
          <>
            {activity.sentence ? (
              <span className="mb-3 block">
                {t("lessonVocabularyReadContext")}
                <span lang="en" className="block">{activity.sentence}</span>
              </span>
            ) : null}
            <span lang="en" className="block">{activity.prompt}</span>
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
            largeOptions={Boolean(activity.reviewInstruction)}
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
            review={review}
          />
        );
        if (!activity.intro && !activity.scenario && !activity.excerpt && !activity.reviewInstruction) return choice;

        return (
          <div key={id} className="space-y-6">
            {activity.intro ? (
              <div lang="en" className="space-y-3 text-base leading-6 text-[#333]">
                <h3 className="font-medium">{activity.intro.heading}</h3>
                <p>{activity.intro.text}</p>
              </div>
            ) : null}
            {activity.reviewInstruction ? (
              <div className="space-y-3 text-base leading-6 text-[#333]">
                <h3 className="font-medium">{t("lessonAuthorPosition.heading")}</h3>
                <p>{t("lessonAuthorPosition.instructions")}</p>
              </div>
            ) : null}
            {activity.scenario ? (
              <div lang="en" className="space-y-4 text-base leading-6 text-[#333]">
                {activity.scenario.intro ? <p>{activity.scenario.intro}</p> : null}
                {activity.scenario.statements.map(({ speaker, quote }) => (
                  <div key={speaker} className="space-y-1">
                    <p className="font-semibold">{speaker}</p>
                    <blockquote>{quote}</blockquote>
                  </div>
                ))}
              </div>
            ) : null}
            {activity.excerpt ? (
              <div className="space-y-3 text-base leading-6 text-[#333]">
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
              review={review}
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
        const sentenceRange = isExplainReasoning ? lesson.pathB?.reasoningExplanationSentenceRange ?? "2–3"
          : isIdentifyImprovement || isExplainPositionChoice ? "2–3"
          : isExplainOwnReasoning || topic === "explainChoice" ? "1–2" : undefined;
        const frameKeys = isExplainPositionChoice ? ["before", "after", "example"]
          : isExplainOwnReasoning ? ["choice", "example", "connection"]
          : isExplainReasoning ? ["choice", "reasoning"]
          : topic === "explainChoice" ? ["choice", "detail", "alternative"] : [];
        const exampleQuestion = isExplainOwnReasoning
          ? questions.findIndex(({ id: questionId }) => questionId === "compareSupportingEvidence") + 1
          : undefined;
        const isSupportingEvidence = topic === "compareSupportingEvidence";
        const inputId = `${idPrefix}-comparison-${topic}`;
        const instructionsId = `${inputId}-instructions`;
        const valueKey = answerKey(isEssayExcerpt ? `${id}.mine` : id);
        const label = (
          <label htmlFor={inputId} className={isEssayExcerpt ? `block font-medium ${isSupportingEvidence ? "" : "pt-2"}` : "sr-only"}>
            {t(isSupportingEvidence ? "lessonEssayExcerpt.compareSupportingEvidence.prompt"
              : isEssayExcerpt ? `${translationKey}.title` : "lessonWritingResponseLabel")}
          </label>
        );
        return (
          <div key={id} className="space-y-8 text-base leading-6 text-[#333] lg:text-lg 2xl:space-y-10">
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
                <p>{t(`${translationKey}.instructions`)}</p>
                {isExplainPositionChoice ? <p>{t(`${translationKey}.keepGuidance`)}</p> : null}
                {sentenceRange ? <EnglishReadingResponseLength range={sentenceRange} /> : null}
                {topic === "evidence" ? <p>{t("lessonEssayExcerpt.evidence.fallback")}</p> : null}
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
              <EnglishReadingWritingTip label={t("lessonWritingTip")}>
                <p>{t(responseCopyKey("tip"), exampleQuestion === undefined ? undefined : { exampleQuestion })}</p>
              </EnglishReadingWritingTip>
            </div>
            <EnglishReadingWritingInput
              id={inputId}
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
              prompt={<span>{t("lessonReturnToOriginalPosition.question", { number: activeQuestionIndex + 1 })}</span>}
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
  const questionContent = activeQuestion && !showStepLeadIn && !showWordBank && !showLessonCompletion
    ? renderActivity(activeQuestion)
    : null;

  const stepLength = currentStep === 2 ? READING_SCREENS.length : questions.filter(({ step }) => step === currentStep).length;
  const stepPosition = showStepLeadIn ? 0 : (currentStep === 2 ? READING_SCREENS.indexOf(readingScreen) : questionIndex) + 1;
  const stepProgress = stepLength > 0 ? Math.min(stepPosition / stepLength, 1) : 0;
  const stepProgressId = `${idPrefix}-step-progress`;

  const renderConnector = (from: number, half: 0 | 1) => {
    if (from < 1 || from >= READING_STEPS.length) {
      return <span aria-hidden className="h-1 flex-1" />;
    }
    const targetIndex = getStepEntryIndex(from + 1);
    const trackColor = targetIndex >= 0 && targetIndex <= lastNavigableQuestionIndex ? "bg-[#EDF4FC]" : "bg-[#E5E7EB]";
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
    <div className={`flex min-h-dvh w-full bg-gradient-to-br from-[#F2F7FC] to-[#E3EEF5] font-app-body ${showSplitPane ? "lg:h-dvh lg:min-h-[34rem]" : ""} ${showCenteredIntro ? "px-4 py-4 sm:px-6 xl:px-10 xl:py-10 [@media(max-height:900px)]:py-3" : "p-4 sm:p-6 xl:p-10"} ${showLessonCompletion ? styles.lessonCompletionPage : ""}`}>
      <div className={`mx-auto flex w-full max-w-[120rem] flex-col ${showCenteredIntro ? "gap-4 xl:gap-6 [@media(max-height:900px)]:gap-3" : "gap-4"}`}>
        <header className="flex shrink-0 flex-col gap-5 rounded-2xl bg-white px-4 py-4 shadow-[0_2px_3px_rgba(0,0,0,0.06)] sm:px-6 lg:flex-row lg:items-center lg:justify-between xl:px-8 xl:py-6 [@media(max-height:900px)]:gap-3 [@media(max-height:900px)]:py-2.5">
          <div className="min-w-0 xl:w-[22rem]">
            <p className="text-base text-[#333]/60">{t("lessonNumber", { number: lesson.number })} · {t(unitTitleKey)}</p>
            <h1 className="mt-1 break-words text-xl font-medium text-[#333] sm:text-2xl">{lessonTitle}</h1>
            {currentStep === 0 && activePath ? (
              <p className="mt-1 text-sm text-[#555]">
                {t("lessonDuration", { duration: activePath === "B" ? lesson.pathB?.duration ?? lesson.durationA : lesson.durationA })}
              </p>
            ) : null}
          </div>
          <nav aria-label={t("lessonStepsLabel")} className="relative w-full min-w-0 overflow-x-auto lg:w-[53%] lg:shrink-0">
            <ol className="flex min-w-[44rem] items-start lg:min-w-0">
              {READING_STEPS.map((stepKey, index) => {
                const stepNumber = index + 1;
                const firstQuestionInStep = getStepEntryIndex(stepNumber);
                const stepLocked = firstQuestionInStep < 0 || firstQuestionInStep > lastNavigableQuestionIndex;
                const isCurrent = currentStep === stepNumber;
                const circleColor = isCurrent ? "bg-[#045E96] text-[#EDF4FC]"
                  : stepLocked && !(currentStep === 0 && stepNumber === 1) ? "bg-[#E5E7EB] text-[#333]/60"
                    : "bg-[#EDF4FC] text-[#045E96]";
                const circleClass = `grid size-10 shrink-0 place-items-center rounded-full text-xl font-semibold ${circleColor}`;
                const stepTitle = currentStep === 0 ? t(`readingStepLabels.${stepKey}`) : getStepTitle(stepNumber);
                return (
                  <li key={stepKey} className="flex min-w-0 flex-1 flex-col items-center text-center">
                    <div className="flex w-full items-center">
                      {renderConnector(stepNumber - 1, 1)}
                      {currentStep > 0 ? (
                        <button
                          type="button"
                          aria-current={isCurrent ? "step" : undefined}
                          aria-label={stepTitle}
                          aria-describedby={isCurrent ? stepProgressId : undefined}
                          disabled={stepLocked}
                           onClick={() => {
                             if (hasStepIntro(stepNumber)) goToStep(stepNumber, STEP_INTRO_INDEX);
                             else goToQuestion(firstQuestionInStep, "wordBank");
                           }}
                          className={`${circleClass} focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#045E96] disabled:cursor-not-allowed`}
                        >
                          {stepNumber}
                        </button>
                      ) : (
                        <span className={circleClass}>{stepNumber}</span>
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

        <main className={`flex flex-1 flex-col rounded-2xl bg-white ${showLessonCompletion ? "min-h-80" : showCenteredIntro ? "min-h-0 px-4 py-7 sm:px-7 xl:py-14 [@media(max-height:900px)]:py-4" : showSplitPane ? "min-h-0" : "min-h-[28rem] px-4 py-7 sm:px-7 sm:py-8 lg:px-10 xl:px-12"}`}>
          {showLessonCompletion ? (
            <EnglishReadingLessonCompletion headingRef={stepHeadingRef} />
          ) : (
          <form aria-label={`${lesson.number} ${lessonTitle}`} onSubmit={(event) => event.preventDefault()} className="flex min-h-0 flex-1 flex-col">
          {currentStep === 0 ? (
            <div className="mx-auto w-full max-w-[55rem] space-y-6 text-base leading-7 text-[#333] sm:text-lg">
              <div className="space-y-2"><h2 ref={stepHeadingRef} tabIndex={-1} className="text-xl font-bold text-[#045E96] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#045E96] sm:text-2xl">{t("chooseLearningPathHeading")}</h2><p className="font-medium">{t("chooseLearningPathIntro")}</p><p>{t(pathOverviewKey ?? "chooseLearningPathOverview")}</p></div>
              <section className="space-y-2"><h3 className="font-semibold">{t("learningPathATitle")}</h3><p>{t("learningPathADescription")}</p></section>
              {lesson.pathB ? <section className="space-y-2"><h3 className="font-semibold">{t("learningPathBTitle")}</h3><p>{t("learningPathBDescription")}</p></section> : null}
              <fieldset className="grid grid-cols-1 gap-4 pt-3 sm:grid-cols-2">
                <legend className="mb-3 font-semibold sm:col-span-2">{t("lessonChoosePathLabel")}</legend>
                {(lesson.pathB ? (["A", "B"] as const) : (["A"] as const)).map((path) => {
                  const pathTitle = t(path === "A" ? "learningPathAButton" : "learningPathBButton");
                  return (
                    <label key={path} className={`relative flex min-h-14 cursor-pointer items-center justify-center rounded-full border-2 px-5 py-3 text-center text-lg font-medium transition focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#045E96] ${activePath === path ? "border-[#045E96] bg-[#045E96] text-white" : "border-[#BFD7EB] bg-white text-[#045E96] hover:bg-[#F2F7FC]"}`}>
                      <input type="radio" name="lesson-path" checked={activePath === path} onChange={() => setActivePath(path)} className="sr-only" />
                      <span>{pathTitle}</span>
                    </label>
                  );
                })}
              </fieldset>
            </div>
          ) : showScenario ? (
            <section className="mx-auto w-full max-w-[55rem] text-[#333]">
              <h2 className="mb-5 text-xl font-bold text-[#045E96] sm:text-2xl [@media(max-height:900px)]:mb-3">
                {t("lessonBeforeReadingStepTitle")}
              </h2>
              <div className="mb-6 space-y-1.5 leading-6 [@media(max-height:900px)]:mb-3 [@media(max-height:900px)]:space-y-1 [@media(max-height:900px)]:leading-snug">
                <h3 className="mb-5 font-medium [@media(max-height:900px)]:mb-2">{t("lessonThinkAboutIt")}</h3>
                <p lang="en">{lesson.beforeReading.intro}</p>
                <p>{t("lessonImagineScenario")}</p>
                <p lang="en">“{lesson.beforeReading.scenario}”</p>
              </div>
              <div className="space-y-5">
                {renderQuestionHeading("h3")}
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
                comparisonEssay={showComparison ? initialEssayDraft.current : undefined}
                essayAnnotations={essayAnnotations}
                onApplyEssay={applyEssayAnnotation}
                showEssayHint={showEssayRevisit}
              />
            )}>
              <section ref={questionPaneRef} aria-label={t("lessonQuestionPanel")} tabIndex={0} className={`${styles.scrollableLessonPanel} space-y-5 rounded-b-2xl p-5 sm:p-7 lg:rounded-bl-none ${analysisIntro || showEssayRevisit ? "2xl:p-14" : ""} ${showEssayRevisit ? "2xl:ps-[4.5rem]" : ""}`}>
                {showEssayRevisit ? (
                   <EnglishReadingEssayRevisit headingRef={stepHeadingRef} draft={initialEssayDraft.current} />
                ) : analysisIntro ? (
                  <div className="space-y-6">
                    <h2 ref={stepHeadingRef} tabIndex={-1} className="text-2xl font-bold leading-8 text-[#045E96] outline-offset-4">
                      {analysisIntro.title}
                    </h2>
                    <div className="space-y-4">
                      <h3 className={`text-lg leading-6 text-[#045E96] ${showInterpretationSummary && !showComparison ? "font-bold" : "font-medium"}`}>{analysisIntro.subtitle}</h3>
                      <div className="space-y-2 text-base leading-6 text-[#333] lg:text-lg">
                        {analysisIntro.paragraphs.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
                      </div>
                      {showVocabularyIntro ? (
                        <div className="space-y-2 text-base leading-6 text-[#333] lg:text-lg">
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
                        <p className="text-base leading-6 text-[#333] lg:text-lg">
                          {t.rich("lessonComparisonIntro.target", { strong: (chunks) => <strong className="font-medium">{chunks}</strong> })}
                        </p>
                      ) : null}
                    </div>
                  </div>
                ) : showPathBReflection ? (
                  <div className="space-y-6 text-base leading-6 text-[#333] sm:text-lg">
                    {showOriginalPositionReflection ? (
                      <h2 ref={stepHeadingRef} tabIndex={-1} className="text-xl font-bold text-[#045E96] outline-offset-4 sm:text-2xl">
                        {t("lessonStepTitle", { step: currentStep, title: t("lessonReflectHeading") })}
                      </h2>
                    ) : null}
                    {showPositionChoiceExplanation ? renderQuestionHeading("h3") : null}
                    {questionContent}
                  </div>
                ) : showSplitQuestionHeading ? renderQuestionHeading() : null}
                {showPathBReflection ? null : questionContent}
              </section>
            </EnglishReadingSplitPane>
          ) : (
            <div className="mx-auto w-full max-w-[74rem]">
              <div className="mb-7 flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="text-sm text-[#333]/60">{t("lessonStepLabel", { step: currentStep })}</p>
                  <h2 className="mt-1 text-xl font-bold text-[#045E96] sm:text-2xl">{getStepTitle(1)}</h2>
                </div>
                <span className="rounded-full bg-[#EDF4FC] px-3 py-1 text-sm font-medium text-[#045E96]">{t("learningPathBButton")}</span>
              </div>
              {questionContent}
            </div>
          )}

          </form>
          )}
        </main>
        <footer className={`${styles.questionFooter} shrink-0 ${showLessonCompletion ? styles.lessonCompletionFooter : ""}`}>
          {activeQuestionIndex >= 0 && !showWordBank && !showStepLeadIn && !showReflectionStep && !showLessonCompletion ? (
            <div className={styles.questionPicker}>
              <EnglishReadingQuestionPicker current={activeQuestionIndex} furthest={lastNavigableQuestionIndex} total={questions.length} markedQuestions={markedQuestions} onChoose={goToQuestion} />
            </div>
          ) : null}
          <div className={`${styles.footerControls} flex flex-wrap justify-end gap-3`}>
            <button type="button" onClick={back} className="min-h-11 rounded-full border-2 border-[#BFD7EB] px-7 py-2 font-medium text-[#045E96] hover:bg-[#F2F7FC] sm:min-w-[var(--nav-button-width)]">
              {t("lessonBack")}
            </button>
            <button type="button" onClick={showLessonCompletion ? onClose : requiresRevision ? reviseWriting : next} disabled={!showLessonCompletion && (requiresRevision ? !canRevise : !canGoNext)} className="min-h-11 rounded-full bg-[#045E96] px-8 py-2 font-medium text-white enabled:hover:bg-[#106FAA] disabled:cursor-not-allowed disabled:bg-[#C4C4C4] disabled:text-[#555] sm:min-w-[var(--nav-button-width)]">
              {t(showLessonCompletion ? "lessonReturnHome" : requiresRevision ? "lessonReviseWriting" : isLastQuestion ? "lessonFinish" : "lessonNextStep")}
            </button>
          </div>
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
