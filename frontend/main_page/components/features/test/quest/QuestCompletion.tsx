import { useCallback, useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import { useFormatter, useTranslations } from "next-intl";
import Modal from "@/components/ui/Modal";
import { QUEST_WORLDS, type QuestStage } from "./questWorlds";
import type { QuestResult } from "./QuestRunContext";
import ResultCard from "../test-ui/ResultCard";
import styles from "./QuestCompletion.module.css";

const assets = "/test/quest/complete";

interface QuestCompletionProps {
  stage: QuestStage;
  score: QuestResult;
  onSave: (level: number, stars: number) => Promise<number>;
  onClose: () => void;
  onNext: () => void;
  onRetry?: () => void;
}

export default function QuestCompletion({ stage, score, onSave, onClose, onNext, onRetry }: QuestCompletionProps) {
  const t = useTranslations("test.quest.result");
  const test = useTranslations("test");
  const format = useFormatter();
  const titleId = useId();
  const [coins, setCoins] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  const requested = useRef(false);

  const claim = useCallback(() => {
    setFailed(false);
    onSave(stage.number, score.stars ?? 0).then(setCoins).catch(() => setFailed(true));
  }, [onSave, stage.number, score.stars]);

  useEffect(() => {
    if (requested.current) return;
    requested.current = true;
    claim();
  }, [claim]);

  const time = (ms: number | null) => ms === null ? t("unavailable") :
    format.number(ms, { style: "unit", unit: "millisecond", maximumFractionDigits: 0 });
  const summary = [
    { label: t("accuracy"), value: format.number(score.correct / score.total, { style: "percent" }) },
    { label: t("correct"), value: `${score.correct} / ${score.total}` },
    { label: t("averageTime"), value: time(score.averageMs) },
  ];
  const details = score.details ?? [
    { label: t("incorrect"), value: String(score.total - score.correct) },
    ...(score.fastest == null ? [] : [{ label: t("fastest"), value: time(score.fastest) }]),
    ...(score.slowest == null ? [] : [{ label: t("slowest"), value: time(score.slowest) }]),
  ];
  const last = stage.number === QUEST_WORLDS.at(-1)?.stages.at(-1)?.number;
  const level = test("gameHub.level", { level: stage.number });
  const name = stage.mixed ? test(`quest.stages.${stage.number}`) : test(stage.tasks[0].game.title);

  return (
    <Modal fullScreen labelledBy={titleId} onClose={onClose} busy={coins === null && !failed} className={styles.dialog}>
      <div className={`${styles.page} font-app-body`}>
        <div className={styles.header}>
          <button type="button" onClick={onClose} disabled={coins === null && !failed} aria-label={test("quest.backToMap")}>
            <Image src={`${assets}/RegularIcons.svg`} alt="" width={20} height={20} />
          </button>
          <progress value={score.total} max={score.total} aria-label={test("questionProgress", { current: score.total, total: score.total })} />
          <span>{score.total}/{score.total}</span>
        </div>
        <ResultCard titleId={titleId} title={`${level} · ${name}`} stars={score.stars}
          {...(score.presentation ?? {
            summary: summary.map(({ label, value }) => [label, value]),
            details: details.map(({ label, value }) => [label, value]),
          })}
          reward={<>
            <span>{t("rewards")}</span>
            <span aria-live="polite">
              {failed ? <button type="button" onClick={claim}>{t("retry")}</button> : (
                <><Image src={`${assets}/Group981.svg`} alt="" width={20} height={21} />{coins ?? "…"}</>
              )}
            </span>
          </>}>
          <button type="button" onClick={onNext} disabled={coins === null}>
            {last ? t("finish") : t("next", { level: stage.number + 1 })}
          </button>
          {onRetry && score.stars === 0 && (
            <button type="button" disabled={coins === null} onClick={onRetry}>{test("quest.challenge.retry")}</button>
          )}
        </ResultCard>
      </div>
    </Modal>
  );
}
