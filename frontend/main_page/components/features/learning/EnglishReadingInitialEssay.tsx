import { activityHeadingClass } from "./englishReadingTypography";
import Image from "next/image";
import { useEffect, useId, useRef, useState, type ReactNode, type Ref, type RefObject } from "react";
import { useTranslations } from "next-intl";
import { countEnglishReadingWords } from "@/lib/englishReadingQuestions";
import { getAnnotationSegments, type PassageAnnotation } from "@/lib/englishReadingAnnotations";
import { EnglishReadingWritingTip } from "./EnglishReadingWritingControls";
import EnglishReadingSplitPane from "./EnglishReadingSplitPane";
import styles from "./EnglishReadingWritingCourse.module.css";

const essayItems = ["position", "reasoning", "examples", "conclusion"] as const;
const writingStarters = ["introduction", "reasonOne", "reasonTwo", "conclusion"] as const;
const formatActions = ["bold", "italic", "underline"] as const;
const fontSizes = { "12": "2", "16": "3", "18": "4", "24": "5" } as const;
const iconDirectory = "/learning/english-reading-writing";
const controlClass = "grid size-8 shrink-0 cursor-pointer place-items-center rounded text-[#334155] hover:bg-white focus-visible:outline-2 focus-visible:outline-[#045E96] disabled:cursor-default disabled:opacity-45 disabled:hover:bg-transparent aria-pressed:bg-white";
const essayFormattingClass = "whitespace-pre-wrap break-words [&_font[size='2']]:text-xs [&_font[size='4']]:text-lg [&_font[size='5']]:text-2xl [&_ol]:list-decimal [&_ol]:ps-6 [&_ul]:list-disc [&_ul]:ps-6 [&_ul[data-marker=dash]]:list-['–_']";

export type InitialEssayDraft = { text: string; content: Node[] };

export function EnglishReadingEssayPreview({ draft, contentRef, annotations, selectionClass = "" }: {
  draft: InitialEssayDraft;
  contentRef?: RefObject<HTMLDivElement>;
  annotations?: readonly PassageAnnotation[];
  selectionClass?: string;
}) {
  const t = useTranslations("learning.home");
  const localRef = useRef<HTMLDivElement>(null);
  const previewRef = contentRef ?? localRef;

  useEffect(() => {
    const preview = previewRef.current;
    if (!preview) return;
    preview.replaceChildren(...(draft.content.length ? draft.content.map((node) => node.cloneNode(true)) : [draft.text]));
    if (!annotations?.length) return;

    const walker = document.createTreeWalker(preview, NodeFilter.SHOW_TEXT);
    const textNodes: Text[] = [];
    for (let node = walker.nextNode(); node; node = walker.nextNode()) textNodes.push(node as Text);

    let offset = 0;
    for (const node of textNodes) {
      const start = offset;
      offset += node.length;
      if (!node.length) continue;
      const segments = getAnnotationSegments({ start, end: offset }, annotations);
      if (segments.length === 1 && !segments[0].highlighted && !segments[0].underlined) continue;
      node.replaceWith(...segments.map(({ start: from, end, highlighted, underlined }) => {
        const text = node.data.slice(from - start, end - start);
        if (!highlighted && !underlined) return text;
        const span = document.createElement("span");
        span.className = `${highlighted ? "bg-[#FEF08A]" : ""} ${underlined ? styles.passageUnderline : ""}`;
        span.textContent = text;
        return span;
      }));
    }
  }, [annotations, draft, previewRef]);

  return draft.text.trim()
    ? <div ref={previewRef} className={`text-lg leading-6 text-[#333] ${essayFormattingClass} ${selectionClass}`} />
    : <p className="text-[#555]">{t("lessonOriginalEssayEmpty")}</p>;
}

type Props = {
  headingRef: Ref<HTMLHeadingElement>;
  reviewFlag: ReactNode;
  intro?: { heading: string; paragraphs: readonly string[] };
  statement: string;
  examples: string;
  draft: InitialEssayDraft;
  onDraftChange: (draft: InitialEssayDraft) => void;
};

export function EnglishReadingInitialPrompt({ statement, examples }: Pick<Props, "statement" | "examples">) {
  const t = useTranslations("learning.home");
  return (
    <>
      <div className="space-y-2">
        <p>{t("initialEssay.prompt")}</p>
        <blockquote lang="en">“{statement}”</blockquote>
      </div>
      <p className="font-medium">{t("initialEssay.question")}</p>
      <p>{t("lessonSpecificExamples", { examples })}</p>
    </>
  );
}

