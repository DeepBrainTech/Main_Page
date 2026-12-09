export type EnglishReadingPath = "A" | "B";

// Translation keys are relative to the learning.home namespace.
export type EnglishReadingLessonText = string | { translationKey: string };

export type EnglishReadingWritingPrompt = {
  intro?: EnglishReadingStepIntro;
  title?: string;
  quote?: string;
  passageTitle?: string;
  feedbackEndpoint?: string;
  question: string;
  instructions: string[];
  wordRange: readonly [number, number];
  tip: string;
  criteria: { title: string; description: string }[];
  writingSupport: { title: string; sentence: string }[];
};
export type EnglishReadingStepIntro = {
  heading: EnglishReadingLessonText;
  paragraphs: readonly EnglishReadingLessonText[];
};

export type EnglishReadingSelfAssessmentGoal = {
  id: string;
  label: EnglishReadingLessonText;
};

export type EnglishReadingVocabulary = {
  term: string;
  displayTerm?: string;
  aliases?: readonly string[];
  meaning: string;
  chinese: string;
};

export type EnglishReadingVocabularyQuestion = {
  id?: string;
  term: string;
  sentence?: string;
  question: string;
  options: string[];
  correctIndex: number;
  feedbackCorrect?: string;
  feedbackIncorrect?: string;
};

export type EnglishReadingVocabularyMatching = {
  terms: string[];
  definitions: string[];
  correctDefinitionIndices: number[];
};

type EnglishReadingResponseExample = {
  tip: string;
  example: string;
  sentenceRange: string;
  sentenceFrames?: readonly string[];
};

export type EnglishReadingWritingResponse = EnglishReadingResponseExample & (
  | { instruction: string; statement?: string; sentenceStarter?: string }
  | { title: string; instructions: string[]; sentenceStarter: string }
);

export type EnglishReadingConnectChoice = {
  id?: string;
  title?: string;
  intro?: { heading: string; text: string };
  scenario?: { intro: string; statements: Array<{ speaker: string; quote: string }> };
  excerpt?: { intro?: string; quote: string; context?: string };
  question: string;
  options: string[];
  correctAnswer: number | number[];
  feedbackCorrect: string;
  feedbackIncorrect: string;
};

export type EnglishReadingLesson = {
  number: `${number}.${number}`;
  titleKey: `${number}_${number}`;
  subtitle: string;
  target: string;
  durationA: string;
  firstReadingQuestion: string;
  secondReadingFocus: { highlight: string; underline: string };
  thirdReadingFocus: string;
  passage: string[];
  vocabulary?: readonly EnglishReadingVocabulary[];
  wordBank: readonly EnglishReadingVocabulary[];
  vocabularyQuestions: EnglishReadingVocabularyQuestion[];
  vocabularyMatching: EnglishReadingVocabularyMatching;
  beforeReading: {
    intro: string;
    scenario: string;
    question: string;
    options: string[];
    correctIndex: number;
    correctFeedback: string;
    incorrectFeedback: string;
    initialPrompt: string;
    initialSentenceRange?: string;
    sentenceStarter: string;
  };
  centralIdea: string | EnglishReadingWritingResponse;
  centralIdeaSentenceRange?: string;
  centralIdeaTask?: EnglishReadingLessonText;
  centralIdeaQuestion: EnglishReadingVocabularyQuestion & {
    feedbackCorrect: string;
    feedbackIncorrect: string;
    feedbackIncorrectPrompts?: { heading: string; items: string[] };
    requireCheck?: boolean;
  };
  evidencePrompts: Array<string | {
    id?: string;
    title: string;
    prompt: string;
    interaction?: "highlight";
    check?: { expectedAnswer: string; feedback: string };
  }>;
  evidenceContext?: EnglishReadingLessonText;
  evidenceMatching?: EnglishReadingVocabularyMatching & {
    title: string;
    instruction: string;
    columnHeadings: { terms: string; definitions: string };
    feedbackCorrect: string;
    feedbackIncorrect: string;
  };
  evidenceFollowUp?: Extract<EnglishReadingWritingResponse, { title: string }>;
  connectPrompts: Array<string | { id: string; prompt: string } | EnglishReadingConnectChoice>;
  interpretation: string | (Extract<EnglishReadingWritingResponse, { instruction: string }> & { title: string; statement: string });
  connectIdeasIntro?: EnglishReadingStepIntro;
  interpretationWritingPrompt?: EnglishReadingWritingPrompt;
  reflection: string;
  reflectionSentenceRange?: string;
  reflectionActivity?: {
    originalQuestion: string;
    tip: string;
    sentenceStarter: string;
    goals: readonly [EnglishReadingSelfAssessmentGoal, ...EnglishReadingSelfAssessmentGoal[]];
  };
  pathB?: {
    includeComparisonExplanations?: boolean;
    authorEvidenceInteraction?: "highlight";
    authorEvidenceSentences?: readonly string[];
    initialEssayIntro?: EnglishReadingStepIntro;
    authorEvidenceExamples?: readonly EnglishReadingLessonText[];
    authorResponseKey?: string;
    reasoningExplanationSentenceRange?: string;
    essayComparison?: {
      intro: EnglishReadingStepIntro;
      selfAssessmentGoals: readonly [EnglishReadingSelfAssessmentGoal, ...EnglishReadingSelfAssessmentGoal[]];
    };
    duration: string;
    initial: string;
    examples: string;
    comparison: string;
    authorPosition?: EnglishReadingConnectChoice & { reviewInstruction: string };
    compareRelationship?: Extract<EnglishReadingWritingResponse, { instruction: string }> & { title: string };
    compareReasoning?: EnglishReadingConnectChoice;
    comparisonWritingPrompt?: EnglishReadingWritingPrompt;
  };
};
