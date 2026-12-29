"use client";

import { useMixedQuestion } from "../quest/QuestRunContext";

import { useLayoutEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { TestLevel } from "../testGames";
import CognitiveTestFrame from "../test-ui/CognitiveTestFrame";
import CognitiveTestReadyButton from "../test-ui/CognitiveTestReadyButton";
import { fullScreenMainButtonClass, fullScreenGoldButtonClass } from "../test-ui/testTheme";
import ReasoningResult from "../test-ui/ReasoningResult";
import { choices, drawAnalogies, example, type AnalogyQuestion, type Choice } from "./analogyBank";
import { analogyReport } from "./analogyMetrics";
import type { Response } from "../test-ui/reasoningMetrics";
import styles from "./AnalogicalReasoning.module.css";

const buttonClass = `${fullScreenMainButtonClass} ${fullScreenGoldButtonClass}`;

function Figure({ image, index }: { image: string; index: number }) {
  return (
    <span aria-hidden="true" className={styles.figure} style={{
      backgroundImage: `url(/test/analogical/${image}.webp)`,
      backgroundPosition: `${index * 100 / 7}% 0`,
    }} />
  );
}

function Figures({ question, selected, onSelect }: {
  question: AnalogyQuestion;
  selected: Choice | null;
  onSelect?: (choice: Choice) => void;
}) {
  const t = useTranslations("test.logic.analogy");
  return (
    <>
      <div className={styles.premises}>
        {[0, 1, 2].map(index => (
          <span key={index} role="img" aria-label={t("figure", { number: index + 1 })} className={styles.card}>
            <Figure image={question.image} index={index} />
          </span>
        ))}
        <span className={styles.card} role="img" aria-label={t("missing")}>?</span>
      </div>
      {!onSelect && <h3>{t("options")}</h3>}
      <div className={styles.options}>
        {choices.map((letter, index) => {
          const figure = <Figure image={question.image} index={index + 3} />;
          return onSelect ? (
            <button key={letter} type="button" aria-label={t("option", { letter })}
              className={styles.card} aria-pressed={selected === letter} onClick={() => onSelect(letter)}>
              {figure}
            </button>
          ) : (
            <span key={letter} role="img" className={styles.card} data-correct={letter === question.answer}
              aria-label={t(letter === question.answer ? "correct" : "option", { letter })}>
              {figure}
            </span>
          );
        })}
      </div>
    </>
  );
}

function Round({ question, onReady, onSubmit }: {
  question: AnalogyQuestion;
  onReady: () => void;
  onSubmit: (response: Response) => void;
}) {
  const t = useTranslations("test.logic.analogy");
  const test = useTranslations("test");
  const game = useTranslations("gameDetails");
  const practice = question === example;
  const [selected, setSelected] = useState<Choice | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const heading = useRef<HTMLHeadingElement>(null);
  const start = useRef<number | null>(null);
  const elapsed = useRef<number | null>(null);

  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true });
    if (status !== "loading") return;
    const sheet = new Image();
    sheet.src = `/test/analogical/${question.image}.webp`;
    let cancelled = false;
    sheet.decode().then(
      () => { if (!cancelled) setStatus("ready"); },
      () => { if (!cancelled) setStatus("failed"); },
    );
    return () => { cancelled = true; };
  }, [question.image, status]);

  useLayoutEffect(() => {
    if (practice || status !== "ready") return;
    // Measure from the first completed paint of the entire question.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => { start.current = performance.now(); });
    });
    return () => cancelAnimationFrame(frame);
  }, [practice, status]);

  function choose(letter: Choice) {
    setSelected(letter);
    if (start.current !== null) elapsed.current = performance.now() - start.current;
  }

  const prompt = t.rich("prompt", { mark: chunks => <strong>{chunks}</strong> });
  return (
    <div className={styles.task} data-practice={practice} aria-busy={status === "loading"}>
      <h2 ref={heading} tabIndex={-1}>{practice ? game("howToPlay") : prompt}</h2>
      {practice && <p>{t("intro")}</p>}
      {status === "failed" && (
        <button className={buttonClass} type="button" onClick={() => setStatus("loading")}>{t("retry")}</button>
      )}
      {status === "ready" && (
        <>
          {practice && <><h3>{t("example")}</h3><p>{prompt}</p></>}
          <Figures question={question} selected={selected} onSelect={practice ? undefined : choose} />
          {practice ? (
            <>
              <p>{t("explanation")}</p>
              <p>{t("hint")}</p>
              <CognitiveTestReadyButton onClick={onReady}>{test("reaction.readyButton")}</CognitiveTestReadyButton>
            </>
          ) : (
            <button className={buttonClass} type="button" disabled={selected === null}
              onClick={() => onSubmit({ correct: selected === question.answer, elapsedMs: elapsed.current })}>
              {test("logic.next")}
            </button>
          )}
        </>
      )}
    </div>
  );
}

export default function AnalogicalReasoning({ onComplete, level = 1, dateOfBirth }: {
  onComplete: () => void;
  level?: TestLevel;
  dateOfBirth?: string | null;
}) {
  const mixed = useMixedQuestion();
  const t = useTranslations("test.logic");
  const [questions, setQuestions] = useState<AnalogyQuestion[]>(() => mixed ? drawAnalogies(level) : []);
  const [responses, setResponses] = useState<Response[]>([]);
  const practice = questions.length === 0;
  const current = practice ? example : questions[responses.length];

  return (
    <CognitiveTestFrame title={t("analogyTitle")} practice={practice} current={practice ? 0 : Math.min(responses.length + 1, 10)}
      total={10} contentClassName={styles.content} onClose={onComplete}>
      {current ? (
        <Round key={current.image} question={current} onReady={() => setQuestions(drawAnalogies(level))}
          onSubmit={response => {
            if (!mixed?.answer(response.correct)) setResponses([...responses, response]);
          }} />
      ) : (
        <ReasoningResult title={t("analogy.result")} difficulty={t(`analogy.levels.${level}`)}
          level={level} report={analogyReport(level, responses, dateOfBirth)} onClose={onComplete} />
      )}
    </CognitiveTestFrame>
  );
}