export default function EnglishReadingInitialEssay({ headingRef, reviewFlag, intro, statement, examples, draft, onDraftChange }: Props) {
  const t = useTranslations("learning.home");
  const id = useId();
  const [guideWidth, setGuideWidth] = useState(51);
  const wordCount = countEnglishReadingWords(draft.text);
  const panelClass = `${styles.scrollableLessonPanel} p-5 sm:p-7 2xl:p-14`;

  return (
    <EnglishReadingSplitPane
      passageWidth={guideWidth}
      onResize={setGuideWidth}
      dividerLabel={t("initialEssay.resizePanels")}
      passage={(
        <section aria-labelledby={`${id}-guide`} tabIndex={0} className={`${panelClass} space-y-6 text-lg leading-6 text-[#333] lg:flex-1 lg:rounded-bl-2xl`}>
          <h2 id={`${id}-guide`} ref={headingRef} tabIndex={-1} className="text-xl font-bold text-[#045E96] outline-offset-4 sm:text-2xl">
            {intro?.heading ?? t("initialEssay.beforeReading")}
          </h2>
          <div className="space-y-2">
            {(intro?.paragraphs ?? [t("initialEssay.intro"), t("initialEssay.think"), t("initialEssay.compare")]).map((paragraph) =>
              <p key={paragraph}>{paragraph}</p>,
            )}
          </div>
          <div className="space-y-2">
            <h3 className="font-medium">{t("initialEssay.requirements")}</h3>
            <ol className="list-decimal ps-7 marker:font-semibold">
              {essayItems.map((item) => (
                <li key={item}>{t.rich(`initialEssay.items.${item}`, { strong: (text) => <strong className="font-semibold">{text}</strong> })}</li>
              ))}
            </ol>
          </div>
          <EnglishReadingWritingTip label={t("initialEssay.support")}>
            <h3 className="font-medium">{t("initialEssay.support")}</h3>
            <ul className="mt-2 list-disc space-y-1 ps-5">
              {writingStarters.map((item) => (
                <li key={item}>{t.rich(`initialEssay.starters.${item}`, { strong: (text) => <strong className="font-semibold">{text}</strong> })}</li>
              ))}
            </ul>
          </EnglishReadingWritingTip>
        </section>
      )}
    >
      <section aria-labelledby={`${id}-response`} tabIndex={0} className={`${panelClass} flex flex-col gap-8 rounded-b-2xl border-t border-[#D7E4EE] text-lg leading-6 text-[#333] lg:rounded-bl-none lg:border-t-0 2xl:gap-10 2xl:pt-[2.875rem] 2xl:ps-[4.5rem]`}>
        <div className="shrink-0 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-x-2">
            <h2 id={`${id}-response`} className={activityHeadingClass}>{t("lessonActivityTitle", { number: "1.1", title: t("lessonDevelopYourArgument") })}</h2>
            {reviewFlag}
          </div>
          <div id={id} className="space-y-6">
            <EnglishReadingInitialPrompt statement={statement} examples={examples} />
          </div>
        </div>
        <div className="flex flex-1 flex-col gap-2.5">
          <EssayEditor draft={draft} onDraftChange={onDraftChange} promptId={id} />
          <p className={`text-end text-base ${wordCount >= 300 && wordCount <= 350 ? "text-emerald-700" : "text-[#333]/60"}`}>
            {t("lessonWordCount", { count: wordCount })}
          </p>
        </div>
      </section>
    </EnglishReadingSplitPane>
  );
}

