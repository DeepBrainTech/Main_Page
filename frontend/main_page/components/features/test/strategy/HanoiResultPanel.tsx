import type { ReactNode } from "react";
import ResultCard from "../test-ui/ResultCard";
import { useFormatter, useTranslations } from "next-intl";
import { getHanoiRating, type HanoiAgeGroup, type HanoiResult } from "./hanoiRules";

export default function HanoiResultPanel({ result, ageGroup, needsAgeGroup, previous, controls, note, children }: {
  previous: HanoiResult[];
  controls: ReactNode;
  note: ReactNode;
  children: ReactNode;
  result: HanoiResult;
  ageGroup: HanoiAgeGroup | null;
  needsAgeGroup: boolean;
}) {
  const t = useTranslations("test.strategy.hanoi");
  const format = useFormatter();
  const { disks, elapsedMs, moves, status, violations } = result;
  const minimum = 2 ** disks - 1;
  const rating = getHanoiRating(result, ageGroup);
  const time = t("seconds", { value: format.number(Math.ceil(elapsedMs) / 1_000, { maximumFractionDigits: 3 }) });
  const unavailable = t("unavailable");
  const metrics = [
    [t("completionTime"), status === "completed" ? time : unavailable],
    [t("totalMoves"), moves],
    [t("minimumMoves"), minimum],
    [t("extraMoves"), status === "completed" ? moves - minimum : unavailable],
    [t("ruleViolations"), violations],
  ];

  return (
    <ResultCard title={t("resultLevel", { level: disks - 2, disks })} stars={rating?.stars ?? null}
      questScore={status === "completed" && ageGroup
        ? { stars: rating?.stars ?? null, correct: 1, total: 1, averageMs: elapsedMs } : null}
      notice={status === "completed" && !rating ? t(needsAgeGroup ? "ratingPending" : "ageUnavailable")
        : t(rating?.stars === 0 ? "belowThreshold" : status)}
      controls={controls} summary={metrics.slice(0, 2)} details={metrics.slice(2)}
      extra={<>
        {rating && ageGroup && (
          <div className="space-y-2 border-t border-[#d9d9d9] pt-3 text-sm">
            <p className="font-medium">{t("thresholdsForAge", { ageGroup: t(`ageGroups.${ageGroup}`) })}</p>
            <ul className="flex flex-wrap gap-2">
              {rating.thresholds.map((value, index) => (
                <li key={value} className="rounded-md bg-[#fff0b6] px-2 py-1">
                  <span aria-hidden="true" className="pe-1">{"★".repeat(index + 1)}</span>
                  <span className="sr-only">{t("stars", { count: index + 1 })} </span>
                  <span>{t("timeThreshold", { value: format.number(value) })}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
        {previous.map(item => {
          const previousRating = getHanoiRating(item, ageGroup);
          return (
            <div key={item.disks}>
              <h3>{t("resultLevel", { level: item.disks - 2, disks: item.disks })}</h3>
              <p>{t(item.status)} {previousRating &&
                t("stars", { count: previousRating.stars })}</p>
              <p>{t("completionTime")} {item.status === "completed" ? t("seconds", { value: format.number(item.elapsedMs / 1000) }) : unavailable}</p>
              <p>{t("totalMoves")} {item.moves}</p>
              <p>{t("minimumMoves")} {2 ** item.disks - 1}</p>
              <p>{t("extraMoves")} {item.status === "completed" ? item.moves - (2 ** item.disks - 1) : unavailable}</p>
              <p>{t("ruleViolations")} {item.violations}</p>
            </div>
          );
        })}
        {note}
      </>}>
      {children}
    </ResultCard>
  );
}
