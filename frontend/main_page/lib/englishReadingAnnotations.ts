export type TextSpan = { start: number; end: number };
export type AnnotationTool = "highlight" | "underline" | "note";
export type PassageAnnotation = TextSpan & { tool: AnnotationTool };

export function getAnnotationSegments({ start, end }: TextSpan, annotations: readonly PassageAnnotation[]) {
  const overlaps = annotations.filter((item) => item.tool !== "note" && item.start < end && item.end > start);
  const cuts = [...new Set([start, end, ...overlaps.flatMap((item) => [
    Math.max(start, item.start),
    Math.min(end, item.end),
  ])])].sort((a, b) => a - b);
  return cuts.slice(0, -1).map((from, index) => {
    const to = cuts[index + 1];
    const marks = overlaps.filter((item) => item.start <= from && item.end >= to);
    return {
      start: from,
      end: to,
      highlighted: marks.some((item) => item.tool === "highlight"),
      underlined: marks.some((item) => item.tool === "underline"),
    };
  });
}

export function passageExcerpt(paragraphs: readonly string[], range: TextSpan): string {
  let start = 0;
  return paragraphs.flatMap((paragraph) => {
    const from = start;
    start += paragraph.length;
    if (from >= range.end || start <= range.start) return [];
    return [paragraph.slice(Math.max(0, range.start - from), range.end - from)];
  }).join("\n\n");
}

export function hasHighlightedSentence(
  passage: string,
  sentence: string,
  annotations: readonly PassageAnnotation[],
): boolean {
  const start = passage.indexOf(sentence);
  if (start === -1 || !sentence) return false;
  return getAnnotationSegments({ start, end: start + sentence.length }, annotations)
    .every((segment) => segment.highlighted);
}

function overlapsSameTool(annotation: PassageAnnotation, selection: PassageAnnotation): boolean {
  return annotation.tool === selection.tool && annotation.start < selection.end && annotation.end > selection.start;
}

export function hasOverlappingAnnotation(annotations: readonly PassageAnnotation[], selection: PassageAnnotation): boolean {
  return annotations.some((annotation) => overlapsSameTool(annotation, selection));
}

export function applyPassageAnnotation(
  annotations: readonly PassageAnnotation[],
  selection: PassageAnnotation,
): PassageAnnotation[] {
  if (selection.tool === "note" || !hasOverlappingAnnotation(annotations, selection)) {
    return [...annotations, selection];
  }

  return annotations.flatMap((annotation) => {
    if (!overlapsSameTool(annotation, selection)) return [annotation];

    const remaining: PassageAnnotation[] = [];
    if (annotation.start < selection.start) remaining.push({ ...annotation, end: selection.start });
    if (annotation.end > selection.end) remaining.push({ ...annotation, start: selection.end });
    return remaining;
  });
}