export function EssayEditor({ draft, onDraftChange, promptId, labelledBy, inputRef, readOnly, acceptText }: Pick<Props, "draft" | "onDraftChange"> & {
  promptId: string;
  labelledBy?: string;
  inputRef?: RefObject<HTMLDivElement>;
  readOnly?: boolean;
  acceptText?: (text: string) => boolean;
}) {
  const t = useTranslations("learning.home");
  const localRef = useRef<HTMLDivElement>(null);
  const editorRef = inputRef ?? localRef;
  const selectionRef = useRef<Range | null>(null);
  const initialDraft = useRef(draft);
  const [toolbar, setToolbar] = useState({ bold: false, italic: false, underline: false, undo: false, redo: false });
  const [fontSize, setFontSize] = useState("16");
  const placeholder = t("initialEssay.placeholder");

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const { content, text } = initialDraft.current;
    editor.replaceChildren(...(content.length ? content.map((node) => node.cloneNode(true)) : [text]));

    const readSelection = () => {
      const selection = window.getSelection();
      if (!selection?.rangeCount || !editor.contains(selection.anchorNode) || !editor.contains(selection.focusNode)) return;
      selectionRef.current = selection.getRangeAt(0).cloneRange();
      setToolbar({
        bold: document.queryCommandState("bold"),
        italic: document.queryCommandState("italic"),
        underline: document.queryCommandState("underline"),
        undo: document.queryCommandEnabled("undo"),
        redo: document.queryCommandEnabled("redo"),
      });
      const size = Object.entries(fontSizes).find(([, commandSize]) => commandSize === document.queryCommandValue("fontSize"));
      setFontSize(size?.[0] ?? "16");
    };
    document.addEventListener("selectionchange", readSelection);
    editor.addEventListener("input", readSelection);
    return () => {
      document.removeEventListener("selectionchange", readSelection);
      editor.removeEventListener("input", readSelection);
    };
  }, [editorRef]);

  const saveDraft = (editor: HTMLDivElement) => {
    if (readOnly) return;
    if (acceptText && !acceptText(editor.innerText)) {
      editor.replaceChildren(...(draft.content.length ? draft.content.map(node => node.cloneNode(true)) : [draft.text]));
      window.getSelection()?.collapse(editor, editor.childNodes.length);
      return;
    }
    onDraftChange({
      text: editor.innerText,
      content: Array.from(editor.childNodes, (node) => node.cloneNode(true)),
    });
  };

  const edit = (command: string, value?: string) => {
    const editor = editorRef.current;
    if (!editor) return;
    const range = selectionRef.current;
    editor.focus();
    if (range && editor.contains(range.commonAncestorContainer)) {
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
    // The browser editing command preserves native selection and undo history.
    document.execCommand(command, false, value);
    saveDraft(editor);
  };

  const list = (marker: "bullet" | "dash") => {
    const currentList = () => {
      const node = window.getSelection()?.anchorNode;
      const element = node instanceof Element ? node : node?.parentElement;
      const nearestList = element?.closest<HTMLUListElement>("ul");
      return nearestList && editorRef.current?.contains(nearestList) ? nearestList : null;
    };
    const previous = currentList();
    if (!previous || (previous.dataset.marker ?? "bullet") === marker) edit("insertUnorderedList");
    const next = currentList();
    if (next && next.dataset.marker !== marker) {
      next.dataset.marker = marker;
      if (editorRef.current) saveDraft(editorRef.current);
    }
  };

  const button = (icon: string, action: () => void, options?: { pressed?: boolean; disabled?: boolean }) => (
    <button
      key={icon}
      type="button"
      aria-label={t(`initialEssay.toolbar.${icon}`)}
      title={t(`initialEssay.toolbar.${icon}`)}
      aria-pressed={options?.pressed}
      disabled={readOnly || options?.disabled}
      className={controlClass}
      onMouseDown={(event) => event.preventDefault()}
      onClick={action}
    >
      <Image src={`${iconDirectory}/essay-${icon}.svg`} alt="" width={20} height={20} />
    </button>
  );

  return (
    <div className="flex min-h-[23rem] flex-1 flex-col rounded-3xl border-2 border-[#BFD7EB] text-base focus-within:border-[#045E96] 2xl:min-h-[26.375rem]">
      <div role="group" aria-label={t("initialEssay.toolbar.label")} className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-t-[1.375rem] bg-[#EDF4FC] px-3 py-2.5 sm:px-5">
        <div className="relative text-[#334155]">
          <select
            aria-label={t("initialEssay.toolbar.size")}
            className="h-8 cursor-pointer appearance-none rounded pe-5 focus-visible:outline-2 focus-visible:outline-[#045E96]"
            value={fontSize}
            disabled={readOnly}
            onChange={(event) => {
              const size = event.target.value as keyof typeof fontSizes;
              setFontSize(size);
              edit("fontSize", fontSizes[size]);
            }}
          >
            {Object.keys(fontSizes).map((size) => <option key={size}>{size}</option>)}
          </select>
          <Image src={`${iconDirectory}/essay-size.svg`} alt="" width={16} height={16} className="pointer-events-none absolute end-0 top-1/2 -translate-y-1/2" />
        </div>
        <div className="flex items-center gap-1">
          {formatActions.map((action) => button(action, () => edit(action), { pressed: toolbar[action] }))}
        </div>
        <div className="flex items-center gap-1 border-s border-[#333]/25 ps-2">
          {button("bullets", () => list("bullet"))}
          {button("list", () => list("dash"))}
          {button("numbers", () => edit("insertOrderedList"))}
        </div>
        <div className="ms-auto flex items-center gap-1">
          {button("undo", () => edit("undo"), { disabled: !toolbar.undo })}
          {button("redo", () => edit("redo"), { disabled: !toolbar.redo })}
        </div>
      </div>
      <div className="relative min-h-40 flex-1">
        {!draft.text.trim() ? <span aria-hidden="true" className="pointer-events-none absolute start-5 top-5 text-lg text-[#333]/60">{placeholder}</span> : null}
        <div
          ref={editorRef}
          contentEditable={!readOnly}
          aria-readonly={readOnly}
          role="textbox"
          aria-labelledby={labelledBy}
          aria-label={labelledBy ? undefined : t("lessonEssayResponseLabel")}
          aria-describedby={promptId}
          aria-placeholder={placeholder}
          aria-multiline
          className={`absolute inset-0 overflow-y-auto overscroll-y-contain rounded-b-[1.375rem] p-5 text-lg leading-6 outline-none [scrollbar-gutter:stable] ${essayFormattingClass}`}
          onInput={(event) => saveDraft(event.currentTarget)}
          onPaste={(event) => {
            event.preventDefault();
            if (readOnly) return;
            document.execCommand("insertText", false, event.clipboardData.getData("text/plain"));
          }}
          onDrop={(event) => event.preventDefault()}
        />
      </div>
    </div>
  );
}
