"use client";

import { useMixedQuestion, QuestRunContext } from "../quest/QuestRunContext";

import { useContext, useEffect, useLayoutEffect, useReducer, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import type { TestLevel } from "../testGames";
import CognitiveTestFrame from "../test-ui/CognitiveTestFrame";
import CognitiveTestReadyButton from "../test-ui/CognitiveTestReadyButton";
import { ageFromBirthday } from "../test-ui/testAge";
import { fullScreenGoldButtonClass, fullScreenMainButtonClass } from "../test-ui/testTheme";
import HanoiBoard from "./HanoiBoard";
import HanoiResultPanel from "./HanoiResultPanel";
import { createHanoiState, getHanoiAgeGroup, HANOI_AGE_GROUPS, HANOI_LEVELS, HANOI_TIME_LIMIT_MS, hanoiReducer, type HanoiAgeGroup } from "./hanoiRules";
import styles from "./HanoiPlanning.module.css";

const goldButton = `${fullScreenMainButtonClass} ${fullScreenGoldButtonClass}`;

export default function HanoiPlanning({ onComplete, dateOfBirth, level = 1 }: {
  onComplete: () => void;
  dateOfBirth?: string | null;
  level?: TestLevel;
}) {
  const mixed = useMixedQuestion();
  const t = useTranslations("test");
  const h = useTranslations("test.strategy.hanoi");
  const common = useTranslations("gameDetails");
  const [state, dispatch] = useReducer(hanoiReducer, level, initial => {
    const state = createHanoiState(initial);
    return mixed ? hanoiReducer({ ...state, phase: "practiced" }, { type: "begin", now: performance.now() }) : state;
  });
  const [selectedAgeGroup, setSelectedAgeGroup] = useState<HanoiAgeGroup | null>(null);
  const { phase, board, levelIndex, startedAt, results } = state;
  const heading = useRef<HTMLHeadingElement>(null);
  const active = phase === "active";
  const practice = phase === "intro" || phase === "practice" || phase === "practiced";

  useEffect(() => {
    if (phase === "practice" || phase === "practiced" || phase === "active" || phase === "result") heading.current?.focus();
  }, [phase]);

  useLayoutEffect(() => {
    if (!active) return;
    const deadline = startedAt + HANOI_TIME_LIMIT_MS;
    let timer: number;
    const checkTime = () => {
      const now = performance.now();
      if (now >= deadline) dispatch({ type: "timeout", now });
      else timer = window.setTimeout(checkTime, deadline - now);
    };
    const interrupt = () => dispatch({ type: "interrupt", now: performance.now() });
    checkTime();
    window.addEventListener("pagehide", interrupt);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pagehide", interrupt);
    };
  }, [active, startedAt]);

  const result = results[HANOI_LEVELS[levelIndex]];
  useEffect(() => {
    if (mixed && phase === "result" && result && result.status !== "invalid") {
      mixed.answer(result.status === "completed");
    }
  }, [mixed, phase, result]);
  const finalLevel = levelIndex + 1 === HANOI_LEVELS.length;
  const completedResults = Object.values(results);
  const showAllResults = finalLevel && completedResults.length > 1 && result?.status !== "invalid";
  const visibleResults = showAllResults ? completedResults : result ? [result] : [];
  const profileAge = ageFromBirthday(dateOfBirth);
  const needsAgeGroup = profileAge === null || profileAge < 0;
  const ageGroup = needsAgeGroup ? selectedAgeGroup : getHanoiAgeGroup(profileAge);
  const quest = useContext(QuestRunContext);

  return (
    <CognitiveTestFrame
      title={t("strategy.hanoiTitle")}
      current={practice ? 0 : levelIndex + 1}
      total={HANOI_LEVELS.length}
      practice={practice}
      onClose={onComplete}
    >
      {phase === "result" && result ? (
        <HanoiResultPanel result={result} ageGroup={ageGroup} needsAgeGroup={needsAgeGroup}
          previous={visibleResults.filter(item => item.disks !== result.disks)}
          controls={<>
          {needsAgeGroup && visibleResults.some((item) => item.status === "completed") && (
            <label className="flex max-w-sm flex-col gap-2 text-sm font-medium">
              {h("chooseAgeGroup")}
              <select
                className="min-h-11 rounded-lg border border-[#8c919c] bg-white px-3"
                value={selectedAgeGroup ?? ""}
                onChange={(event) => {
                  const value = event.target.value;
                  setSelectedAgeGroup(HANOI_AGE_GROUPS.find(({ id }) => id === value)?.id ?? null);
                }}
              >
                <option value="" disabled>{h("ageGroupPlaceholder")}</option>
                {HANOI_AGE_GROUPS.map(({ id }) => <option key={id} value={id}>{h(`ageGroups.${id}`)}</option>)}
              </select>
            </label>
          )}
          </>}
          note={finalLevel && result.status !== "invalid" && h("benchmarkNote")}>
            {result.status === "invalid" ? (
              <button type="button" onClick={() => dispatch({ type: "retry", now: performance.now() })}>
                {h("retry")}
              </button>
            ) : (
              <>
                <button type="button" onClick={onComplete}>{h("done")}</button>
                {!quest && !finalLevel && (
                  <button type="button" onClick={() => dispatch({ type: "begin", now: performance.now() })}>
                    {h("nextLevel")}
                  </button>
                )}
              </>
            )}
        </HanoiResultPanel>
      ) : (
        <div className={styles.content}>
          <div className={styles.instructions}>
            <h2 ref={heading} tabIndex={-1} className="text-xl font-medium outline-none">
              {practice ? common("howToPlay") : h("goal")}
            </h2>
            {phase === "intro" ? (
              <>
                <p>{t("strategy.hanoiDesc")}</p>
                <ul className="list-disc space-y-3 ps-6">
                  {(["oneDisk", "topDisk", "largerDisk", "practiceRule", "testRule", "scoringRule"] as const)
                    .map((rule) => <li key={rule}>{h(rule)}</li>)}
                </ul>
              </>
            ) : practice ? (
              <p>{h.rich("practiceGoal", { peg: (text) => <strong className="font-semibold">{text}</strong> })}</p>
            ) : (
              <p>{h("levelInstruction", { level: levelIndex + 1, disks: HANOI_LEVELS[levelIndex] })}</p>
            )}
          </div>

          {phase === "intro" ? (
            <button type="button" data-modal-autofocus className={`${goldButton} ${styles.practiceStart}`} onClick={() => dispatch({ type: "practice" })}>
              {t("startPractice")}
            </button>
          ) : (
            <div className={styles.play} data-formal={!practice}>
              <HanoiBoard
                key={practice ? "practice" : levelIndex}
                pegs={board.pegs}
                selected={board.selected}
                enabled={phase === "practice" || active}
                onSelect={(peg, input, disk) => dispatch({ type: "select", peg, input, disk, now: performance.now() })}
              />
              <div className={styles.counters} aria-live="polite">
                <span>{h.rich("moves", { value: board.moves, count: (value) => <strong>{value}</strong> })}</span>
                <span>{h.rich("violations", { value: board.violations, count: (value) => <strong>{value}</strong> })}</span>
              </div>
              {board.illegal && <p role="status" className={styles.feedback}>{h(practice ? "practiceIllegal" : "illegal")}</p>}
              {phase === "practiced" && <p role="status">{h("practiceComplete")}</p>}
            </div>
          )}

          {practice && (
            <div className={styles.footer}>
              <CognitiveTestReadyButton
                disabled={phase !== "practiced"}
                onClick={() => dispatch({ type: "begin", now: performance.now() })}
              >
                {h("readyToGo")}
              </CognitiveTestReadyButton>
            </div>
          )}
        </div>
      )}
    </CognitiveTestFrame>
  );
}
