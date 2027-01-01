"use client";

import { useMixedQuestion, QuestRunContext } from "../quest/QuestRunContext";

import { useContext, useLayoutEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { TestLevel } from "../testGames";
import CognitiveTestFrame from "../test-ui/CognitiveTestFrame";
import CognitiveTestReadyButton from "../test-ui/CognitiveTestReadyButton";
import { fullScreenGoldButtonClass, fullScreenMainButtonClass } from "../test-ui/testTheme";
import LondonBoard from "./LondonBoard";
import LondonResultPanel from "./LondonResultPanel";
import {
  createTrial, finishTrial, getLondonPuzzles, LONDON_LEVELS, practicePuzzle, selectPeg,
  type LondonResult, type Trial,
} from "./londonRules";
import styles from "./LondonPlanning.module.css";

const goldButton = `${fullScreenMainButtonClass} ${fullScreenGoldButtonClass}`;

export default function LondonPlanning({ onComplete, dateOfBirth, level = 1 }: {
  onComplete: () => void;
  dateOfBirth?: string | null;
  level?: TestLevel;
}) {
  const mixed = useMixedQuestion();
  const t = useTranslations("test");
  const l = useTranslations("test.strategy.london");
  const common = useTranslations("gameDetails");
  const quest = useContext(QuestRunContext);
  const [currentLevel, setCurrentLevel] = useState(level);
  const [phase, setPhase] = useState<"intro" | "practice" | "practiced" | "active" | "result">(mixed ? "active" : "intro");
  const [puzzles, setPuzzles] = useState(() => mixed ? getLondonPuzzles(level) : []);
  const [trial, setTrial] = useState<Trial | null>(() => mixed ? createTrial(puzzles[0]) : null);
  const [results, setResults] = useState<LondonResult[]>([]);
  const [notice, setNotice] = useState<"incomplete" | "retry" | null>(null);
  const onset = useRef(0);
  const heading = useRef<HTMLHeadingElement>(null);
  const practice = phase !== "active" && phase !== "result";
  const { capacities, problems } = LONDON_LEVELS[currentLevel];

  useLayoutEffect(() => {
    if (phase === "active" || phase === "practice") onset.current = performance.now();
    if (phase !== "intro" && phase !== "result") heading.current?.focus({ preventScroll: true });
  }, [phase, results.length, trial?.puzzle]);

  function begin() {
    const next = getLondonPuzzles(currentLevel);
    setPuzzles(next);
    setResults([]);
    setNotice(null);
    setPhase("active");
    setTrial(createTrial(next[0]));
  }

  function select(peg: number) {
    if (!trial || (phase !== "practice" && phase !== "active")) return;
    const now = performance.now();
    const next = selectPeg(trial, peg, now);
    const result = finishTrial(next, onset.current, now);
    setNotice(null);
    setTrial(next);
    if (!result) return;
    if (phase === "practice") {
      if (result.completed) setPhase("practiced");
      else {
        setTrial(createTrial({ ...practicePuzzle, capacities }));
        setNotice("retry");
      }
      return;
    }
    if (mixed) return mixed.answer(result.completed);
    const completed = [...results, { ...result, level: currentLevel, number: results.length + 1 }];
    setResults(completed);
    if (completed.length === puzzles.length) {
      setPhase("result");
    } else {
      setTrial(createTrial(puzzles[completed.length]));
      if (!result.completed) setNotice("incomplete");
    }
  }

  return (
    <CognitiveTestFrame title={t("strategy.londonTitle")} current={practice ? 0 : Math.min(results.length + 1, problems.length)}
      total={problems.length} practice={practice} onClose={onComplete}>
      <div className={styles.content}>
        {phase !== "result" && (
          <h2 ref={heading} tabIndex={-1} className="text-xl font-medium outline-none">
            {practice ? common("howToPlay") : l("instruction")}
          </h2>
        )}
        {phase === "result" ? (
          <LondonResultPanel level={currentLevel} results={results} dateOfBirth={dateOfBirth} onComplete={onComplete}
            onNext={quest || currentLevel === 3 ? undefined : () => {
              setCurrentLevel(currentLevel === 1 ? 2 : 3);
              setPhase("intro");
            }} />
        ) : (
          <>
            {practice && <p>{t("strategy.londonDesc")}</p>}
            {phase === "intro" ? (
              <>
                <ul className="list-disc space-y-3 ps-6">
                  <li>{l("moveOne")}</li>
                  <li>{l("capacity", { capacities: capacities.join("/") })}</li>
                  <li>{l("plan")}</li>
                  {currentLevel === 1 && <li>{l("practice")}</li>}
                  <li>{l("formal", { level: currentLevel, balls: currentLevel + 2, count: problems.length })}</li>
                  <li>{l("scoring")}</li>
                </ul>
                {currentLevel === 1 && <button type="button" data-modal-autofocus className={`${goldButton} ${styles.start}`}
                  onClick={() => {
                    setTrial(createTrial({ ...practicePuzzle, capacities }));
                    setPhase("practice");
                  }}>
                  {t("startPractice")}
                </button>}
              </>
            ) : trial && (
              <>
                <LondonBoard key={results.length} trial={trial} enabled={phase !== "practiced"} onSelect={select} />
                {(trial.error || notice) && (
                  <p role="status" className="text-center text-sm">
                    {trial.error ? l("full") : notice && l(notice)}
                  </p>
                )}
              </>
            )}
            {practice && (
              <div className={styles.footer}>
                <CognitiveTestReadyButton disabled={currentLevel === 1 && phase !== "practiced"} onClick={begin}>
                  {l("ready")}
                </CognitiveTestReadyButton>
              </div>
            )}
          </>
        )}
      </div>
    </CognitiveTestFrame>
  );
}
