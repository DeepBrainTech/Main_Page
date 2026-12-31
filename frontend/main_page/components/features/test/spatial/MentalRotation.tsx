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
import { fullScreenMainButtonClass, fullScreenGoldButtonClass } from "../test-ui/testTheme";
import { WoodenRotation, WoodenTarget } from "./WoodenBlocks";
import { drawRotationQuestions, matchesRotation, options, practiceQuestions, type Option, type RotationQuestion } from "./rotationBank";
import { rotationReport } from "./rotationMetrics";
import styles from "./MentalRotation.module.css";

const buttonClass = `${fullScreenMainButtonClass} ${fullScreenGoldButtonClass}`;
const path = "/test/mental-rotation";

function Introduction({ level, onNext }: { level: TestLevel; onNext: () => void }) {
  const test = useTranslations("test");
  const t = useTranslations("test.spatial");
  const game = useTranslations("gameDetails");
  return (
    <div className={styles.task}>
      <h2>{game("howToPlay")}</h2>
      <p>
        {level === 1 ? t("intro") : <>
          {test("gameHub.level", { level })} · {t.rich(level === 2 ? "rotationRules" : "practicePair", {
            count: text => <strong>{text}</strong>,
          })}
        </>}
      </p>
      <div className={styles.demo}>
        <h3>{t("target")}</h3>
        <WoodenTarget intro />
        <h3>{t("rotate")}</h3>
        <WoodenRotation />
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

function Trial({ question, practice, onNext }: {
  question: RotationQuestion;
  practice: boolean;
  onNext: (response: Response) => void;
}) {
  const t = useTranslations("test.spatial");
  const game = useTranslations("gameDetails");
  const [selected, setSelected] = useState<Option[]>([]);
  const [status, setStatus] = useState<"loading" | "ready" | "failed">("loading");
  const heading = useRef<HTMLHeadingElement>(null);
  const start = useRef<number | null>(null);
  const elapsed = useRef<number | null>(null);
  const example = question.id === "example";
  const test = useTranslations("test");
  const pair = question.answer.length === 2;
  const complete = selected.length === question.answer.length;
  const correct = matchesRotation(question, selected);
  const prompt = practice && pair
    ? t.rich("practicePair", { count: (text) => <span className="underline">{text}</span> })
    : t(pair ? "pair" : "single");

  useLayoutEffect(() => {
    heading.current?.focus({ preventScroll: true });
    if (example || status !== "loading") return;
    const image = new Image();
    image.src = `${path}/${question.id}.webp`;
    let cancelled = false;
    image.decode().then(
      () => { if (!cancelled) setStatus("ready"); },
      () => { if (!cancelled) setStatus("failed"); },
    );
    return () => { cancelled = true; };
  }, [example, question.id, status]);

  useLayoutEffect(() => {
    if (practice || status !== "ready") return;
    // The sheet contains all five figures. Wait for its first complete paint.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => { start.current = performance.now(); });
    });
    return () => cancelAnimationFrame(frame);
  }, [practice, status]);

  function choose(letter: Option) {
    const next = selected.includes(letter)
      ? selected.filter(item => item !== letter)
      : pair ? [...selected, letter] : [letter];
    setSelected(next);
    if (start.current !== null && next.length === question.answer.length) {
      elapsed.current = performance.now() - start.current;
    }
  }

  const ready = example || status === "ready";
  return (
    <div className={styles.task} data-practice={practice} aria-busy={!ready && status === "loading"}>
      <h2 ref={heading} tabIndex={-1}>{practice ? game("howToPlay") : prompt}</h2>
      {practice && <p>{t("intro")}</p>}
      {status === "failed" && (
        <button type="button" className={buttonClass} onClick={() => setStatus("loading")}>{t("retry")}</button>
      )}
      {ready && (
        <>
          <div className={styles.target} role="img" aria-label={t("target")}>
            {example ? <WoodenTarget intro={false} /> : <Figure id={question.id} index={0} />}
          </div>
          {practice && <div className={styles.prompt}><h3>{t("pick")}</h3><p>{prompt}</p></div>}
          <div className={styles.options}>
            {options.map((letter, index) => {
              const chosen = selected.includes(letter);
              return (
                <button key={letter} type="button" aria-label={t("option", { letter })} aria-pressed={chosen}
                  disabled={pair && complete && !chosen} onClick={() => choose(letter)}
                  data-feedback={practice && chosen ? question.answer.includes(letter) : undefined}>
                  {example ? <NextImage src={`${path}/${letter}.png`} alt="" width={100} height={100} data-letter={letter} /> :
                    <Figure id={question.id} index={index + 1} />}
                </button>
              );
            })}
          </div>
          {practice && (
            <p className={styles.feedback} role="status">
              {complete && <strong>{t(correct ? "correct" : "incorrect")} </strong>}
              {correct && example ? t("explanation") : !example && t(pair ? "pairHint" : "simpleHint")}
            </p>
          )}
          <button type="button" className={buttonClass} disabled={!complete || (practice && !correct)}
            onClick={() => onNext({ correct, elapsedMs: elapsed.current })}>
            {practice && pair ? test("reaction.readyButton") : game("next")}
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
  const t = useTranslations("test.spatial");
  const format = useFormatter();
  const report = rotationReport(level, responses, birthday);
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

export default function MentalRotation({ onComplete, level = 1, dateOfBirth }: {
  onComplete: () => void;
  level?: TestLevel;
  dateOfBirth?: string | null;
}) {
  const mixed = useMixedQuestion();
  const t = useTranslations("test");
  const [step, setStep] = useState(mixed ? practiceQuestions.length : -1);
  const [questions, setQuestions] = useState<RotationQuestion[]>(() => mixed ? drawRotationQuestions(level) : []);
  const [responses, setResponses] = useState<Response[]>([]);
  const practice = step < practiceQuestions.length;
  const current = practice ? practiceQuestions[step] : questions[responses.length];

  function startTest() {
    setQuestions(drawRotationQuestions(level));
    setStep(practiceQuestions.length);
  }

  function advance(response: Response) {
    if (mixed?.answer(response.correct)) return;
    if (practice) {
      if (step + 1 === practiceQuestions.length) startTest();
      else setStep(step + 1);
    } else {
      setResponses([...responses, response]);
    }
  }

  return (
    <CognitiveTestFrame title={t("gameHub.mentalRotation")} practice={practice} total={10}
      current={practice ? 0 : Math.min(responses.length + 1, 10)} contentClassName={styles.content} onClose={onComplete}>
      {step < 0 ? (
        <Introduction level={level} onNext={level === 1 ? () => setStep(0) : startTest} />
      ) : current ? (
        <Trial key={current.id} question={current} practice={practice} onNext={advance} />
      ) : (
        <Result level={level} responses={responses} birthday={dateOfBirth} onClose={onComplete} />
      )}
    </CognitiveTestFrame>
  );
}
