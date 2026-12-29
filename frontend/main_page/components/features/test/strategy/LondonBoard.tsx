import Image from "next/image";
import { useState } from "react";
import { useTranslations } from "next-intl";
import type { Ball, Trial } from "./londonRules";
import styles from "./LondonPlanning.module.css";

const colors: Record<Ball, string> = {
  R: "#cb0b0a", Y: "#f3b52a", B: "#3487d9", G: "#21873e", P: "#843ccd",
};

const pegs = [
  { name: "A", main: [1784, 60, 146], goal: [1787, 36, 87.6] },
  { name: "B", main: [1785, 60, 103], goal: [1788, 36, 61.8] },
  { name: "C", main: [1786, 60, 63], goal: [1789, 36, 37.8] },
];

function BallFace({ ball, goal, floating, preview }: {
  ball: Ball;
  goal: boolean;
  floating?: boolean;
  preview?: boolean;
}) {
  const shine = goal ? ({ B: 1779, Y: 1780, R: 1781, G: 1779, P: 1779 }[ball]) : 1778;
  const size = goal ? 9 : 15;
  return (
    <span className={styles.ball} style={{ backgroundColor: colors[ball] }}
      data-ball={ball} data-floating={floating} data-preview={preview}>
      <Image alt="" width={size} height={size} src={`/test/london/${shine}.svg`} draggable={false} />
    </span>
  );
}

export default function LondonBoard({ trial, enabled, onSelect }: {
  trial: Trial;
  enabled: boolean;
  onSelect: (peg: number) => void;
}) {
  const t = useTranslations("test.strategy.london");
  const [hover, setHover] = useState<number | null>(null);
  const { board, selected, puzzle } = trial;
  const held = selected === null ? undefined : board[selected].at(-1);
  const preview = hover !== null && hover !== selected && board[hover].length < puzzle.capacities[hover]
    ? hover : null;

  function renderPeg(index: number, goal: boolean) {
    const peg = pegs[index];
    const stack = (goal ? puzzle.goal : board)[index];
    const capacity = puzzle.capacities[index];
    const [asset, width, height] = goal ? peg.goal : peg.main;
    const label = t("peg", { peg: peg.name });
    const description = t("stack", {
      capacity, balls: stack.length ? stack.map((ball) => t(`colors.${ball}`)).join(", ") : t("empty"),
    });
    const selectedPeg = !goal && selected === index;
    const floating = !goal && held && (preview ?? selected) === index;
    const contents = (
      <>
        <span className={styles.tower} aria-hidden="true">
          <span className={styles.post} data-extended={capacity > 3 - index}>
            <Image src={`/test/london/${asset}.svg`} width={width} height={height} alt="" draggable={false} />
          </span>
          <span className={styles.stack}>
            {stack.map((ball) => selectedPeg && ball === held ? null : <BallFace key={ball} ball={ball} goal={goal} />)}
          </span>
          {floating && <BallFace ball={held} goal={false} floating preview={preview !== null} />}
        </span>
        <span aria-hidden="true">{label}</span>
      </>
    );
    if (goal) {
      return <div key={peg.name} className={styles.peg} role="img" aria-label={`${label}, ${description}`}>{contents}</div>;
    }
    return (
      <button key={peg.name} type="button" className={styles.peg} disabled={!enabled}
        aria-label={label} aria-description={description} aria-pressed={selectedPeg}
        data-london-peg={peg.name} data-stack={stack.join("")}
        onPointerEnter={(event) => { if (event.pointerType === "mouse") setHover(index); }}
        onPointerLeave={() => setHover(null)}
        onClick={(event) => {
          if (event.detail === 0) setHover(null);
          onSelect(index);
        }}
      >
        {contents}
      </button>
    );
  }

  return (
    <div className={styles.play}>
      <div className={styles.goal} role="group" aria-label={t("goal")}>
        <div className={styles.board}>{pegs.map((_, index) => renderPeg(index, true))}</div>
        <span>{t("goal")}</span>
      </div>
      <div className={styles.current}>
        <div className={styles.board} role="group" aria-label={t("current")}>
          {pegs.map((_, index) => renderPeg(index, false))}
        </div>
        <div className={styles.counters} aria-live="polite">
          <span>{t("moves")} <strong>{trial.moves}</strong></span>
          <span>{t("violations")} <strong>{trial.violations}</strong></span>
        </div>
      </div>
    </div>
  );
}
