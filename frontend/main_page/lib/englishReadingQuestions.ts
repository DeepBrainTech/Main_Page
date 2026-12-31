import { ENGLISH_READING_SELF_ASSESSMENT_CHOICES } from "@/config/english-reading-writing/selfAssessment";
import type { EnglishReadingConnectChoice, EnglishReadingLesson, EnglishReadingPath, EnglishReadingVocabularyMatching, EnglishReadingWritingResponse } from "@/types/englishReadingWriting";

export function countEnglishReadingWords(value: string): number {
  return value.trim().split(/\s+/).filter(Boolean).length;
}

export function formatEnglishReadingSelections(indices: number | Iterable<number>): string {
  return typeof indices === "number" ? String(indices) : Array.from(indices).sort((a, b) => a - b).join(",");
}

type TextCheck = { expectedAnswer: string; feedback: string };
type WordRange = readonly [min: number, max?: number];
type EvidenceMatching = NonNullable<EnglishReadingLesson["evidenceMatching"]>;
type WritingPrompt = NonNullable<EnglishReadingLesson["interpretationWritingPrompt"]>;
type Reflection = NonNullable<EnglishReadingLesson["reflectionActivity"]>;
export const COMPARE_CLAIMS_OPTIONS = ["mostlyAgrees", "partlyAgrees", "mostlyDisagrees", "unclearPosition"] as const;
export const EXAMINE_OWN_REASONING_OPTIONS = ["clear", "needsDetail", "unclear", "noExample"] as const;
export const ORIGINAL_POSITION_OPTIONS = ["changedALot", "changedALittle", "sameNewReasons", "sameNoChanges"] as const;
export const EVIDENCE_COMPARISON_ROWS = [
  { id: "example", labelKey: "lessonComparisonExampleRow" },
  { id: "claim", labelKey: "lessonComparisonIdeaRow" },
  { id: "reasoning", labelKey: "lessonComparisonReasoningRow" },
] as const;
export const EVIDENCE_COMPARISON_COLUMNS = [
  { id: "mine", labelKey: "lessonYourEssayColumn" },
  { id: "author", labelKey: "lessonAuthorsPassageColumn" },
] as const;

type Activity = { id: string; title?: string; titleWithPeriod?: boolean } & (
  | {
      kind: "choice";
      prompt: string;
      options: readonly string[];
      correctAnswer: number | readonly number[];
      requireCheck?: boolean;
      feedbackCorrect?: string;
      feedbackIncorrect?: string;
      feedbackIncorrectPrompts?: { heading: string; items: string[] };
      sentence?: string;
      intro?: EnglishReadingConnectChoice["intro"];
      scenario?: EnglishReadingConnectChoice["scenario"];
      excerpt?: EnglishReadingConnectChoice["excerpt"];
      reviewInstruction?: string;
    }
  | {
      kind: "response";
      label?: string;
      instruction?: string;
      rows?: number;
      placeholder?: string;
      sentenceRange?: string;
      check?: TextCheck;
      wordRange?: WordRange;
    }
  | { kind: "exampleResponse"; response: EnglishReadingWritingResponse; wordRange?: WordRange }
  | { kind: "highlightEvidence"; prompt?: string; sentences: readonly string[]; feedback?: string }
  | { kind: "matching"; exercise: EnglishReadingVocabularyMatching; evidence?: EvidenceMatching }
  | { kind: "interpretationWriting"; prompt: WritingPrompt }
  | { kind: "reflection"; activity?: Reflection }
  | { kind: "returnToOriginalPosition" }
  | { kind: "selfAssessment"; goals: Reflection["goals"] }
  | { kind: "selfAssessmentCheckbox"; goalIndex: number }
  | { kind: "initialEssay" }
  | { kind: "essayExcerpt"; topic: "argument" | "evidence" | "compareSupportingEvidence" }
  | { kind: "authorResponse"; topic: "explainChoice" | "findEvidence" | "supportingEvidence" | "explainReasoning" | "explainOwnReasoning" | "identifyImprovement" | "explainPositionChoice" }
  | { kind: "compareClaims" }
  | { kind: "examineOwnReasoning" }
  | { kind: "compareExamples" }
  | { kind: "comparisonRow"; rowIndex: number }
  | { kind: "comparison"; prompt: string }
  | { kind: "reading" }
);

