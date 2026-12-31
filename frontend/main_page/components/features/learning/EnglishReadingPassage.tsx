"use client";

import Image from "next/image";
import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { EnglishReadingVocabulary } from "@/types/englishReadingWriting";
import { findEnglishReadingGlossaryMatches } from "@/lib/englishReadingGlossary";
import { getAnnotationSegments, hasOverlappingAnnotation, passageExcerpt, type AnnotationTool, type PassageAnnotation } from "@/lib/englishReadingAnnotations";
import EnglishReadingDefinition from "./EnglishReadingDefinition";
import { EnglishReadingEssayPreview, EnglishReadingInitialPrompt, type InitialEssayDraft } from "./EnglishReadingInitialEssay";
import EnglishReadingNotebook from "./EnglishReadingNotebook";
import styles from "./EnglishReadingWritingCourse.module.css";

type Props = {
  title: string;
  paragraphs: string[];
  wordBank: readonly EnglishReadingVocabulary[];
  annotations: PassageAnnotation[];
  onApply: (annotation: PassageAnnotation) => void;
  onRemove: (index: number) => void;
  canUndo: boolean;
  onUndo: () => void;
  onReachEnd?: (status: "fits" | "scrolled") => void;
  comparisonEssay?: { draft: InitialEssayDraft; statement: string; examples: string };
  essayAnnotations: PassageAnnotation[];
  onApplyEssay: (annotation: PassageAnnotation) => void;
  showEssayHint?: boolean;
};

const assetPath = "/learning/english-reading-writing";
type UnderlinePreview = { left: number; top: number; width: number };

function observeHintPosition(container: HTMLElement, button: HTMLElement, hint: HTMLElement) {
  const positionHint = () => {
    const containerRect = container.getBoundingClientRect();
    const buttonRect = button.getBoundingClientRect();
    const hintWidth = hint.getBoundingClientRect().width;
    const buttonCenter = buttonRect.left + buttonRect.width / 2;
    const viewportMargin = 12;
    const viewportRight = document.documentElement.clientWidth - viewportMargin;
    const left = Math.max(viewportMargin, Math.min(buttonCenter - hintWidth / 2, viewportRight - hintWidth));
    hint.style.setProperty("--passage-hint-top", `${buttonRect.bottom - containerRect.top + 10}px`);
    hint.style.setProperty("--passage-hint-left", `${left - containerRect.left}px`);
    hint.style.setProperty("--passage-hint-arrow-left", `${buttonCenter - left}px`);
  };
  positionHint();
  const observer = new ResizeObserver(positionHint);
  observer.observe(container);
  observer.observe(button);
  observer.observe(hint);
  container.addEventListener("scroll", positionHint, true);
  return () => {
    observer.disconnect();
    container.removeEventListener("scroll", positionHint, true);
  };
}

