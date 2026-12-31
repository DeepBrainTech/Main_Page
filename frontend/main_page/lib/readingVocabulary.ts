// The quoted phrase can differ from the dictionary form in the question title.
export function splitVocabularySentence(sentence: string, question: string, term?: string) {
  const target = question.match(/[“"]([^”"]+)[”"]/)?.[1] ?? term;
  if (!target) return [sentence];
  const literal = target.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const exact = sentence.split(new RegExp(`\\b(${literal})\\b`, "i"));
  if (exact.length > 1) return exact;
  return sentence.split(new RegExp(`\\b(${literal}(?:s|ed))\\b`, "i"));
}
