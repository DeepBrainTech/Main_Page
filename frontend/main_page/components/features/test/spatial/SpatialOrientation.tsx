"use client";

import { useMixedQuestion } from "../quest/QuestRunContext";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import type { TestLevel } from "../testGames";
import CognitiveTestFrame from "../test-ui/CognitiveTestFrame";
import CognitiveTestReadyButton from "../test-ui/CognitiveTestReadyButton";
import ReasoningResult from "../test-ui/ReasoningResult";
import { fullScreenGoldButtonClass, fullScreenMainButtonClass, fullScreenReadyButtonClass } from "../test-ui/testTheme";
import OrientationBoard from "./OrientationBoard";
import { drawQuestions, example, practiceQuestions, type Question } from "./orientationBank";
import { orientationReport, response, type Answer } from "./orientationMetrics";
import styles from "./SpatialOrientation.module.css";

const nextClass = `${fullScreenMainButtonClass} ${fullScreenGoldButtonClass}`;
const readyClass = `${fullScreenMainButtonClass} ${fullScreenReadyButtonClass}`;

function AnswerFeedback({ answer }: { answer: Answer }) {
  const t = useTranslations("test.orientation");
  return (
    <div role="status" className={styles.feedback}>
      <span className="text-[#2478dc]">{t("selected")} {answer.selected}°</span>
      <span className="text-green-700">{t("correct")} {answer.question.direction}°</span>
      <strong>{t("error")} {answer.error}°</strong>
    </div>
  );
}

function Introduction({ level, onStart }: { level: TestLevel; onStart: () => void }) {
  const t = useTranslations("test");
  const game = useTranslations("gameDetails");
  const [pointing, setPointing] = useState(false);
  const [selected, setSelected] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<Answer | null>(null);
  const target = t(`orientation.${example.target}`);

  if (level !== 1) {
    return (
      <div className={styles.task}>
        <h2 className="text-xl font-medium">{game("howToPlay")}</h2>
        <p>{t(`orientation.levels.${level}`)}</p>
        <p>{t("orientation.intro")}</p>
        <p>{t("orientation.direction")}</p>
        <CognitiveTestReadyButton onClick={onStart}>{t("reaction.readyButton")}</CognitiveTestReadyButton>
      </div>
    );
  }

  function selectDirection(value: number) {
    setSelected(value);
    if (value !== selected) setFeedback(null);
  }

  return (
    <div className={styles.task}>
      <h2 className="text-xl font-medium">{game("howToPlay")}</h2>
      <p>{t("orientation.intro")}</p>
      <p className={styles.instruction} aria-live="polite">
        <strong>{t("orientation.step", { step: pointing ? 2 : 1 })}</strong>{" "}
        {pointing ? (
          <>
            {t.rich("orientation.step2", { target, b: chunks => <strong>{chunks}</strong> })}
            <br />{t("orientation.hint2", { target })}
          </>
        ) : t.rich("orientation.step1", {
          standing: t(`orientation.${example.standing}`).toLowerCase(),
          facing: t(`orientation.${example.facing}`).toLowerCase(),
          b: chunks => <strong>{chunks}</strong>,
        })}
      </p>
      <OrientationBoard question={example} selected={selected} onSelect={selectDirection}
        correct={feedback?.question.direction} disabled={!pointing} tutorial />
      {feedback && <AnswerFeedback answer={feedback} />}
      {pointing ? (
        <div className={styles.actions}>
          <button type="button" className={selected === null ? nextClass : readyClass} disabled={selected === null}
            onClick={() => setFeedback(response(example, selected, null))}>
            {t("orientation.checkMyAnswer")}
          </button>
          <button type="button" className={nextClass} disabled={selected === null} onClick={onStart}>
            {t("startPractice")}
          </button>
        </div>
      ) : (
        <button type="button" className={nextClass} onClick={() => setPointing(true)}>{game("next")}</button>
      )}
    </div>
  );
}

