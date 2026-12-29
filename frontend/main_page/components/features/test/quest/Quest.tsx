"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import BrainpowerPanel from "@/components/features/dashboard/BrainpowerPanel";
import TestRunner from "../TestRunner";
import TestTab from "../TestTab";
import WorldMenu from "./WorldMenu";
import WorldMap from "./WorldMap";
import QuestCompletion from "./QuestCompletion";
import MixedChallenge from "./MixedChallenge";
import { QuestRunContext, type QuestResult } from "./QuestRunContext";
import { QUEST_WORLDS, type QuestStage, type QuestWorld } from "./questWorlds";
import { useQuestProgress } from "./useQuestProgress";
import styles from "./Quest.module.css";

export default function Quest() {
  const { state, failed, retry, complete } = useQuestProgress();
  const t = useTranslations("test");
  const [world, setWorld] = useState<QuestWorld | null>(null);
  const [run, setRun] = useState<QuestStage | null>(null);
  const [result, setResult] = useState<{ stage: QuestStage; score: QuestResult } | null>(null);
  const [practice, setPractice] = useState(false);
  const [lastWorld, setLastWorld] = useState(1);

  function selectWorld(selected: QuestWorld) {
    setLastWorld(selected.number);
    setWorld(selected);
  }

  function play(stage: QuestStage) {
    setResult(null);
    setRun(stage);
  }

  function finish(score: QuestResult) {
    if (!run) return;
    setResult({ stage: run, score });
    setRun(null);
  }

  function nextLevel() {
    if (!result) return;
    setResult(null);
    const next = result.stage.number + 1;
    const nextWorld = QUEST_WORLDS.find(item => item.stages.some(stage => stage.number === next));
    if (!nextWorld) {
      setWorld(null);
      return;
    }
    selectWorld(nextWorld);
    play(nextWorld.stages.find(stage => stage.number === next)!);
  }

  if (!state) {
    return (
      <div className="font-app-body py-8 text-center text-sky-800" role="status">
        {failed ? (
          <button type="button" onClick={retry} className={styles.practice}>{t("quest.retryProgress")}</button>
        ) : t("quest.loadingProgress")}
      </div>
    );
  }

  const { progress, scores } = state;
  if (practice) {
    return (
      <>
        <button type="button" className={styles.practice} onClick={() => setPractice(false)}>{t("quest.back")}</button>
        <TestTab />
      </>
    );
  }

  return (
    <div className={`${styles.layout} font-app-body`}>
      <h1 className="sr-only">{t("title")}</h1>
      {world ? (
        <WorldMap world={world} progress={progress} onBack={() => setWorld(null)}
          onPlay={play} />
      ) : (
        <WorldMenu progress={progress} onSelect={selectWorld} lastWorld={lastWorld} onPractice={() => setPractice(true)} />
      )}
      <BrainpowerPanel scores={scores} dashboardLayout />
      {result && (
        <QuestCompletion
          stage={result.stage}
          score={result.score}
          onSave={complete}
          onClose={() => setResult(null)}
          onNext={nextLevel}
          onRetry={result.stage.mixed ? () => play(result.stage) : undefined}
        />
      )}
      {run && (
        <QuestRunContext.Provider value={finish}>
          {run.mixed ? (
            <MixedChallenge stage={run} onFinish={finish} onClose={() => setRun(null)} />
          ) : (
            <TestRunner game={run.tasks[0].game} level={run.level} onComplete={() => setRun(null)} />
          )}
        </QuestRunContext.Provider>
      )}
    </div>
  );
}
