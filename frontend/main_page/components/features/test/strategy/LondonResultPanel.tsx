import ResultCard from "../test-ui/ResultCard";
import { useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import type { TestLevel } from "../testGames";
import { ageFromBirthday } from "../test-ui/testAge";
import {
  getLondonAgeGroup, LONDON_AGE_GROUPS, londonStars, summarizeLondon, type LondonAgeGroup, type LondonResult,
} from "./londonRules";


export default function LondonResultPanel({ results, level, dateOfBirth, onNext, onComplete }: {
  results: LondonResult[];
  level: TestLevel;
  dateOfBirth?: string | null;
  onNext?: () => void;
  onComplete: () => void;
}) {
  const t = useTranslations("test.strategy.london");
  const format = useFormatter();
  const [chosen, setChosen] = useState<LondonAgeGroup | null>(null);
  const age = ageFromBirthday(dateOfBirth);
  const needsGroup = age === null || age < 0;
  const group = needsGroup ? chosen : getLondonAgeGroup(age);
  const summary = summarizeLondon(results);
  const stars = group ? londonStars(level, group, summary.score) : null;
  const number = (value: number) => format.number(value, { maximumFractionDigits: 1 });
  const seconds = (ms: number) => t("seconds", { value: number(ms / 1000) });
  const metrics = [
    [t("optimal"), `${summary.optimal} / ${results.length} (${number(summary.optimal / results.length * 100)}%)`],
    [t("extra"), summary.extra === null ? "—" : number(summary.extra)],
    [t("planning"), seconds(summary.planning)],
    [t("ruleViolations"), summary.violations],
    [t("actual"), number(summary.actual)],
    [t("minimum"), number(summary.minimum)],
    [t("execution"), seconds(summary.execution)],
    [t("total"), seconds(summary.total)],
    [t("completed"), summary.completed],
    [t("incompleteCount"), results.length - summary.completed],
  ];

  return (
    <ResultCard questScore={summary.completed > 0 && group ? { stars, correct: summary.completed, total: results.length, averageMs: summary.total } : null}
      title={t("level", { level, balls: level + 2 })} stars={stars}
      notice={!needsGroup && !group && t("ageUnavailable")}
      subtitle={<p className="text-xl font-semibold">{t("score", { value: number(summary.score) })}</p>}
      controls={needsGroup && (
          <label className="mx-auto flex max-w-sm flex-col gap-2 text-sm">
            {t("chooseAge")}
            <select className="min-h-11 rounded-lg border border-[#8c919c] bg-white px-3"
              value={chosen ?? ""} onChange={(event) => setChosen(LONDON_AGE_GROUPS.find((id) => id === event.target.value) ?? null)}>
              <option value="" disabled>{t("agePlaceholder")}</option>
              {LONDON_AGE_GROUPS.map((id) => <option key={id} value={id}>{t(`ageGroups.${id}`)}</option>)}
            </select>
          </label>
      )}
      summary={metrics.slice(0, 2)} details={metrics.slice(2)}
      extra={group && t("ageGroups." + group)}>
      <button type="button" onClick={onComplete}>{t("done")}</button>
      {onNext && <button type="button" onClick={onNext}>{t("next")}</button>}
    </ResultCard>
  );
}