function Trial({ question, practiceNumber, onNext }: {
  question: Question;
  practiceNumber?: number;
  onNext: (answer: Answer) => void;
}) {
  const t = useTranslations("test.orientation");
  const game = useTranslations("gameDetails");
  const test = useTranslations("test");
  const practice = practiceNumber !== undefined;
  const [selected, setSelected] = useState<number | null>(null);
  const [feedback, setFeedback] = useState<Answer | null>(null);
  const task = useRef<HTMLDivElement>(null);
  const start = useRef<number | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const images = Array.from(task.current!.querySelectorAll("img"));
    let cancelled = false;
    let frame = 0;
    Promise.all([document.fonts.ready, ...images.map(image => image.decode())]).then(() => {
      if (cancelled) return;
      frame = requestAnimationFrame(() => {
        frame = requestAnimationFrame(() => {
          setReady(true);
        });
      });
    }).catch(() => {
      if (!cancelled) setFailed(true);
    });
    return () => {
      cancelled = true;
      cancelAnimationFrame(frame);
    };
  }, []);

  useLayoutEffect(() => {
    if (ready) start.current = performance.now();
  }, [ready]);

  function submit() {
    if (feedback) {
      onNext(feedback);
      return;
    }
    if (start.current === null || selected === null) return;
    const answer = response(question, selected, performance.now() - start.current);
    if (practice) setFeedback(answer);
    else onNext(answer);
  }

  return (
    <div ref={task} className={styles.task}>
      {practice && <h2 className="text-xl font-medium">{t("practice")} {practiceNumber}/{practiceQuestions.length}</h2>}
      <p aria-live="polite">{t.rich("prompt", {
        standing: t(question.standing), facing: t(question.facing), target: t(question.target),
        b: chunks => <strong>{chunks}</strong>,
      })}</p>
      {failed ? <p role="alert">{t("failed")}</p> : (
        <>
          <OrientationBoard question={question} selected={selected} onSelect={setSelected} disabled={!ready}
            correct={feedback?.question.direction} />
          {feedback && <AnswerFeedback answer={feedback} />}
          <button type="button" className={feedback ? readyClass : nextClass} disabled={!ready || selected === null}
            onClick={submit}>
            {feedback && practiceNumber === practiceQuestions.length
              ? test("reaction.readyButton")
              : practice && !feedback ? t("check") : game("next")}
          </button>
        </>
      )}
    </div>
  );
}

function Metrics({ report }: { report: ReturnType<typeof orientationReport> }) {
  const t = useTranslations("test.orientation");
  const format = useFormatter();
  return (
    <>
      <p>{t("completed")} {report.completed}/10</p>
      <p>{t("mean")} {Math.round(report.mean)}°</p>
      <p>{t("accuracy")} {format.number(report.accuracy, { style: "percent" })}</p>
      <p>{t("median")} {report.median === null ? "—" : t("seconds", {
        value: format.number(report.median / 1000, { maximumFractionDigits: 2 }),
      })}</p>
      <p>{t("precise")} {report.precise}/10</p>
      <p>{t("cost")} {report.cost === null ? "—" : t("rate", { value: Math.round(report.cost) })}</p>
    </>
  );
}

export default function SpatialOrientation({ onComplete, level = 1, dateOfBirth }: {
  onComplete: () => void;
  level?: TestLevel;
  dateOfBirth?: string | null;
}) {
  const mixed = useMixedQuestion();
  const t = useTranslations("test");
  const [questions] = useState(() => drawQuestions(level));
  const practiceCount = !mixed && level === 1 ? practiceQuestions.length : 0;
  const [index, setIndex] = useState(mixed ? 0 : -1);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [active, setActive] = useState(true);
  const practice = index < practiceCount;
  const current = practice ? practiceQuestions[index] : questions[index - practiceCount];
  const scored = !practice && !!current;

  useEffect(() => {
    if (!scored) return;
    function invalidate() {
      if (document.hidden) setActive(false);
    }
    invalidate();
    document.addEventListener("visibilitychange", invalidate);
    return () => document.removeEventListener("visibilitychange", invalidate);
  }, [scored]);

  function advance(answer: Answer) {
    if (mixed?.answer(active && answer.error <= 30)) return;
    if (!practice) setAnswers([...answers, answer]);
    setIndex(index + 1);
  }

  const report = orientationReport(level, answers, dateOfBirth, active);
  return (
    <CognitiveTestFrame title={t("gameHub.spatialOrientation")} practice={practice} total={10}
      current={practice ? 0 : Math.min(answers.length + 1, 10)} contentClassName={styles.content} onClose={onComplete}>
      {index < 0 ? (
        <Introduction level={level} onStart={() => setIndex(0)} />
      ) : current ? (
        <Trial key={index} question={current} practiceNumber={practice ? index + 1 : undefined} onNext={advance} />
      ) : (
        <ReasoningResult title={t("orientation.result")}
          report={report} onClose={onComplete} metrics={<Metrics report={report} />}>
          {!active && <p>{t("orientation.inactive")}</p>}
        </ReasoningResult>
      )}
    </CognitiveTestFrame>
  );
}
