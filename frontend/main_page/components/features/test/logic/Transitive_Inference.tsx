"use client";

import { useMixedQuestion } from "../quest/QuestRunContext";

import { useLayoutEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { TestLevel } from "../testGames";
import CognitiveTestFrame from "../test-ui/CognitiveTestFrame";
import CognitiveTestReadyButton from "../test-ui/CognitiveTestReadyButton";
import { fullScreenGoldButtonClass, fullScreenMainButtonClass } from "../test-ui/testTheme";
import { drawQuestions, instructions, type TransitiveQuestion } from "./transitiveBank";
import { transitiveReport } from "./transitiveMetrics";
import type { Response } from "../test-ui/reasoningMetrics";
import ReasoningResult from "../test-ui/ReasoningResult";
import { Chain, Picture, Premises, Relation } from "./TransitiveCards";
import OrderingTask from "./OrderingTask";
import styles from "./TransitiveInference.module.css";

const buttonClass = `${fullScreenMainButtonClass} ${fullScreenGoldButtonClass}`;

function Tutorial({ step, onNext }: { step: number; onNext: () => void }) {
  const t = useTranslations("test.logic");
  const test = useTranslations("test");
  const game = useTranslations("gameDetails");
  const question = instructions[step];
  const example = step === 1;
  const last = step === 2;
  return (
    <div className={styles.task}>
      <h2>{example ? t("example") : last ? t("remember") : game("howToPlay")}</h2>
      {!example && <p>{t(last ? "follow" : "patternDesc")}</p>}
      <div className={styles.tutorial} data-example={example}>
        <section>
          <h3>{t(example ? "premises" : "if")}</h3>
          <Premises question={question} />
        </section>
        {example && <section>
          <h3>{t("question")}</h3>
          <Relation question={question} items={[question.pictures[0], question.pictures[2]]} prompt />
        </section>}
        {!last && <section>
          <h3>{t(example ? "followArrows" : "connect")}</h3>
          <Relation question={question} items={question.pictures} />
        </section>}
        {step === 0 ? <p>{t("useChain")}</p> : (
          <section>
            <h3>{t(example ? "correctAnswer" : "then")}</h3>
            <Relation question={question} items={[question.pictures[0], question.pictures[2]]} correct />
          </section>
        )}
      </div>
      {last ? (
        <CognitiveTestReadyButton onClick={onNext}>{test("reaction.readyButton")}</CognitiveTestReadyButton>
      ) : (
        <button type="button" className={buttonClass} onClick={onNext}>{t("next")}</button>
      )}
    </div>
  );
}

function Question({ question, onNext }: { question: TransitiveQuestion; onNext: (response: Response) => void }) {
  const t = useTranslations("test.logic");
  const [selected, setSelected] = useState<number | null>(null);
  const [order, setOrder] = useState<(string | null)[]>(() => question.choices.map(() => null));
  const start = useRef<number | null>(null);
  const elapsed = useRef<number | null>(null);
  const complete = question.type === "order" ? !order.includes(null) : selected !== null;
  const distance = question.format === "distance";
  const heading = useRef<HTMLHeadingElement>(null);

  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true });
    const sheet = new Image();
    sheet.src = `/test/transitive/${question.level}.webp`;
    let cancelled = false;
    let frame = 0;
    // Start after the artwork has decoded and the complete question has been painted.
    sheet.decode().then(() => {
      if (cancelled) return;
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => { start.current = performance.now(); });
      });
    }).catch(() => {
      // A failed image load cannot provide a valid reaction time.
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, [question.level]);

  function markAnswer() {
    if (start.current !== null) elapsed.current = performance.now() - start.current;
  }

  function submit() {
    if (!complete) return;
    const correct = question.type === "order"
      ? question.answer.every((name, index) => name === order[index])
      : question.answer === selected;
    onNext({ correct, elapsedMs: elapsed.current });
  }

  return (
    <div className={styles.task} data-formal>
      <h2 ref={heading} tabIndex={-1}>{t(question.type === "order" ? "sort" : "select")}</h2>
      <div className={styles.body}>
        <Premises question={question} />
        {question.type === "order" ? (
          <OrderingTask question={question} order={order} onChange={items => {
            setOrder(items);
            if (!items.includes(null)) markAnswer();
          }} />
        ) : (
          <>
            <section>
              <h3>{t(distance && question.pictures.length > 3 ? "farther" : "question")}</h3>
              {question.type === "pair"
                ? <Relation question={question} items={question.prompt} prompt />
                : <Chain slots={question.slots} position={question.position} />}
            </section>
            <div className={styles.choices} data-format={question.format}>
              {question.choices.map((choice, index) => (
                <button type="button" key={index} className={styles.choice} aria-pressed={selected === index}
                  onClick={() => { setSelected(index); markAnswer(); }}>
                  {typeof choice === "string"
                    ? <Picture question={question} name={choice} />
                    : <Relation question={question} items={choice} />}
                </button>
              ))}
            </div>
          </>
        )}
      </div>
      <button type="button" className={buttonClass} disabled={!complete} onClick={submit}>{t("next")}</button>
    </div>
  );
}

export default function TransitiveInference({ onComplete, level = 1, dateOfBirth }: {
  onComplete: () => void;
  level?: TestLevel;
  dateOfBirth?: string | null;
}) {
  const mixed = useMixedQuestion();
  const t = useTranslations("test.logic");
  const [step, setStep] = useState(mixed ? instructions.length : 0);
  const [questions] = useState(() => drawQuestions(level));
  const [responses, setResponses] = useState<Response[]>([]);
  const practice = step < instructions.length;
  const current = questions[responses.length];

  return (
    <CognitiveTestFrame title={t("patternTitle")} practice={practice} hideTitle={!practice}
      current={responses.length} total={questions.length} contentClassName={styles.content} onClose={onComplete}>
      {practice && <link rel="preload" as="image" href={`/test/transitive/${level}.webp`} />}
      {practice ? <Tutorial step={step} onNext={() => setStep(step + 1)} /> : current ? (
        <Question key={current.id} question={current} onNext={response => {
            if (!mixed?.answer(response.correct)) setResponses([...responses, response]);
          }} />
      ) : (
        <ReasoningResult title={t("result")} difficulty={t(`levels.${level}`)} level={level} report={transitiveReport(level, responses, dateOfBirth)} onClose={onComplete} />
      )}
    </CognitiveTestFrame>
  );
}