export default function EnglishReadingPassage({ title, paragraphs, wordBank, annotations, onApply, onRemove, canUndo, onUndo, onReachEnd, comparisonEssay, essayAnnotations, onApplyEssay, showEssayHint }: Props) {
  const t = useTranslations("learning.home");
  const noteHintId = useId();
  const definitionId = useId();
  const referenceId = useId();
  const tabListRef = useRef<HTMLDivElement>(null);
  const passageRef = useRef<HTMLDivElement>(null);
  const essayRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const noteButtonRef = useRef<HTMLButtonElement>(null);
  const noteHintRef = useRef<HTMLDivElement>(null);
  const essayHintAnchorRef = useRef<HTMLDivElement>(null);
  const essayTabRef = useRef<HTMLButtonElement>(null);
  const essayHintRef = useRef<HTMLDivElement>(null);
  const [activeTool, setActiveTool] = useState<AnnotationTool | null>(null);
  const [underlinePreview, setUnderlinePreview] = useState<UnderlinePreview[]>([]);
  const [noteHintDismissed, setNoteHintDismissed] = useState(false);
  const dismissNoteHint = () => {
    noteButtonRef.current?.focus({ preventScroll: true });
    setNoteHintDismissed(true);
  };
  const [status, setStatus] = useState("");
  const [definition, setDefinition] = useState<{ anchor: HTMLElement; entry: EnglishReadingVocabulary } | null>(null);
  const [referenceTab, setReferenceTab] = useState<"passage" | "essay">("passage");
  const [essayHintDismissed, setEssayHintDismissed] = useState(false);
  const hasEssayTab = comparisonEssay !== undefined;
  const showEssay = hasEssayTab && referenceTab === "essay";
  const currentAnnotations = showEssay ? essayAnnotations : annotations;
  const applyCurrentAnnotation = showEssay ? onApplyEssay : onApply;
  const essayHintAvailable = showEssayHint && !essayHintDismissed;
  const closeDefinition = useCallback(() => setDefinition(null), []);
  const fullText = paragraphs.join("");
  const glossaryByParagraph = useMemo(() => {
    const seenEntries = new Set<EnglishReadingVocabulary>();
    return paragraphs.map((paragraph) => findEnglishReadingGlossaryMatches(paragraph, wordBank).filter(({ entry }) => {
      if (seenEntries.has(entry)) return false;
      seenEntries.add(entry);
      return true;
    }));
  }, [paragraphs, wordBank]);

  useLayoutEffect(() => {
    const toolbar = toolbarRef.current;
    const button = noteButtonRef.current;
    const hint = noteHintRef.current;
    if (showEssay || noteHintDismissed || !toolbar || !button || !hint) return;

    return observeHintPosition(toolbar, button, hint);
  }, [noteHintDismissed, showEssay]);

  useLayoutEffect(() => {
    const anchor = essayHintAnchorRef.current;
    const tab = essayTabRef.current;
    const hint = essayHintRef.current;
    if (!essayHintAvailable || !anchor || !tab || !hint) return;
    return observeHintPosition(anchor, tab, hint);
  }, [essayHintAvailable]);

  useEffect(() => {
    const panel = scrollRef.current;
    const content = passageRef.current;
    if (!onReachEnd || !panel || !content) return;

    const checkEnd = () => {
      // scrollTop can be fractional even though the heights are rounded.
      const maxScroll = panel.scrollHeight - panel.clientHeight;
      if (panel.clientHeight > 0 && maxScroll - panel.scrollTop <= 1) {
        onReachEnd(maxScroll <= 1 ? "fits" : "scrolled");
      }
    };
    const observer = new ResizeObserver(checkEnd);
    observer.observe(panel);
    observer.observe(content);
    panel.addEventListener("scroll", checkEnd, { passive: true });
    return () => {
      observer.disconnect();
      panel.removeEventListener("scroll", checkEnd);
    };
  }, [onReachEnd]);

  useEffect(() => {
    const scrollArea = scrollRef.current;
    if (!scrollArea) return;

    let hideTimer: number | undefined;
    const showScrollbar = () => {
      scrollArea.dataset.scrolling = "";
      window.clearTimeout(hideTimer);
      hideTimer = window.setTimeout(() => {
        delete scrollArea.dataset.scrolling;
      }, 700);
    };

    scrollArea.addEventListener("scroll", showScrollbar, { passive: true });
    return () => {
      scrollArea.removeEventListener("scroll", showScrollbar);
      window.clearTimeout(hideTimer);
    };
  }, []);

  useEffect(() => {
    const content = showEssay ? essayRef.current : passageRef.current;
    if (!content || !activeTool || (showEssay && activeTool === "note")) return;

    let selecting = false;
    let timer: number | undefined;
    let commitFrame: number | undefined;
    const selectedRange = () => {
      const selection = window.getSelection();
      if (!selection?.rangeCount || selection.isCollapsed) return null;
      const range = selection.getRangeAt(0);
      return content.contains(range.startContainer) && content.contains(range.endContainer)
        ? range
        : null;
    };
    const updateUnderlinePreview = () => {
      if (activeTool !== "underline") return;
      const range = selectedRange();
      if (!range?.toString().trim()) {
        setUnderlinePreview((current) => current.length ? [] : current);
        return;
      }
      const origin = content.getBoundingClientRect();
      const lines = Array.from(range.getClientRects()).filter((rect) => rect.width > 0 && rect.height > 0);
      setUnderlinePreview(lines.map((rect) => ({
        left: rect.left - origin.left,
        top: rect.bottom - origin.top - 2,
        width: rect.width,
      })));
    };
    const applySelection = () => {
      const selection = window.getSelection();
      const selected = selectedRange();
      if (!selection || !selected) return;
      const text = selected.toString();
      if (!text.trim()) return;

      const prefix = document.createRange();
      prefix.selectNodeContents(content);
      prefix.setEnd(selected.startContainer, selected.startOffset);
      const start = prefix.toString().length;
      const range = { start, end: start + text.length };
      selection.removeAllRanges();
      if (activeTool === "underline") setUnderlinePreview([]);
      closeDefinition();
      const annotation = { ...range, tool: activeTool };
      const removesAnnotation = activeTool !== "note" && hasOverlappingAnnotation(currentAnnotations, annotation);
      applyCurrentAnnotation(annotation);
      setStatus(t(activeTool === "note" ? "passageNoteSaved" : removesAnnotation ? "passageAnnotationRemoved" : "passageAnnotationAdded"));
    };
    const queueSelection = () => {
      updateUnderlinePreview();
      window.clearTimeout(timer);
      if (!selecting && commitFrame === undefined) timer = window.setTimeout(applySelection, 200);
    };
    const beginSelection = () => {
      selecting = true;
      window.clearTimeout(timer);
    };
    const finishSelection = (event: PointerEvent) => {
      const wasSelecting = selecting;
      selecting = false;
      if (activeTool === "underline" && wasSelecting && event.type === "pointerup" && event.pointerType === "mouse") {
        window.clearTimeout(timer);
        commitFrame = window.requestAnimationFrame(() => {
          commitFrame = undefined;
          applySelection();
        });
      } else {
        queueSelection();
      }
    };

    content.addEventListener("pointerdown", beginSelection);
    document.addEventListener("pointerup", finishSelection);
    document.addEventListener("pointercancel", finishSelection);
    document.addEventListener("selectionchange", queueSelection);
    return () => {
      window.clearTimeout(timer);
      if (commitFrame !== undefined) window.cancelAnimationFrame(commitFrame);
      content.removeEventListener("pointerdown", beginSelection);
      document.removeEventListener("pointerup", finishSelection);
      document.removeEventListener("pointercancel", finishSelection);
      document.removeEventListener("selectionchange", queueSelection);
    };
  }, [activeTool, currentAnnotations, applyCurrentAnnotation, closeDefinition, showEssay, t]);

  const toggleTool = (tool: AnnotationTool) => {
    const next = activeTool === tool ? null : tool;
    window.getSelection()?.removeAllRanges();
    setUnderlinePreview([]);
    closeDefinition();
    setActiveTool(next);
    setStatus(next ? t("passageSelectText") : "");
  };

  const toggleDefinition = (anchor: HTMLElement, entry: EnglishReadingVocabulary) => {
    const selected = window.getSelection();
    if (selected && !selected.isCollapsed) return;
    setDefinition((current) => current?.anchor === anchor ? null : { anchor, entry });
  };

  const selectReference = (tab: "passage" | "essay") => {
    if (tab === referenceTab) return;
    window.getSelection()?.removeAllRanges();
    closeDefinition();
    setUnderlinePreview([]);
    if (tab === "essay" && activeTool === "note") {
      setActiveTool(null);
      setStatus("");
    }
    setReferenceTab(tab);
  };
  const tabs = [
    { id: "passage", label: t("passagePanelLabel") },
    { id: "essay", label: t("lessonYourEssayColumn") },
  ] as const;
  const scrollClass = `max-h-[min(55dvh,38rem)] overflow-auto px-5 pb-6 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#045E96] sm:px-7 lg:min-h-0 lg:max-h-none lg:flex-1 lg:rounded-bl-2xl ${hasEssayTab ? "h-[min(55dvh,38rem)] pt-4 lg:h-auto" : ""}`;
  const selectionClass = activeTool === "highlight" ? "selection:bg-[#FEF08A]" : activeTool === "underline" ? styles.passageUnderlineMode : "";
  const preview = activeTool === "underline" && underlinePreview.length > 0 ? (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 m-0">
      {underlinePreview.map((line, index) => (
        <span key={index} className="absolute h-px bg-[#333]" style={line} />
      ))}
    </div>
  ) : null;

  let paragraphStart = 0;
  return (
    <aside aria-label={t(hasEssayTab ? "lessonComparisonIntro.references" : "lessonReadingPassage")} className="min-w-0 border-b border-[#D7E4EE] lg:absolute lg:inset-0 lg:flex lg:flex-col lg:border-b-0">
      <div className="shrink-0">
        <div ref={toolbarRef} className={`relative flex flex-wrap items-center justify-between gap-3 px-5 sm:px-7 ${hasEssayTab ? "py-6" : "py-4"}`}>
          {hasEssayTab ? (
            <div ref={essayHintAnchorRef} className={`relative max-w-full ${styles.essayHintAnchor}`} onKeyDown={(event) => {
              if (event.key === "Escape" && essayHintAvailable) {
                setEssayHintDismissed(true);
                tabListRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
              }
            }}>
              <div
                ref={tabListRef}
                role="tablist"
                aria-label={t("lessonComparisonIntro.references")}
                className="flex max-w-full overflow-x-auto rounded-[14px] bg-[#EDF4FC]"
              >
                {tabs.map(({ id, label }) => (
                  <button
                    key={id}
                    ref={id === "essay" ? essayTabRef : undefined}
                    id={`${referenceId}-${id}`}
                    type="button"
                    role="tab"
                    aria-selected={referenceTab === id}
                    aria-describedby={id === "essay" && essayHintAvailable ? `${referenceId}-essay-hint` : undefined}
                    data-essay-tab={id === "essay" ? "" : undefined}
                    tabIndex={referenceTab === id ? 0 : -1}
                    onClick={() => selectReference(id)}
                    onKeyDown={(event) => {
                      const target = event.key === "Home" ? "passage" : event.key === "End" ? "essay"
                        : event.key === "ArrowLeft" || event.key === "ArrowRight" ? (id === "passage" ? "essay" : "passage") : null;
                      if (!target) return;
                      event.preventDefault();
                      selectReference(target);
                      tabListRef.current?.querySelector<HTMLElement>(`[id="${referenceId}-${target}"]`)?.focus();
                    }}
                    className="min-h-11 shrink-0 cursor-pointer rounded-[14px] px-5 font-medium text-[#045E96] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-current aria-selected:bg-[#045E96] aria-selected:text-white"
                  >
                    {label}
                  </button>
                ))}
              </div>
              {essayHintAvailable ? (
                <div ref={essayHintRef} className={`absolute top-[var(--passage-hint-top,100%)] left-[var(--passage-hint-left,0px)] z-20 flex w-max max-w-[calc(100vw-1.5rem)] items-center gap-2 rounded-[0.6rem] border border-[#BFD7EB] bg-[#FFF3D2] px-4 py-2 text-[#045E96] shadow-lg ${styles.essayHint}`}>
                  <span id={`${referenceId}-essay-hint`} role="tooltip">{t("lessonEssayRevisit.hint")}</span>
                  <button type="button" aria-label={t("lessonEssayRevisit.dismissHint")} className="grid size-7 shrink-0 place-items-center rounded focus-visible:outline-2 focus-visible:outline-[#045E96]" onClick={() => {
                    setEssayHintDismissed(true);
                    tabListRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.focus();
                  }}>
                    <Image src={`${assetPath}/passage-note-hint-close.svg`} alt="" width={14} height={14} />
                  </button>
                </div>
              ) : null}
            </div>
          ) : <span className="text-lg font-medium text-[#045E96]">{t("passagePanelLabel")}</span>}
          <div className="ml-auto flex flex-wrap items-center justify-end gap-2.5">
            <div role="group" aria-label={t("passageAnnotationTools")} className="flex flex-wrap rounded-[14px] bg-[#EDF4FC] text-[#045E96]">
              {(["highlight", "underline", "note"] as const).map((tool) => (
                <div key={tool} className="group" onBlur={tool === "note" ? (event) => {
                  if (!event.currentTarget.contains(event.relatedTarget)) setNoteHintDismissed(false);
                } : undefined} onKeyDown={tool === "note" ? (event) => {
                  if (event.key === "Escape" && !showEssay) dismissNoteHint();
                } : undefined}>
                  <button
                    ref={tool === "note" ? noteButtonRef : undefined}
                    type="button"
                    aria-pressed={activeTool === tool}
                    aria-disabled={tool === "note" && showEssay ? true : undefined}
                    aria-describedby={tool === "note" && !showEssay && !noteHintDismissed ? noteHintId : undefined}
                    onClick={tool === "note" && showEssay ? undefined : () => toggleTool(tool)}
                    className="inline-flex min-h-11 items-center gap-2 rounded-[14px] px-3 py-2 text-sm hover:bg-[#D9E9F8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#045E96] aria-disabled:cursor-not-allowed aria-disabled:opacity-50 aria-disabled:hover:bg-transparent aria-pressed:bg-[#045E96] aria-pressed:text-white sm:px-4 sm:text-base"
                  >
                    <span aria-hidden="true" className="size-5 shrink-0 bg-current" style={{ mask: `url('${assetPath}/passage-${tool}.svg') center / contain no-repeat` }} />
                    {t(`passageTools.${tool}`)}
                  </button>
                  {tool === "note" && !showEssay && !noteHintDismissed ? (
                    <div ref={noteHintRef} className="invisible absolute top-[var(--passage-hint-top,100%)] left-[var(--passage-hint-left,0px)] z-20 flex w-max max-w-[calc(100%_-_2.5rem)] items-center gap-2 rounded-[0.6rem] border border-[#BFD7EB] bg-[#FFF3D2] px-4 py-3 text-base leading-6 text-[#045E96] shadow-lg before:absolute before:inset-x-0 before:-top-4 before:h-4 group-focus-within:visible group-hover:visible sm:max-w-[calc(100%_-_3.5rem)]">
                      <span aria-hidden="true" className="absolute -top-1.5 left-1/2 size-3 -translate-x-1/2 rotate-45 border-t border-l border-[#BFD7EB] bg-[#FFF3D2]" />
                      <span id={noteHintId} role="tooltip">{t("passageNoteHint")}</span>
                      <button type="button" aria-label={t("passageDismissNoteHint")} className="grid size-7 shrink-0 place-items-center rounded focus-visible:outline-2 focus-visible:outline-[#045E96]" onClick={dismissNoteHint}>
                        <Image src={`${assetPath}/passage-note-hint-close.svg`} alt="" width={14} height={14} />
                      </button>
                    </div>
                  ) : null}
                </div>
              ))}
            </div>
            <EnglishReadingNotebook
              readOnly={showEssay}
              notes={annotations.flatMap((annotation, index) => annotation.tool === "note"
                ? [{ index, text: passageExcerpt(paragraphs, annotation) }]
                : [])}
              canUndo={canUndo}
              onUndo={onUndo}
              onRemove={onRemove}
            />
          </div>
        </div>
        <p role="status" className="sr-only">{status}</p>
      </div>
      <div
        ref={scrollRef}
        role={hasEssayTab ? "tabpanel" : undefined}
        aria-labelledby={hasEssayTab ? `${referenceId}-passage` : undefined}
        hidden={showEssay}
        tabIndex={showEssay ? undefined : 0}
        className={`${styles.passageScroll} ${scrollClass} space-y-6`}
      >
        <h2 lang="en" className={styles.passageTitle}>{title}</h2>
        <div ref={passageRef} lang="en" className={`${styles.passageText} relative ${selectionClass}`}>
          {paragraphs.map((paragraph, index) => {
            const start = paragraphStart;
            const end = start + paragraph.length;
            paragraphStart = end;
            const relevant = annotations.filter((item) => item.tool !== "note" && item.start < end && item.end > start);
            const glossary = glossaryByParagraph[index].map((match) => ({
              ...match,
              start: start + match.start,
              end: start + match.end,
            }));
            const edges = [start, ...glossary.flatMap((match) => [match.start, match.end]), end];
            const byStart = new Map(glossary.map((match) => [match.start, match.entry]));
            const renderAnnotations = (from: number, to: number) =>
              getAnnotationSegments({ start: from, end: to }, relevant).map(({ start, end, highlighted, underlined }) => (
                <span key={start} className={`${highlighted ? "bg-[#FEF08A]" : ""} ${underlined ? styles.passageUnderline : ""}`}>
                  {fullText.slice(start, end)}
                </span>
              ));
            return (
              <p key={index}>
                {edges.slice(0, -1).map((from, part) => {
                  const to = edges[part + 1];
                  if (from === to) return null;
                  const entry = byStart.get(from);
                  if (!entry) return <span key={from}>{renderAnnotations(from, to)}</span>;
                  return (
                    <span
                      key={from}
                      role="button"
                      tabIndex={0}
                      aria-describedby={definition?.anchor.dataset.wordOffset === String(from) ? definitionId : undefined}
                      data-word-offset={from}
                      onClick={(event) => toggleDefinition(event.currentTarget, entry)}
                      onKeyDown={(event) => {
                        if (event.key !== "Enter" && event.key !== " ") return;
                        event.preventDefault();
                        toggleDefinition(event.currentTarget, entry);
                      }}
                      className={`${styles.passageWord} cursor-pointer focus-visible:rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2478DC]`}
                    >
                      {renderAnnotations(from, to)}
                    </span>
                  );
                })}
              </p>
            );
          })}
          {!showEssay ? preview : null}
        </div>
      </div>
      {comparisonEssay ? (
        <div
          role="tabpanel"
          aria-labelledby={`${referenceId}-essay`}
          hidden={!showEssay}
          tabIndex={showEssay ? 0 : undefined}
          className={`${scrollClass} space-y-4`}
        >
          <section className="space-y-2 rounded-2xl bg-[#EDF4FC] p-5 text-base leading-6 text-[#333]">
            <h2 className="text-lg font-semibold text-[#045E96]">{t("lessonOriginalWritingPrompt")}</h2>
            <EnglishReadingInitialPrompt statement={comparisonEssay.statement} examples={comparisonEssay.examples} />
            <p>{t("initialEssay.wordCountRequirement")}</p>
          </section>
          <h2 className="text-2xl font-medium text-[#333]">{t("lessonYourEssayColumn")}</h2>
          <div className="relative">
            <EnglishReadingEssayPreview
              draft={comparisonEssay.draft}
              contentRef={essayRef}
              annotations={essayAnnotations}
              selectionClass={selectionClass}
            />
            {showEssay ? preview : null}
          </div>
        </div>
      ) : null}
      {definition ? <EnglishReadingDefinition id={definitionId} anchor={definition.anchor} entry={definition.entry} onClose={closeDefinition} /> : null}
    </aside>
  );
}
