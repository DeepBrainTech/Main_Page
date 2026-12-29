"use client";

import { useMixedQuestion } from "../quest/QuestRunContext";

import Image from "next/image";
import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import type { TestLevel } from "../testGames";
import CognitiveTestFrame from "../test-ui/CognitiveTestFrame";
import CognitiveTestReadyButton from "../test-ui/CognitiveTestReadyButton";
import { fullScreenMainButtonClass, fullScreenGoldButtonClass } from "../test-ui/testTheme";
import ReasoningResult from "../test-ui/ReasoningResult";
import type { Response } from "../test-ui/reasoningMetrics";
import { drawQuestions, examples, options, type Answer, type Question, type Statement } from "./syllogismBank";
import { syllogismReport } from "./syllogismMetrics";
import styles from "./SyllogisticReasoning.module.css";

const buttonClass = `${fullScreenMainButtonClass} ${fullScreenGoldButtonClass}`;
const emphasis = { b: (chunks: ReactNode) => <strong>{chunks}</strong> };

function Statements({ question }: { question: Question }) {
  const t = useTranslations("test.logic.syllogism");
  // Invented category names are identical in both languages.
  const term = (key: string) => t.has(`terms.${key}`) ? t(`terms.${key}`) : key;
  const sentence = ([quantifier, subject, predicate]: Statement) =>
    t(quantifier, { subject: term(subject), predicate: term(predicate) });

  return (
    <div className={styles.statements}>
      <p><strong>{t("premise1")}</strong> {sentence(question[0])}</p>
      <p><strong>{t("premise2")}</strong> {sentence(question[1])}</p>
      <p><strong>{t("conclusion")}</strong> {sentence(question[2])}</p>
    </div>
  );
}

function Instructions() {
  const t = useTranslations("test.logic.syllogism");
  return (
    <>
      <p>{t.rich("intro", emphasis)}</p>
      <p>{t("task")}</p>
      <p>{t("choose")}</p>
      <dl className={styles.definitions}>
        {options.map(option => (
          <div key={option}>
            <dt>{t(`options.${option}`)}</dt>
            <dd>{t.rich(`definitions.${option}`, emphasis)}</dd>
          </div>
        ))}
      </dl>
    </>
  );
}

function Example({ index, onChange }: { index: number; onChange: (index: number) => void }) {
  const t = useTranslations("test.logic.syllogism");
  const question = examples[index];
  const answer = question[3];
  return (
    <div className={styles.carousel}>
      {index > 0 && (
        <button type="button" aria-label={t("previous")} onClick={() => onChange(index - 1)}>
          <Image src="/test/syllogism-left.svg" width={60} height={60} alt="" />
        </button>
      )}
      <section className={styles.example} aria-live="polite">
        <h3>{t(`options.${answer}`)}</h3>
        {answer !== "valid" && <p>{t.rich(`guidance.${answer}`, emphasis)}</p>}
        <Statements question={question} />
        <div className={styles.correct}>
          <strong>{t("correct")}</strong>
          <span className={styles.option}>{t(`options.${answer}`)}</span>
        </div>
        <p>{t(`explanation.${answer}`)}</p>
        {answer === "undetermined" && <p>{t.rich("possibility", emphasis)}</p>}
      </section>
      {index < examples.length - 1 && (
        <button type="button" aria-label={t("next")} onClick={() => onChange(index + 1)}>
          <Image src="/test/syllogism-right.svg" width={60} height={60} alt="" />
        </button>
      )}
    </div>
  );
}

function Reminder() {
  const t = useTranslations("test.logic.syllogism");
  return (
    <>
      <p>{t.rich("only", emphasis)}</p>
      <p>{t("avoid")}</p>
      <p>{t.rich("rule", emphasis)}</p>
      <p>{t.rich("single", emphasis)}</p>
      <div className={styles.reminder}>
        {t("select")}
        {options.map(option => <span className={styles.option} key={option}>{t(`options.${option}`)}</span>)}
        {t("each")}
      </div>
    </>
  );
}

function Tutorial({ onReady }: { onReady: () => void }) {
  const t = useTranslations("test");
  const game = useTranslations("gameDetails");
  const [step, setStep] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const reminder = step > examples.length;
  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true });
  }, [step]);

  return (
    <div className={styles.task}>
      <h2 ref={heading} tabIndex={-1}>
        {step === 0 ? game("howToPlay") : t(reminder ? "logic.remember" : "logic.example")}
      </h2>
      {step === 0 ? <Instructions /> : reminder ? <Reminder /> : (
        <Example index={step - 1} onChange={index => setStep(index + 1)} />
      )}
      {reminder ? (
        <CognitiveTestReadyButton onClick={onReady}>{t("reaction.readyButton")}</CognitiveTestReadyButton>
      ) : (
        <button type="button" className={buttonClass} disabled={step > 0 && step < examples.length}
          onClick={() => setStep(step + 1)}>{t("logic.next")}</button>
      )}
    </div>
  );
}

function Trial({ question, onSubmit }: { question: Question; onSubmit: (response: Response) => void }) {
  const t = useTranslations("test.logic");
  const [selected, setSelected] = useState<Answer | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const start = useRef<number | null>(null);
  const elapsed = useRef<number | null>(null);

  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true });
    // Wait for the complete question and options to paint before starting the clock.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => { start.current = performance.now(); });
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  function select(option: Answer) {
    setSelected(option);
    if (start.current !== null) elapsed.current = performance.now() - start.current;
  }

  return (
    <div className={styles.task}>
      <h2 ref={heading} tabIndex={-1}>{t("select")}</h2>
      <Statements question={question} />
      <div className={styles.choices}>
        {options.map(option => (
          <button type="button" key={option} className={styles.option} aria-pressed={selected === option}
            onClick={() => select(option)}>{t(`syllogism.options.${option}`)}</button>
        ))}
      </div>
      <button type="button" className={buttonClass} disabled={selected === null}
        onClick={() => onSubmit({ correct: selected === question[3], elapsedMs: elapsed.current })}>
        {t("next")}
      </button>
    </div>
  );
}

export default function SyllogisticReasoning({ onComplete, level = 1, dateOfBirth }: {
  onComplete: () => void;
  level?: TestLevel;
  dateOfBirth?: string | null;
}) {
  const mixed = useMixedQuestion();
  const t = useTranslations("test.logic");
  const [questions, setQuestions] = useState<Question[]>(() => mixed ? drawQuestions(level) : []);
  const [responses, setResponses] = useState<Response[]>([]);
  const practice = questions.length === 0;
  const current = questions[responses.length];

  return (
    <CognitiveTestFrame title={t("syllogismTitle")} practice={practice} current={practice ? 0 : Math.min(responses.length + 1, 10)}
      total={10} contentClassName={styles.content} onClose={onComplete}>
      {practice ? <Tutorial onReady={() => setQuestions(drawQuestions(level))} /> : current ? (
        <Trial key={responses.length} question={current} onSubmit={response => {
            if (!mixed?.answer(response.correct)) setResponses([...responses, response]);
          }} />
      ) : (
        <ReasoningResult title={t("syllogism.result")} difficulty={t(`syllogism.levels.${level}`)}
          level={level} report={syllogismReport(level, responses, dateOfBirth)} onClose={onComplete} />
      )}
    </CognitiveTestFrame>
  );
}
