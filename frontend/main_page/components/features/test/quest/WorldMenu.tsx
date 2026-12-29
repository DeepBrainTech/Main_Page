import { useLayoutEffect, useRef, type CSSProperties } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { QUEST_WORLDS, type QuestWorld } from "./questWorlds";
import styles from "./Quest.module.css";

const artwork = [
  ["1", "2", "3"],
  ["4", "6", "35", "25", "14"],
  ["MushroomLevel1", "Object", "Object1"],
  ["5", "7", "8"],
  ["TechWires1", "TechLevelRed1", "TechMicrochips1"],
  ["SteampunkFurnaceIndividual1", "SteampunkLevel1", "SteampunkGearsIndividual1"],
];

interface WorldMenuProps {
  progress: number[];
  lastWorld: number;
  onSelect: (world: QuestWorld) => void;
  onPractice: () => void;
}

export default function WorldMenu({ progress, lastWorld, onSelect, onPractice }: WorldMenuProps) {
  const t = useTranslations("test.quest");
  const menu = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const card = menu.current?.querySelector<HTMLButtonElement>(`[data-world="${lastWorld}"]`);
    if (card && lastWorld > 1) card.scrollIntoView({ block: "nearest" });
  }, [lastWorld]);

  return (
    <div className={styles.menu} ref={menu}>
      {QUEST_WORLDS.map(world => {
        const start = world.stages[0].number - 1;
        const locked = start > progress.length;
        const completed = Math.max(0, Math.min(progress.length - start, world.stages.length));
        const percent = Math.round(completed * 100 / world.stages.length);
        return (
          <button
            key={world.number}
            type="button"
            className={styles.card}
            data-world={world.number}
            disabled={locked}
            style={{ backgroundColor: world.color, "--accent": world.color } as CSSProperties}
            onClick={() => onSelect(world)}
          >
            <span className={styles.summary}>
              <span>{t("world", { number: world.number })}</span>
              <span className={styles.title}>{t(`worlds.${world.number}`)}</span>
              {!locked && (
                <span className={styles.progress}>
                  <progress max={100} value={percent} aria-label={t(`worlds.${world.number}`)} />
                  {percent}%
                </span>
              )}
              {locked ? (
                <span className={styles.lock}><Image unoptimized width={20} height={20} alt="" src="/test/quest/lock.svg" />{t("locked")}</span>
              ) : (
                <span className={styles.continue}>{t("continue")}</span>
              )}
            </span>
            <span className={styles.art} aria-hidden="true">
              {artwork[world.number - 1].map(asset => (
                <Image unoptimized width={320} height={280} key={asset} alt="" src={`/test/quest/${asset}.webp`} />
              ))}
            </span>
          </button>
        );
      })}
      <button type="button" className={styles.practice} onClick={onPractice}>{t("practice")}</button>
    </div>
  );
}
