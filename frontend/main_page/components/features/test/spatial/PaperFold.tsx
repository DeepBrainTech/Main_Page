"use client";

import { useMixedQuestion } from "../quest/QuestRunContext";

import Image from "next/image";
import { useLayoutEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import type { TestLevel } from "../testGames";
import CognitiveTestFrame from "../test-ui/CognitiveTestFrame";
import CognitiveTestReadyButton from "../test-ui/CognitiveTestReadyButton";
import ReasoningResult from "../test-ui/ReasoningResult";
import { fullScreenMainButtonClass, fullScreenGoldButtonClass } from "../test-ui/testTheme";
import { AnswerPattern, ExampleSequence, FoldSequence } from "./PaperDiagrams";
import { drawPaperTrials, practiceTrials, type Trial } from "./paperFoldingTrials";
import { paperReport, type PaperResponse } from "./paperFoldingMetrics";
import styles from "./PaperFold.module.css";

const buttonClass = `${fullScreenMainButtonClass} ${fullScreenGoldButtonClass}`;

function Tutorial({ example, onNext }: { example: boolean; onNext: () => void }) {
  const t = useTranslations("test.paperFolding");
  const game = useTranslations("gameDetails");
  const test = useTranslations("test");
  return (
    <div className={styles.task}>
      <h2>{game("howToPlay")}</h2>
      {example ? (
        <div className={styles.tutorial}>
          <p><strong>{t("step1")}</strong> {t("fold")}</p>
          <ExampleSequence />
          <p><strong>{t("step2")}</strong> {t("unfold")}</p>
          <Image src="/test/paper-folding/unfold.svg" width={144} height={144} alt={t("pattern", { count: 2 })} />
          <strong>{t("select")}</strong>
        </div>
      ) : (
        <>
          <p>{t("intro")}</p>
          <ul className={styles.instructions}>
            <li>{t("observe")}</li>
            <li>{t("reverse")}</li>
            <li>{t("eliminate")}</li>
            <li>{t("match")}</li>
          </ul>
          <p className={styles.disclaimer}>{t("disclaimer")}</p>
        </>
      )}
      {example ? (
        <CognitiveTestReadyButton onClick={onNext}>{test("reaction.readyButton")}</CognitiveTestReadyButton>
      ) : (
        <button className={buttonClass} type="button" onClick={onNext}>{t("next")}</button>
      )}
    </div>
  );
}

function Question({ trial, practiceIndex, onNext }: {
  trial: Trial;
  practiceIndex: number | null;
  onNext: (response: PaperResponse) => void;
}) {
  const t = useTranslations("test.paperFolding");
  const [selected, setSelected] = useState<number | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const start = useRef<number | null>(null);
  const practice = practiceIndex !== null;
  const correct = selected === trial.correct;

  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true });
    if (practice) return;
    // The generated diagrams are inline. Start after the full board has painted.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => { start.current = performance.now(); });
    });
    return () => cancelAnimationFrame(frame);
  }, [practice]);

  function submit() {
    if (selected === null) return;
    onNext({
      correct,
      elapsedMs: start.current === null ? null : performance.now() - start.current,
      error: correct ? null : trial.options[selected].type,
    });
  }

  return (
    <div className={styles.task} data-practice={practice}>
      <h2 ref={heading} tabIndex={-1}>{t("question")}</h2>
      {practice && <p>{t("practice", { current: practiceIndex + 1, total: 3 })}</p>}
      <FoldSequence question={trial.question} />
      <div className={styles.options}>
        {trial.options.map((option, index) => (
          <button type="button" key={index} aria-label={t("option", { number: index + 1 })}
            aria-pressed={index === selected} data-feedback={practice && selected === index ? correct : undefined}
            onClick={() => setSelected(index)}>
            <AnswerPattern pattern={option} />
          </button>
        ))}
      </div>
      {practice && (
        <p role="status" className={styles.feedback}>
          {selected !== null && <strong>{t(correct ? "correct" : "incorrect")} </strong>}
          {correct ? t("answer", { count: trial.question.holes.length || 2 }) : t("hint")}
        </p>
      )}
      <button className={buttonClass} type="button" disabled={selected === null || (practice && !correct)}
        onClick={submit}>
        {t(practiceIndex === 2 ? "start" : "next")}
      </button>
    </div>
  );
}

function Result({ responses, level, birthday, onClose }: {
  responses: PaperResponse[];
  level: TestLevel;
  birthday?: string | null;
  onClose: () => void;
}) {
  const t = useTranslations("test.paperFolding");
  const format = useFormatter();
  const report = paperReport(level, responses, birthday);

  const time = (value: number | null) => value === null ? "—" : format.number(value, {
    style: "unit", unit: "millisecond", maximumFractionDigits: 0,
  });
  return (
    <ReasoningResult title={t("result")} difficulty={t(`levels.${level}`)} level={level} report={report} onClose={onClose}>
      <p>{t("wrong")} {responses.length - report.correct}</p>
      <p>{t("fastest")} {time(report.fastest)}</p>
      <p>{t("slowest")} {time(report.slowest)}</p>
      <p>{t("reflections")} {report.reflections}</p>
      <p>{t("positions")} {report.positions}</p>
    </ReasoningResult>
  );
}

export default function PaperFold({ level = 1, dateOfBirth, onComplete }: {
  level?: TestLevel;
  dateOfBirth?: string | null;
  onComplete: () => void;
}) {
  const mixed = useMixedQuestion();
  const t = useTranslations("test");
  const [stage, setStage] = useState<"instructions" | "example" | "practice" | "formal">(mixed ? "formal" : "instructions");
  const [practice] = useState(practiceTrials);
  const [trials, setTrials] = useState<Trial[]>(() => mixed ? drawPaperTrials(level) : []);
  const [practiceIndex, setPracticeIndex] = useState(0);
  const [responses, setResponses] = useState<PaperResponse[]>([]);
  const formal = stage === "formal";
  const current = formal ? trials[responses.length] : practice[practiceIndex];

  function start() {
    setTrials(drawPaperTrials(level));
    setStage("formal");
  }

  function advance(response: PaperResponse) {
    if (mixed?.answer(response.correct)) return;
    if (formal) setResponses([...responses, response]);
    else if (practiceIndex + 1 < practice.length) setPracticeIndex(practiceIndex + 1);
    else start();
  }

  return (
    <CognitiveTestFrame title={t("gameHub.paperFolding")} practice={!formal} total={10}
      current={formal ? Math.min(responses.length + 1, 10) : 0} contentClassName={styles.content} onClose={onComplete}>
      {stage === "instructions" || stage === "example" ? (
        <Tutorial example={stage === "example"} onNext={() => {
          if (stage === "instructions") setStage("example");
          else if (level === 1) setStage("practice");
          else start();
        }} />
      ) : current ? (
        <Question key={current.question.id} trial={current} practiceIndex={formal ? null : practiceIndex} onNext={advance} />
      ) : (
        <Result level={level} responses={responses} birthday={dateOfBirth} onClose={onComplete} />
      )}
    </CognitiveTestFrame>
  );
}
