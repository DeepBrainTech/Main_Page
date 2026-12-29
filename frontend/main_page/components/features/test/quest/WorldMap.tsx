import { useLayoutEffect, useRef } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import type { QuestStage, QuestWorld } from "./questWorlds";
import styles from "./Quest.module.css";

interface WorldMapProps {
  world: QuestWorld;
  progress: number[];
  onPlay: (stage: QuestStage) => void;
  onBack: () => void;
}

const basecampDecor = [
  ["2", 16, 29], ["3", 26, 26], ["3", 78, 32], ["1", 77, 37],
  ["3", 28, 46], ["1", 27, 52], ["3", 76, 58], ["2", 76, 65],
  ["3", 24, 74], ["2", 16, 79], ["3", 81, 86], ["1", 85, 90], ["3", 33, 94],
] as const;

export default function WorldMap({ world, progress, onPlay, onBack }: WorldMapProps) {
  const t = useTranslations("test.quest");
  const test = useTranslations("test");
  const dimension = useTranslations("dimensions");
  const map = useRef<HTMLDivElement>(null);
  const current = Math.min(progress.length + 1, world.number * world.stages.length);

  useLayoutEffect(() => {
    const panel = map.current;
    const target = panel?.querySelector<HTMLButtonElement>("[aria-current]");
    if (panel && target) {
      panel.scrollIntoView({ block: "nearest" });
      panel.scrollTop = target.offsetTop - panel.clientHeight * 0.6;
    }
  }, [current, world]);

  return (
    <section className={styles.map} data-world={world.number} aria-label={t(`worlds.${world.number}`)}>
      <div className={styles.track} ref={map}>
        <div className={styles.landscape}>
          <Image unoptimized width={1714} height={4096} className={styles.background} alt="" src={`/test/quest/world-${world.number}.webp`} />
          {world.number === 1 && basecampDecor.map(([asset, x, y]) => (
            <Image unoptimized width={320} height={280} key={y} className={styles.decor} src={`/test/quest/${asset}.webp`} alt=""
              style={{ left: `${x}%`, top: `${y}%`, width: asset === "1" ? "18%" : asset === "2" ? "10%" : "7%" }} />
          ))}
          {world.stages.map((stage, index) => {
            const boss = index === 6;
            const stars = progress[stage.number - 1];
            const locked = stage.number > progress.length + 1;
            const marker = world.number === 5 ? ["blue", "yellow", "TechLevelRed1"][index % 3] : world.marker;
            const title = `${t("level")} ${stage.number} · ${t(`stages.${stage.number}`)}`;
            const details = stage.tasks.map(item => {
              const games = (item.options ?? [item.game]).map(game => test(game.title)).join(" / ");
              const level = item.game.singleLevel || (item.options?.length ?? 0) > 1 ? "" : ` \u00b7 ${test("gameHub.level", { level: stage.level })}`;
              return `${dimension(item.dimension)} \u00b7 ${games}${level}`;
            }).join("\n");
            return (
              <button
                key={stage.number}
                type="button"
                className={styles.stage}
                data-boss={boss}
                style={{
                  left: `${boss ? 50 : world.positions[index]}%`,
                  top: `${boss ? 21 : (world.number === 6 ? 92 : 94) - index * 12.4}%`,
                }}
                aria-current={stage.number === current ? "step" : undefined}
                aria-label={`${title} · ${locked ? t("locked") : details}`}
                title={`${title}\n${details}`}
                disabled={locked}
                onClick={() => onPlay(stage)}
              >
                {!boss && marker && <Image unoptimized width={320} height={280} alt="" src={`/test/quest/${marker}.webp`} />}
                {stars !== undefined && (
                  <span className={styles.stars} role="img" aria-label={test("reaction.stars", { count: stars })}>
                    {[1, 2, 3].map(value => (
                      <span key={value} aria-hidden="true" style={{ color: value <= stars ? "#ffda55" : "#683113" }}>★</span>
                    ))}
                  </span>
                )}
                <span className={styles.label}>{t("level")}</span>
                <span className={styles.number}>{stage.number}</span>
              </button>
            );
          })}
        </div>
      </div>
      <button type="button" className={styles.back} onClick={onBack}>
        <Image unoptimized width={21} height={18} alt="" src="/test/quest/Union.svg" />{t("back")}
      </button>
      <span className={styles.tag} style={{ background: world.tag, borderColor: world.border }}>
        <Image unoptimized width={8} height={8} alt="" src={`/test/quest/Ellipse${1194 + world.number}.svg`} />
        {t(`worlds.${world.number}`)}
        <Image unoptimized width={8} height={8} alt="" src={`/test/quest/Ellipse${1194 + world.number}.svg`} />
      </span>
    </section>
  );
}
