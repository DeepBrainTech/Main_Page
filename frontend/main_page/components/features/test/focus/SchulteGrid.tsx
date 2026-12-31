"use client";

import { useMixedQuestion } from "../quest/QuestRunContext";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { TestLevel } from "../testGames";
import CognitiveTestFrame from "../test-ui/CognitiveTestFrame";
import CognitiveTestReadyButton from "../test-ui/CognitiveTestReadyButton";
import SchulteResultPanel from "./SchulteResultPanel";
import { createGrid, gridCount, gridSizes, schulteReport, type GridTrial } from "./schulteMetrics";
import styles from "./SchulteGrid.module.css";

function NumberGrid({ cells, practice, onComplete, onRestart }: {
  cells: number[];
  practice: boolean;
  onComplete: (trial: GridTrial) => void;
  onRestart: () => void;
}) {
  const t = useTranslations("test.focus");
  const [target, setTarget] = useState(1);
  const [wrong, setWrong] = useState<number | null>(null);
  const [trial, setTrial] = useState<GridTrial | null>(null);
  const start = useRef<number | null>(null);
  const errors = useRef(0);
  const size = Math.sqrt(cells.length);

  useLayoutEffect(() => {
    if (practice) return;
    // Leave a paint between mounting the board and starting the clock.
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => { start.current = performance.now(); });
    });
    return () => cancelAnimationFrame(frame);
  }, [practice]);

  useEffect(() => {
    if (practice || trial) return;
    const orientation = screen.orientation;
    orientation?.addEventListener("change", onRestart);
    return () => orientation?.removeEventListener("change", onRestart);
  }, [practice, trial, onRestart]);

  useEffect(() => {
    if (!trial) return;
    const delay = matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : 570;
    const timer = window.setTimeout(() => onComplete(trial), delay);
    return () => window.clearTimeout(timer);
  }, [trial, onComplete]);

  function select(value: number) {
    if (trial || (!practice && start.current === null)) return;
    if (value !== target) {
      errors.current++;
      setWrong(value);
      return;
    }
    setWrong(null);
    setTarget(target + 1);
    if (value === cells.length) {
      setTrial({ seconds: practice ? 0 : (performance.now() - start.current!) / 1000, errors: errors.current });
    }
  }

  return (
    <div className={styles.board}>
      <div className={styles.grid} data-size={size} data-complete={!!trial}
        style={{ gridTemplateColumns: `repeat(${size}, minmax(0, 1fr))` }}>
        {cells.map(value => (
          <button key={value} type="button" disabled={!!trial} onClick={() => select(value)}
            className={styles.cell} data-selected={value < target}
            data-wrong={!trial && (value === wrong || (practice && wrong !== null && value === target))}>
            {value}
          </button>
        ))}
      </div>
      <p aria-live="polite" className="text-[#8c919c]">
        {t("schulteTarget", { current: Math.min(target, cells.length), total: cells.length })}
      </p>
    </div>
  );
}

export default function SchulteGrid({ onComplete, level = 1, dateOfBirth }: {
  onComplete: () => void;
  level?: TestLevel;
  dateOfBirth?: string | null;
}) {
  const mixed = useMixedQuestion();
  const t = useTranslations("test.focus");
  const game = useTranslations("gameDetails");
  const test = useTranslations("test");
  const [practice, setPractice] = useState(!mixed);
  const [passed, setPassed] = useState(false);
  const [cells, setCells] = useState(() => practice && level !== 1 ? [] : createGrid(practice ? 2 : gridSizes[level], []));
  const [trials, setTrials] = useState<GridTrial[]>([]);
  const layouts = useRef<number[][]>(practice ? [] : [cells]);
  const practiceHeading = useRef<HTMLHeadingElement>(null);
  const finished = trials.length === gridCount;

  useLayoutEffect(() => {
    if (passed && practice) practiceHeading.current?.focus({ preventScroll: true });
  }, [passed, practice]);

  function nextGrid() {
    const grid = createGrid(gridSizes[level], layouts.current);
    layouts.current.push(grid);
    setCells(grid);
    setPractice(false);
  }

  function finishGrid(trial: GridTrial) {
    if (practice) {
      setPassed(true);
      return;
    }
    if (mixed) return mixed.answer(trial.errors === 0);
    setTrials([...trials, trial]);
    if (trials.length + 1 < gridCount) nextGrid();
  }

  return (
    <CognitiveTestFrame title={t("schulteTitle")} current={trials.length} total={gridCount}
      practice={practice} hideTitle={!practice} contentClassName={styles.content} onClose={onComplete}>
      {finished ? (
        <SchulteResultPanel level={level} report={schulteReport(level, trials, dateOfBirth)} onClose={onComplete} />
      ) : (
        <div className={styles.task} data-practice={practice}>
          {practice && (
            <div className="w-full space-y-3">
              <h2 ref={practiceHeading} tabIndex={-1} className="text-xl font-medium leading-[normal] outline-none">{game("howToPlay")}</h2>
              {level !== 1 && <p>{t("schulteLevel", { level, size: `${gridSizes[level]} × ${gridSizes[level]}` })}</p>}
              <p>{level === 1 ? t("schulteDesc") : t("schulteRules", { count: gridCount, total: gridSizes[level] ** 2 })}</p>
            </div>
          )}
          {cells.length > 0 && <NumberGrid key={cells.join(",")} cells={cells} practice={practice}
            onComplete={finishGrid} onRestart={nextGrid} />}
          {practice && (
            <CognitiveTestReadyButton disabled={level === 1 && !passed} onClick={nextGrid}>
              {test("reaction.readyButton")}
            </CognitiveTestReadyButton>
          )}
        </div>
      )}
    </CognitiveTestFrame>
  );
}
