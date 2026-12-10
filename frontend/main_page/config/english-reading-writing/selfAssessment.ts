export const ENGLISH_READING_SELF_ASSESSMENT_CHOICES = ["notYet", "almost", "yes"] as const;

export type EnglishReadingSelfAssessmentChoice = (typeof ENGLISH_READING_SELF_ASSESSMENT_CHOICES)[number];
