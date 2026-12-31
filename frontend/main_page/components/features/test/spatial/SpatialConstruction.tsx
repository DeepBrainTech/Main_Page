"use client";

import { useMixedQuestion } from "../quest/QuestRunContext";

import NextImage from "next/image";
import { useLayoutEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import type { TestLevel } from "../testGames";
import CognitiveTestFrame from "../test-ui/CognitiveTestFrame";
import CognitiveTestReadyButton from "../test-ui/CognitiveTestReadyButton";
import ReasoningResult from "../test-ui/ReasoningResult";
import type { Response } from "../test-ui/reasoningMetrics";
import { fullScreenGoldButtonClass, fullScreenMainButtonClass } from "../test-ui/testTheme";
import { CubeNet, FoldingCube, PracticeCube } from "./CubeDemo";
import { drawConstructionQuestions, type ConstructionQuestion } from "./constructionBank";
import { constructionReport } from "./constructionMetrics";
import styles from "./SpatialConstruction.module.css";

const buttonClass = `${fullScreenMainButtonClass} ${fullScreenGoldButtonClass}`;
const path = "/test/construction";
const practice = [
  { answer: 1, feedback: "explanation" },
  { answer: 2, feedback: "single" },
  { answer: 0, feedback: "pair" },
] as const;

function Introduction({ level, onNext }: { level: TestLevel; onNext: () => void }) {
  const test = useTranslations("test");
  const t = useTranslations("test.construction");
  const game = useTranslations("gameDetails");
  return (
    <div className={styles.task}>
      <h2>{game("howToPlay")}</h2>
      <p>{level === 1 ? t("intro") : <>{test("gameHub.level", { level })} · {t(level === 2 ? "levelTwo" : "levelThree")}</>}</p>
      <div className={styles.demo}>
        <h3>{t("look")}</h3>
        <CubeNet />
        <h3>{t("fold")}</h3>
        <FoldingCube />
      </div>
      {level === 1 ? (
        <button type="button" className={buttonClass} onClick={onNext}>{game("next")}</button>
      ) : (
        <CognitiveTestReadyButton onClick={onNext}>{test("reaction.readyButton")}</CognitiveTestReadyButton>
      )}
    </div>
  );
}

function Figure({ id, index }: { id: string; index: number }) {
  return (
    <span className={styles.figure} aria-hidden="true" style={{
      backgroundImage: `url(${path}/${id}.webp)`,
      backgroundPosition: `${index * 25}% 0`,
    }} />
  );
}

function Trial({ question, practiceIndex, onNext }: {
  question?: ConstructionQuestion;
  practiceIndex: number;
  onNext: (response: Response) => void;
}) {
  const t = useTranslations("test.construction");
  const game = useTranslations("gameDetails");
  const [selected, setSelected] = useState<number | null>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">(question ? "loading" : "ready");
  const heading = useRef<HTMLHeadingElement>(null);
  const start = useRef<number | null>(null);
  const elapsed = useRef<number | null>(null);
  const correct = selected === (question?.answer ?? practice[practiceIndex].answer);
  const prompt = t(question?.prompt ?? "cube");
  const test = useTranslations("test");

  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true });
    if (!question || status !== "loading") return;
    const image = new Image();
    image.src = `${path}/${question.id}.webp`;
    let cancelled = false;
    image.decode().then(
      () => { if (!cancelled) setStatus("ready"); },
      () => { if (!cancelled) setStatus("failed"); },
    );
    return () => { cancelled = true; };
  }, [question, status]);

  useLayoutEffect(() => {
    if (!question || status !== "ready") return;
    // The entire sheet must be decoded and painted before recording a response.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => { start.current = performance.now(); });
    });
    return () => cancelAnimationFrame(frame);
  }, [question, status]);

  function select(index: number) {
    setSelected(index);
    if (start.current !== null) elapsed.current = performance.now() - start.current;
  }

  return (
    <div className={styles.task} data-practice={!question} aria-busy={status === "loading"}>
      <h2 ref={heading} tabIndex={-1}>{question ? prompt : game("howToPlay")}</h2>
      {!question && <p>{t("intro")}</p>}
      {status === "failed" && (
        <button type="button" className={buttonClass} onClick={() => setStatus("loading")}>{t("reload")}</button>
      )}
      {status === "ready" && (
        <>
          <div className={styles.target} role="img" aria-label={t("net")}>
            {question ? <Figure id={question.id} index={0} /> : <CubeNet practice={practiceIndex} />}
          </div>
          {!question && <div className={styles.prompt}><h3>{t("pick")}</h3><p>{prompt}</p></div>}
          <div className={styles.options}>
            {["A", "B", "C", "D"].map((letter, index) => (
              <button key={letter} type="button" aria-label={t("option", { letter })} aria-pressed={selected === index}
                data-feedback={!question && selected === index ? correct : undefined} onClick={() => select(index)}>
                {question ? <Figure id={question.id} index={index + 1} /> : practiceIndex === 0 ? (
                  <NextImage src={`${path}/example-${index}.svg`} width={57} height={61} alt="" />
                ) : <PracticeCube practice={practiceIndex} option={index} />}
              </button>
            ))}
          </div>
          {!question && (
            <p role="status" className={styles.feedback}>
              {selected !== null && <strong>{t(correct ? "correct" : "retry")} </strong>}
              {correct && t(practice[practiceIndex].feedback)}
            </p>
          )}
          <button type="button" className={buttonClass} disabled={selected === null || (!question && !correct)}
            onClick={() => onNext({ correct, elapsedMs: elapsed.current })}>
            {!question && practiceIndex === practice.length - 1 ? test("reaction.readyButton") : game("next")}
          </button>
        </>
      )}
    </div>
  );
}

