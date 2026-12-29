import Image from "next/image";
import { useTranslations } from "next-intl";
import type { Fold, PaperQuestion, Pattern, Point } from "./paperFoldingTrials";
import styles from "./PaperFold.module.css";

const path = "/test/paper-folding";
const outline = [[0, 0], [100, 0], [100, 100], [0, 100]];
const vertices = (points: Point[]) => points.map(point => point.join(",")).join(" ");

function DirectionArrow({ fold }: { fold: Fold }) {
  const [[x1, y1], [x2, y2]] = fold.arrow;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const length = Math.hypot(dx, dy);
  const ux = dx / length;
  const uy = dy / length;
  const bend = length * 0.22;
  const head = Math.min(5, length * 0.24);
  const baseX = x2 - head * ux;
  const baseY = y2 - head * uy;
  return (
    <g fill="none" stroke="#333" strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round">
      <path d={`M${x1} ${y1} Q${(x1 + x2) / 2 + uy * bend} ${(y1 + y2) / 2 - ux * bend} ${x2} ${y2}`} />
      <polyline points={vertices([
        [baseX + head * uy, baseY - head * ux], [x2, y2], [baseX - head * uy, baseY + head * ux],
      ])} />
    </g>
  );
}

function Paper({ paper, fold, flap, holes, label }: {
  paper: Point[];
  fold?: Fold;
  flap?: Point[];
  holes?: Point[];
  label?: string;
}) {
  return (
    <svg className={styles.paper} viewBox="-1 -1 102 102" role={label ? "img" : undefined}
      aria-label={label} aria-hidden={!label}>
      <polygon points={vertices(paper)} fill="#f3b52a" stroke="#333" strokeWidth="0.85" />
      {flap && <polygon points={vertices(flap)} fill="none" stroke="#333" strokeWidth="0.85" />}
      {fold && (
        <>
          <polyline points={vertices(fold.crease)} stroke="#333" strokeWidth="0.8" strokeDasharray="2 2" />
          <DirectionArrow fold={fold} />
        </>
      )}
      {holes?.map(([x, y]) => (
        <circle key={`${x},${y}`} cx={x} cy={y} r="4.3" fill="white" stroke="#333" strokeWidth="0.8" />
      ))}
    </svg>
  );
}

export function ExampleSequence() {
  const t = useTranslations("test.paperFolding");
  return (
    <div className={styles.example}>
      <Image src={`${path}/fold.svg`} width={144} height={144}
        alt={t("direction", { number: 1, direction: t("directions.-1,0") })} />
      <Image src={`${path}/punch.svg`} width={72} height={144} alt={t("punch")} />
    </div>
  );
}

export function FoldSequence({ question }: { question: PaperQuestion }) {
  const t = useTranslations("test.paperFolding");
  if (question.id === "example") return <ExampleSequence />;
  return (
    <div className={styles.sequence} data-steps={question.steps.length}>
      {question.steps.map((fold, index) => (
        <Paper key={index} paper={fold.paper} fold={fold} flap={question.steps[index - 1]?.flap}
          label={t("direction", { number: index + 1, direction: t(`directions.${fold.normal.join(",")}`) })} />
      ))}
      <Paper paper={question.steps.at(-1)!.after} flap={question.steps.at(-1)!.flap}
        holes={[question.punch]} label={t("punch")} />
    </div>
  );
}

export function AnswerPattern({ pattern }: { pattern: Pattern }) {
  return pattern.asset
    ? <Image src={`${path}/${pattern.asset}.svg`} width={100} height={100} alt="" />
    : <Paper paper={outline} holes={pattern.holes} />;
}
