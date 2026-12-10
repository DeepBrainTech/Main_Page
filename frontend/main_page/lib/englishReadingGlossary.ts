import type { EnglishReadingVocabulary } from "@/types/englishReadingWriting";

export type EnglishReadingGlossaryMatch = {
  start: number;
  end: number;
  entry: EnglishReadingVocabulary;
};

const normalizeTerm = (value: string) => value.toLowerCase().replace(/’/g, "'").replace(/\s+/g, " ");

export function findEnglishReadingGlossaryMatches(
  text: string,
  entries: readonly EnglishReadingVocabulary[],
): EnglishReadingGlossaryMatch[] {
  if (!entries.length) return [];
  const byTerm = new Map(entries.flatMap((entry) =>
    [entry.term, ...(entry.aliases ?? [])].map((term) => [normalizeTerm(term), entry] as const),
  ));
  const terms = Array.from(byTerm.keys()).sort((a, b) => b.length - a.length).map((term) =>
    term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/'/g, "['’]").replace(/ /g, "\\s+"),
  );
  const pattern = new RegExp(`\\b(?:${terms.join("|")})\\b`, "gi");
  return Array.from(text.matchAll(pattern)).flatMap((match) => {
    const entry = byTerm.get(normalizeTerm(match[0]));
    if (!entry || match.index === undefined) return [];
    return [{ start: match.index, end: match.index + match[0].length, entry }];
  });
}
