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
import { practiceGraph, graphs, type RouteResult } from "./routeRules";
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
  const [result, setResult] = useState<RouteResult | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const practice = phase === "intro" || phase === "practice" || phase === "ready";
  const showGraph = phase === "practice" || phase === "ready" || phase === "active";
  const interrupt = useCallback(() => setPhase("interrupted"), []);

  useLayoutEffect(() => {
    if (phase !== "intro" && phase !== "result") heading.current?.focus();
  }, [phase]);

  const finish = useCallback((value: RouteResult) => {
    if (practice) {
      setPhase("ready");
      return;
    }
    if (mixed) return mixed.answer(value.actual === value.optimal);
    setResult(value);
    setPhase("result");
  }, [mixed, practice]);

  function begin(nextLevel: TestLevel) {
    setCurrentLevel(nextLevel);
    setResult(null);
    setPhase("active");
  }

  return (
    <CognitiveTestFrame title={t("strategy.routeTitle")} current={practice ? 0 : 1}
      total={1} practice={practice} onClose={onComplete}>
      <div className={styles.content}>
        <h2 ref={heading} tabIndex={-1} className="text-xl font-medium outline-none">
          {phase === "result" ? r("result") : showGraph ? r("graphTitle") : common("howToPlay")}
        </h2>
        {phase === "intro" && (
          <>
            <p>{t("strategy.routeDesc")}</p>
            <ul className="list-disc space-y-3 ps-6">
              <li>{r("moveRule")}</li>
              <li>{r("costRule")}</li>
              <li>{r("scoreRule")}</li>
              <li>{r("practiceRule")}</li>
              <li>{r("formalRule", { level: currentLevel })}</li>
            </ul>
            <button type="button" data-modal-autofocus className={button + " " + styles.begin} onClick={() => setPhase("practice")}>
              {t("startPractice")}
            </button>
          </>
        )}
        {showGraph && (
          <RouteGraph key={practice ? "practice" : currentLevel} graph={practice ? practiceGraph : graphs[currentLevel]}
            practice={practice} onFinish={finish} onInterrupted={interrupt} />
        )}
        {phase === "interrupted" && (
          <div className="space-y-4 text-center">
            <p role="status">{r("interrupted")}</p>
            <button type="button" className={button} onClick={() => setPhase("active")}>{r("retry")}</button>
          </div>
        )}
        {phase === "result" && result && (
          <RouteResultPanel result={result} level={currentLevel} dateOfBirth={dateOfBirth} onComplete={onComplete}
            onNext={quest || currentLevel === 3 ? undefined : () => begin(currentLevel === 1 ? 2 : 3)} />
        )}
        {practice && (
          <div className={styles.footer}>
            <CognitiveTestReadyButton disabled={phase !== "ready"} onClick={() => begin(currentLevel)}>
              {r("ready")}
            </CognitiveTestReadyButton>
          </div>
        )}
      </div>
    </CognitiveTestFrame>
  );
}