function Result({ level, responses, birthday, onClose }: {
  level: TestLevel;
  responses: Response[];
  birthday?: string | null;
  onClose: () => void;
}) {
  const t = useTranslations("test.construction");
  const format = useFormatter();
  const report = constructionReport(level, responses, birthday);
  const time = (value: number | null) => value === null ? "—" : format.number(value, {
    style: "unit", unit: "millisecond", maximumFractionDigits: 0,
  });
  return (
    <ReasoningResult title={t("result")} report={report} onClose={onClose}>
      <p>{t("wrong")} {responses.length - report.correct}</p>
      <p>{t("fastest")} {time(report.fastest)}</p>
      <p>{t("slowest")} {time(report.slowest)}</p>
    </ReasoningResult>
  );
}

export default function SpatialConstruction({ level = 1, dateOfBirth, onComplete }: {
  level?: TestLevel;
  dateOfBirth?: string | null;
  onComplete: () => void;
}) {
  const mixed = useMixedQuestion();
  const t = useTranslations("test");
  const [step, setStep] = useState(mixed ? 0 : -1);
  const [questions, setQuestions] = useState<ConstructionQuestion[]>(() => mixed ? drawConstructionQuestions(level) : []);
  const [responses, setResponses] = useState<Response[]>([]);
  const formal = questions.length > 0;
  const current = questions[responses.length];

  function start() {
    setQuestions(drawConstructionQuestions(level));
  }

  function advance(response: Response) {
    if (mixed?.answer(response.correct)) return;
    if (formal) setResponses([...responses, response]);
    else if (step + 1 === practice.length) start();
    else setStep(step + 1);
  }

  return (
    <CognitiveTestFrame title={t("gameHub.construction")} practice={!formal} total={10}
      current={formal ? Math.min(responses.length + 1, 10) : 0} contentClassName={styles.content} onClose={onComplete}>
      {step < 0 && !formal ? (
        <Introduction level={level} onNext={level === 1 ? () => setStep(0) : start} />
      ) : !formal || current ? (
        <Trial key={current?.id ?? step} question={current} practiceIndex={step} onNext={advance} />
      ) : (
        <Result level={level} responses={responses} birthday={dateOfBirth} onClose={onComplete} />
      )}
    </CognitiveTestFrame>
  );
}
