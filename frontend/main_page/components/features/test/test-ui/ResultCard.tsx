"use client";

import { useEffect, useId, useRef, useState, type CSSProperties, type ReactNode } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import { useQuestResult, type QuestResult } from "../quest/QuestRunContext";
import styles from "./ResultCard.module.css";

const assets = "/test/quest/complete";
const confetti = [
  ["Vector", 309, -78, 6, 6], ["Vector1", 332, 77, 6, 6],
  ["Vector2", 330, -44, 17, 14], ["Vector3", 335, 16, 15, 16],
  ["Vector4", 274, 38, 18, 21], ["Vector5", 319, 60, 32, 13],
  ["Vector6", -331, -63, 15, 12], ["Vector7", -288, -72, 16, 17],
  ["Vector8", -304, 45, 19, 21], ["Vector9", -288, 73, 8, 8],
  ["Vector10", -337, 13, 16, 31], ["Group", 293, 5, 57, 31],
  ["Group1", 288, -42, 53, 26], ["Group2", -294, 5, 57, 31],
  ["RibbonBlueFlutter", -290, -42, 62, 62],
] as const;

function Celebration() {
  return (
    <div className={styles.confetti} aria-hidden="true">
      {confetti.map(([name, x, y, width, height], index) => (
        <Image key={name} src={`${assets}/${name}.svg`} alt="" width={width} height={height}
          style={{ left: `calc(50% + ${x}px)`, top: `calc(50% + ${y}px)`, animationDelay: `${1.3 + index * 0.015}s` }} />
      ))}
    </div>
  );
}

function Stars({ count }: { count: number }) {
  const t = useTranslations("test.reaction");
  return (
    <div className={styles.stars} role="img" aria-label={t("stars", { count })}>
      {["Group4", "Group5", "Group5"].map((empty, index) => (
        <span className={styles.star} key={index}>
          <Image src={`${assets}/${empty}.svg`} alt="" width={60} height={61} />
          {index < count && (
            <Image className={styles.filled} src={`${assets}/${index === 0 ? "Group16" : "Group17"}.svg`}
              width={index === 0 ? 78 : 60} height={index === 0 ? 78 : 61} alt=""
              style={{ animationDelay: `${0.15 + index * 0.25}s` }} />
          )}
        </span>
      ))}
    </div>
  );
}

export interface ResultPresentation {
  summary: (string | number)[][];
  details: (string | number)[][];
  ageBand?: string;
  extra?: ReactNode;
  notice?: ReactNode;
  subtitle?: ReactNode;
}

interface ResultCardProps extends ResultPresentation {
  title: string;
  stars: number | null;
  questScore?: QuestResult | null;
  reward?: ReactNode;
  controls?: ReactNode;
  children: ReactNode;
  titleId?: string;
}

export default function ResultCard({
  title, stars, summary, details, ageBand, extra, notice, subtitle, questScore, reward, controls, children, titleId,
}: ResultCardProps) {
  const t = useTranslations("test.quest.result");
  const memory = useTranslations("test.memory");
  const detailsId = useId();
  const [expanded, setExpanded] = useState(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useQuestResult(questScore ? { ...questScore, presentation: { summary, details, ageBand, extra, notice, subtitle } } : null);
  useEffect(() => {
    heading.current?.focus();
  }, []);

  return (
    <section className={styles.body} data-test-result="">
      <div className={styles.card}>
        {stars !== null && <Stars count={stars} />}
        <div className={styles.heading}>
          <h2 id={titleId} ref={heading} tabIndex={-1} data-modal-autofocus className="outline-none">{title}</h2>
          {stars !== null && (stars > 0 || !notice) && <p>{t(stars >= 2 ? "performance" : "complete")}</p>}
        </div>
        {notice && <div className="text-center text-sm" role="status">{notice}</div>}
        {subtitle}
        {controls}
        {reward && <div className={styles.reward}>{reward}</div>}
        <div className={styles.stats}>
          <dl>
            {summary.map(([label, value], index) => (
              <div key={label} style={{ "--delay": `${0.85 + 0.15 * index}s` } as CSSProperties}>
                <dt>{label}</dt><dd>{value}</dd>
              </div>
            ))}
          </dl>
          <button className={styles.toggle} type="button" aria-expanded={expanded} aria-controls={detailsId}
            onClick={() => setExpanded(value => !value)}>
            {t(expanded ? "hideDetails" : "details")}
          </button>
          <div id={detailsId} hidden={!expanded}>
            <dl>
              {ageBand && <div><dt>{memory("ageGroupLabel")}</dt><dd>{ageBand}</dd></div>}
              {details.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>
            {extra && <div className="mt-3 space-y-2">{extra}</div>}
          </div>
        </div>
        <div className={styles.actions}>{children}</div>
      </div>
      {!!stars && <Celebration />}
    </section>
  );
}