export type EnglishReadingActivity = Activity & { step: number; index: number };

export function getEnglishReadingActivities(lesson: EnglishReadingLesson, path: EnglishReadingPath | null): EnglishReadingActivity[] {
  const { pathB } = lesson;
  const essayComparison = pathB?.essayComparison;
  const includeComparisonExplanations = pathB?.includeComparisonExplanations !== false;
  if (!path || (path === "B" && !pathB)) return [];

  const before = lesson.beforeReading;
  const writingPrompt = path === "A" ? lesson.interpretationWritingPrompt : undefined;
  const reflection = path === "A" ? lesson.reflectionActivity : undefined;
  const interpretation: Activity = typeof lesson.interpretation === "string"
    ? { kind: "response", id: "interpretation", instruction: lesson.interpretation, rows: 12, wordRange: [120, 180] }
    : { kind: "exampleResponse", id: "interpretation", title: lesson.interpretation.title, response: lesson.interpretation, wordRange: [2] };
  const comparisonRows = [0, 1, 2].map((rowIndex): Activity => {
    const id = `comparisonTable.${rowIndex}`;
    const authorPosition = pathB?.authorPosition;
    if (rowIndex === 2 && authorPosition) {
      return { ...authorPosition, kind: "choice", id, prompt: authorPosition.question, requireCheck: true };
    }
    const topic = essayComparison ? (["argument", "evidence"] as const)[rowIndex] : undefined;
    return topic ? { kind: "essayExcerpt", id, topic } : { kind: "comparisonRow", id, rowIndex };
  });
  const authorResponses: Activity[] = essayComparison && pathB?.authorPosition ? [
    ...(includeComparisonExplanations
      ? [{ kind: "authorResponse" as const, id: "authorPosition.explanation", topic: "explainChoice" as const }]
      : []),
    ...(pathB.authorEvidenceInteraction === "highlight" && pathB.authorEvidenceSentences?.length
      ? [{ kind: "highlightEvidence" as const, id: "authorPosition.evidence", sentences: pathB.authorEvidenceSentences }]
      : [{ kind: "authorResponse" as const, id: "authorPosition.evidence", topic: "findEvidence" as const }]),
  ] : [];

  const byStep: Activity[][] = [
    path === "A" ? [
      {
        kind: "choice", id: "beforeReadingChoice", prompt: before.question, options: before.options,
        correctAnswer: before.correctIndex, feedbackCorrect: before.correctFeedback,
        feedbackIncorrect: before.incorrectFeedback, requireCheck: true,
      },
      {
        kind: "response", id: "firstIdea", label: before.initialPrompt, placeholder: before.sentenceStarter,
        sentenceRange: before.initialSentenceRange,
      },
    ] : [{ kind: "initialEssay", id: "initialEssay" }],
    [{ kind: "reading", id: "readPassage" }],
    [
      ...lesson.vocabularyQuestions.map((item, index): Activity => ({
        ...item, kind: "choice", id: `vocabularyQuestion.${item.id ?? index}`, prompt: item.question,
        title: item.term, titleWithPeriod: true, correctAnswer: item.correctIndex, requireCheck: true,
      })),
      { kind: "matching", id: "vocabularyMatch", exercise: lesson.vocabularyMatching },
    ],
    [
      {
        ...lesson.centralIdeaQuestion, kind: "choice", id: "centralIdeaChoice",
        prompt: lesson.centralIdeaQuestion.question, correctAnswer: lesson.centralIdeaQuestion.correctIndex,
      },
      typeof lesson.centralIdea === "string"
        ? { kind: "response", id: "centralIdea", label: lesson.centralIdea, sentenceRange: lesson.centralIdeaSentenceRange, wordRange: [2] }
        : { kind: "exampleResponse", id: "centralIdea", response: lesson.centralIdea, wordRange: [2] },
    ],
    [
      ...lesson.evidencePrompts.map((item, index): Activity => {
        if (typeof item === "string") return { kind: "response", id: `evidence.${index}`, label: item, rows: 3 };
        const question = { id: `evidence.${item.id ?? index}`, title: item.title, titleWithPeriod: true };
        if (item.interaction === "highlight" && item.check) {
          return { ...question, kind: "highlightEvidence", prompt: item.prompt, sentences: [item.check.expectedAnswer], feedback: item.check.feedback };
        }
        return { ...question, kind: "response", label: item.prompt, rows: 3, check: item.check };
      }),
      lesson.evidenceMatching
        ? { kind: "matching", id: "evidenceConnection", exercise: lesson.evidenceMatching, evidence: lesson.evidenceMatching, title: lesson.evidenceMatching.title }
        : { kind: "response", id: "evidenceConnection", rows: 3, sentenceRange: "2–3" },
      ...(lesson.evidenceFollowUp ? [{
        kind: "exampleResponse" as const, id: "connect.0", response: lesson.evidenceFollowUp, title: lesson.evidenceFollowUp.title,
      }] : []),
    ],
    [
      ...lesson.connectPrompts.map((item, index): Activity => {
        const defaultIndex = lesson.evidenceFollowUp ? index + 1 : index;
        if (typeof item === "string") return { kind: "response", id: `connect.${defaultIndex}`, label: item, rows: 3 };
        if ("prompt" in item) return { kind: "response", id: `connect.${item.id}`, label: item.prompt, rows: 3 };
        return { ...item, kind: "choice", id: `connect.${item.id ?? defaultIndex}.choice`, prompt: item.question, requireCheck: true };
      }),
      ...(lesson.interpretationWritingPrompt ? [interpretation] : []),
    ],
    path === "A"
      ? [writingPrompt ? { kind: "interpretationWriting", id: "interpretationWriting", prompt: writingPrompt } : interpretation]
      : pathB ? [
          ...comparisonRows,
          ...authorResponses,
          authorResponses.length ? { kind: "compareClaims", id: "compareClaims" }
            : { kind: "comparison", id: "comparison", prompt: pathB.comparison },
          ...(pathB.compareRelationship ? [{
            kind: "exampleResponse" as const,
            id: "compareRelationship",
            title: pathB.compareRelationship.title,
            titleWithPeriod: true,
            response: pathB.compareRelationship,
            wordRange: [2] as const,
          }, {
            kind: "essayExcerpt" as const,
            id: "compareSupportingEvidence",
            topic: "compareSupportingEvidence" as const,
          }, {
            kind: "authorResponse" as const,
            id: "authorSupportingEvidence",
            topic: "supportingEvidence" as const,
          }, {
            kind: "compareExamples" as const,
            id: "compareExamples",
          }] : []),
          ...(pathB.compareReasoning ? [{
            ...pathB.compareReasoning,
            kind: "choice" as const,
            id: "compareReasoning",
            prompt: pathB.compareReasoning.question,
            requireCheck: true,
          }, ...(includeComparisonExplanations ? [{
            kind: "authorResponse" as const,
            id: "explainReasoning",
            topic: "explainReasoning" as const,
          }] : []), {
            kind: "examineOwnReasoning" as const,
            id: "examineOwnReasoning",
          }] : []),
          ...(pathB.compareReasoning && includeComparisonExplanations ? [{
            kind: "authorResponse" as const,
            id: "explainOwnReasoning",
            topic: "explainOwnReasoning" as const,
          }] : []),
          ...(pathB.compareReasoning && pathB.compareRelationship ? [{
            kind: "authorResponse" as const,
            id: "identifyImprovement",
            topic: "identifyImprovement" as const,
          }] : []),
          ...(pathB.comparisonWritingPrompt ? [{
            kind: "interpretationWriting" as const,
            id: "comparisonWriting",
            prompt: pathB.comparisonWritingPrompt,
          }] : []),
        ] : [],
    path === "B" && essayComparison
      ? [
          { kind: "returnToOriginalPosition", id: "returnToOriginalPosition" },
          { kind: "authorResponse", id: "explainPositionChoice", topic: "explainPositionChoice" },
          { kind: "selfAssessment", id: "selfAssessment", goals: essayComparison.selfAssessmentGoals },
        ]
      : [
          { kind: "reflection", id: "reflection", activity: reflection },
          ...(reflection
            ? [{ kind: "selfAssessment" as const, id: "selfAssessment", goals: reflection.goals }]
            : [0, 1, 2].map((goalIndex): Activity => ({ kind: "selfAssessmentCheckbox", id: `selfAssessment.${goalIndex}`, goalIndex }))),
        ],
  ];

  return byStep.flatMap((activities, stepIndex) =>
    activities.map((activity, index) => ({ ...activity, step: stepIndex + 1, index })),
  );
}

