"use client";

import { useMixedQuestion, QuestRunContext } from "../quest/QuestRunContext";

import { useContext, useCallback, useLayoutEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { TestLevel } from "../testGames";
import CognitiveTestFrame from "../test-ui/CognitiveTestFrame";
import CognitiveTestReadyButton from "../test-ui/CognitiveTestReadyButton";
import { fullScreenGoldButtonClass, fullScreenMainButtonClass } from "../test-ui/testTheme";
import RouteGraph from "./RouteGraph";
import RouteResultPanel from "./RouteResultPanel";
import { shuffle } from "../focus/conflictMetrics";
import { routeBank } from "./routeBank";
import { practiceGraph, type RouteResult } from "./routeRules";
import styles from "./RoutePlanning.module.css";

type Phase = "intro" | "practice" | "ready" | "active" | "interrupted" | "result";
const button = fullScreenMainButtonClass + " " + fullScreenGoldButtonClass;

export default function RoutePlanning({ onComplete, dateOfBirth, level = 1 }: {
  onComplete: () => void;
  dateOfBirth?: string | null;
  level?: TestLevel;
}) {
  const mixed = useMixedQuestion();
  const t = useTranslations("test");
  const r = useTranslations("test.strategy.route");
  const common = useTranslations("gameDetails");
  const [phase, setPhase] = useState<Phase>(mixed ? "active" : "intro");
  const quest = useContext(QuestRunContext);
  const [currentLevel, setCurrentLevel] = useState(level);
  const [questions, setQuestions] = useState(() => shuffle(routeBank[level]));
  const [results, setResults] = useState<RouteResult[]>([]);
  const total = routeBank[currentLevel].length;
  const question = questions[results.length];
  const heading = useRef<HTMLHeadingElement>(null);
  const practice = phase === "intro" || phase === "practice" || phase === "ready";
  const showGraph = phase === "practice" || phase === "ready" || phase === "active";
  const interrupt = useCallback(() => setPhase("interrupted"), []);

  useLayoutEffect(() => {
    if (phase !== "intro" && phase !== "result") heading.current?.focus();
  }, [phase, results.length]);

  const finish = useCallback((value: RouteResult) => {
    if (practice) {
      setPhase("ready");
      return;
    }
    if (mixed) return mixed.answer(value.actual === value.optimal);
    const completed = [...results, value];
    setResults(completed);
    if (completed.length === total) setPhase("result");
  }, [mixed, practice, results, total]);

  function begin() {
    setPhase("active");
  }

  return (
    <CognitiveTestFrame title={t("strategy.routeTitle")} current={practice ? 0 : Math.min(results.length + 1, total)}
      total={total} practice={practice} onClose={onComplete}>
      <div className={styles.content}>
        {phase !== "result" && (
          <h2 ref={heading} tabIndex={-1} className="text-xl font-medium outline-none">
            {showGraph ? r("graphTitle") : common("howToPlay")}
          </h2>
        )}
        {phase === "intro" && (
          <>
            <p>{t("strategy.routeDesc")}</p>
            <ul className="list-disc space-y-3 ps-6">
              <li>{r("moveRule")}</li>
              <li>{r("costRule")}</li>
              <li>{r("removeRule")}</li>
              <li>{r("scoreRule")}</li>
              {currentLevel === 1 && <li>{r("practiceRule")}</li>}
              <li>{r("formalRule", { level: currentLevel, count: total })}</li>
            </ul>
            {currentLevel === 1 && <button type="button" data-modal-autofocus className={button + " " + styles.begin} onClick={() => setPhase("practice")}>
              {t("startPractice")}
            </button>}
          </>
        )}
        {showGraph && (
          <RouteGraph key={practice ? "practice" : question.id} graph={practice ? practiceGraph : question}
            practice={practice} onFinish={finish} onInterrupted={interrupt} />
        )}
        {phase === "interrupted" && (
          <div className="space-y-4 text-center">
            <p role="status">{r("interrupted")}</p>
            <button type="button" className={button} onClick={() => setPhase("active")}>{r("retry")}</button>
          </div>
        )}
        {phase === "result" && (
          <RouteResultPanel results={results} level={currentLevel} dateOfBirth={dateOfBirth} onComplete={onComplete}
            onNext={quest || currentLevel === 3 ? undefined : () => {
              const next = currentLevel === 1 ? 2 : 3;
              setCurrentLevel(next);
              setQuestions(shuffle(routeBank[next]));
              setResults([]);
              setPhase("intro");
            }} />
        )}
        {practice && (
          <div className={styles.footer}>
            <CognitiveTestReadyButton disabled={currentLevel === 1 && phase !== "ready"} onClick={begin}>
              {r("ready")}
            </CognitiveTestReadyButton>
          </div>
        )}
      </div>
    </CognitiveTestFrame>
  );
}
