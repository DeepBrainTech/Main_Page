import Image from "next/image";
import { useStroopFruits } from "../focus/stroopFruits";
import { useTranslations } from "next-intl";
import { TEST_DIMENSION_ICON_SRC, TEST_DIMENSION_RING } from "../testDimensionAssets";
import { choiceKeys, choiceLevels } from "../reaction/choiceReactionMetrics";
import CognitiveTestFrame from "../test-ui/CognitiveTestFrame";
import CognitiveTestReadyButton from "../test-ui/CognitiveTestReadyButton";
import Countdown from "../test-ui/Countdown";
import { fullScreenGoldButtonClass, fullScreenMainButtonClass } from "../test-ui/testTheme";
import type { ChallengeGroup, QuestStage } from "./questWorlds";
import styles from "./ChallengeIntro.module.css";

function SkillIcon({ dimension }: Pick<ChallengeGroup, "dimension">) {
  return <Image src={TEST_DIMENSION_ICON_SRC[dimension]} width={44} height={44} alt=""
    style={{ backgroundColor: TEST_DIMENSION_RING[dimension] }} />;
}

function Instructions({ group, level }: { group: ChallengeGroup; level: QuestStage["level"] }) {
  const t = useTranslations("test");
  const { game } = group;
  switch (game.title) {
    case "memory.nBackTitle":
      return <>
        <p>{t("quest.challenge.nBack", { level, match: t("memory.answerSame") })}</p>
        <div className={styles.example} aria-hidden="true">
          {Array.from({ length: level + 1 }, (_, step) => (
            <div key={step}>
              {Array.from({ length: 9 }, (_, i) => (
                <span key={i} data-lit={i === (step === level ? 1 : 1 + step * 3)} />
              ))}
            </div>
          ))}
        </div>
        <p className={styles.hint}>{t("quest.challenge.example", { match: t("memory.answerSame") })}</p>
      </>;
    case "focus.flankerTitle":
      return <p>{t(level === 1 ? "focus.flankerDesc" : `focus.flankerMappings.${level}`)}</p>;
    case "focus.stroopTitle":
      return <p>{t(`focus.stroopPrompts.${level}`)}</p>;
    case "memory.cdTitle":
      return <p>{t(game.description)} {t(level === 1 ? "memory.cdColorChange" : "memory.cdPositionChange")}</p>;
    case "gameHub.reactionClick":
      return <p>{t("quest.challenge.simple")} {t("reaction.changedInput")}</p>;
    case "reaction.choiceTitle":
      return <>
        <p>{t(`reaction.${choiceLevels[level].prompt}`)}</p>
        <ul className={styles.keys}>
          {choiceLevels[level].targets.map(item => (
            <li key={item.direction}>
              <kbd>{choiceKeys[item.direction].key.toUpperCase()} / {choiceKeys[item.direction].arrow}</kbd>
              {" = "}{t(`reaction.${item.label}`)}
            </li>
          ))}
        </ul>
      </>;
    case "strategy.hanoiTitle":
      return <p>{t("strategy.hanoi.goal")}. {t("strategy.hanoi.oneDisk")} {t("strategy.hanoi.topDisk")} {t("strategy.hanoi.largerDisk")}</p>;
    case "strategy.londonTitle":
      return <p>{t(game.description)} {t("strategy.london.moveOne")}</p>;
    case "strategy.routeTitle":
      return <p>{t(game.description)} {t("strategy.route.moveRule")} {t("strategy.route.removeRule")}</p>;
    default:
      return <p>{t(game.description)}</p>;
  }
}

interface Props {
  groups: ChallengeGroup[];
  stage: QuestStage;
  index: number;
  phase: "overview" | "ready" | "countdown";
  seconds: number;
  onContinue: () => void;
  onClose: () => void;
}

export default function ChallengeIntro({ stage, groups, index, phase, seconds, onContinue, onClose }: Props) {
  const t = useTranslations("test");
  const dimension = useTranslations("dimensions");
  const overview = phase === "overview";
  const group = groups[index];
  const needsFruit = stage.level === 1 && group.game.title === "focus.stroopTitle";
  const fruit = useStroopFruits(needsFruit ||
    (overview && stage.level === 1 && groups.some(item => item.game.title === "focus.stroopTitle")));
  const title = overview ? t(`quest.stages.${stage.number}`) : t(group.game.title);
  return (
    <CognitiveTestFrame title={title} hideTitle current={overview ? 0 : index + 1} total={groups.length}
      practice={false} onClose={onClose}>
      <div className={styles.page} data-challenge-phase={phase}>
        <div className={styles.heading}>
          <span>{overview ? t("gameHub.level", { level: stage.number }) : t("quest.challenge.group", { number: index + 1 })}</span>
          <h2>{title}</h2>
        </div>
        {overview ? (
          <>
            <p>{t("quest.challenge.overview", { count: groups.length })}</p>
            <ol className={styles.games}>
              {groups.map(({ game, dimension: skill }) => (
                <li key={game.title}>
                  <SkillIcon dimension={skill} />
                  <div><span>{dimension(skill)}</span><strong>{t(game.title)}</strong></div>
                </li>
              ))}
            </ol>
            <button type="button" data-modal-autofocus className={`${fullScreenMainButtonClass} ${fullScreenGoldButtonClass}`}
              onClick={onContinue}>{t("quest.challenge.start")}</button>
          </>
        ) : phase === "countdown" ? (
          <div role="status"><Countdown seconds={seconds} /></div>
        ) : (
          <>
            <div className={styles.badge}>
              <SkillIcon dimension={group.dimension} />
              {dimension(group.dimension)}
              <span>{t(group.game.title === "memory.nBackTitle" ? "quest.challenge.comparisons" : "quest.challenge.rounds", { count: group.rounds })}</span>
            </div>
            <div className={styles.instructions}><Instructions group={group} level={stage.level} /></div>
            {fruit.failed ? (
              <button type="button" className={`${fullScreenMainButtonClass} ${fullScreenGoldButtonClass}`} onClick={fruit.retry}>
                {t("focus.stroopRetry")}
              </button>
            ) : (
              <CognitiveTestReadyButton disabled={!fruit.ready} onClick={onContinue}>
                {fruit.ready ? t("reaction.readyButton") : t("focus.loading")}
              </CognitiveTestReadyButton>
            )}
          </>
        )}
      </div>
    </CognitiveTestFrame>
  );
}