// Keep separate navigation and answer indices for each part of a reasoning question.
export function getReadingQuestionNumbers(questions: readonly EnglishReadingActivity[]) {
  const pairs = new Map([
    ["compareReasoning", "explainReasoning"],
    ["examineOwnReasoning", "explainOwnReasoning"],
  ]);
  let number = 0;
  const labels: string[] = [];
  for (let index = 0; index < questions.length; index++) {
    number++;
    const explanation = pairs.get(questions[index].id);
    if (explanation && questions[index + 1]?.id === explanation) {
      labels.push(`${number}A`, `${number}B`);
      index++;
    } else {
      labels.push(String(number));
    }
  }
  return labels;
}

export function isEnglishReadingActivityComplete(
  activity: EnglishReadingActivity,
  answer: (key: string) => string,
  writingComplete: boolean,
): boolean {
  const { id } = activity;
  const answered = (key: string) => answer(key).trim() !== "";
  const matches = (key: string, expected: string) => answer(key) === expected;
  const checkedCorrect = (key: string, expected: string) =>
    matches(key, expected) && matches(`${key}.checked`, expected);
  const inRange = ([min, max = Infinity]: WordRange) => {
    const count = countEnglishReadingWords(answer(id));
    return count >= min && count <= max;
  };

  switch (activity.kind) {
    case "choice": {
      const expected = formatEnglishReadingSelections(activity.correctAnswer);
      return activity.requireCheck ? checkedCorrect(id, expected) : matches(id, expected);
    }
    case "response":
      if (activity.check) return answer(id).trim() === activity.check.expectedAnswer;
      return activity.wordRange ? inRange(activity.wordRange) : answered(id);
    case "exampleResponse":
      return activity.wordRange ? inRange(activity.wordRange) : answered(id);
    case "highlightEvidence":
      return matches(id, "correct");
    case "matching":
      return activity.exercise.correctDefinitionIndices.every((index, position) =>
        checkedCorrect(`${id}.${position}`, String(index)),
      );
    case "interpretationWriting":
      return activity.prompt.feedbackEndpoint ? writingComplete : inRange(activity.prompt.wordRange);
    case "initialEssay":
      return inRange([300, 350]);
    case "essayExcerpt":
      return answered(`${id}.mine`);
    case "authorResponse":
      return answered(id);
    case "compareClaims":
      return COMPARE_CLAIMS_OPTIONS.some((_, index) => matches(id, String(index)));
    case "examineOwnReasoning":
      return EXAMINE_OWN_REASONING_OPTIONS.some((_, index) => matches(id, String(index)));
    case "compareExamples":
      return EVIDENCE_COMPARISON_ROWS.every((row) => EVIDENCE_COMPARISON_COLUMNS.every((column) => answered(`${id}.${row.id}.${column.id}`)));
    case "comparisonRow":
      return answered(`${id}.mine`) && answered(`${id}.author`);
    case "comparison":
      return inRange([150, 200]);
    case "reflection":
      return answered(id);
    case "returnToOriginalPosition":
      return ORIGINAL_POSITION_OPTIONS.some((_, index) => matches(id, String(index)));
    case "selfAssessment":
      return activity.goals.every((goal) =>
        ENGLISH_READING_SELF_ASSESSMENT_CHOICES.some((choice) => matches(`${id}.${goal.id}`, choice)),
      );
    case "selfAssessmentCheckbox":
      return matches(id, "true");
    case "reading":
      return true;
  }
}
