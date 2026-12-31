import ResultCard from "../test-ui/ResultCard";
import { useState } from "react";
import { useFormatter, useTranslations } from "next-intl";
import type { TestLevel } from "../testGames";
import { ageFromBirthday } from "../test-ui/testAge";
import { ageGroup, ageGroups, summarizeRoutes, routeStars, type AgeGroup, type RouteResult } from "./routeRules";


export default function RouteResultPanel({ results, level, dateOfBirth, onComplete, onNext }: {
  results: RouteResult[];
  level: TestLevel;
  dateOfBirth?: string | null;
  onComplete: () => void;
  onNext?: () => void;
}) {
  const t = useTranslations("test.strategy.route");
  const common = useTranslations("test.strategy.london");
  const format = useFormatter();
  const [chosen, setChosen] = useState<AgeGroup | null>(null);
  const age = ageFromBirthday(dateOfBirth);
  const needsGroup = age === null || age < 0;
  const group = needsGroup ? chosen : ageGroup(age);
  const result = summarizeRoutes(results);
  const { percent } = result;
  const stars = group ? routeStars(level, group, percent) : null;
  const extra = result.actual - result.optimal;
  const number = (value: number) => format.number(value, { maximumFractionDigits: 1 });
  const seconds = (ms: number) => common("seconds", { value: number(ms / 1000) });

  const metrics = [
    [t("perfect"), `${result.perfect}/${results.length}`],
    [t("total"), seconds(result.total)],
    [t("optimal"), result.optimal],
    [t("actual"), result.actual],
    [t("extra"), `${extra} (${number(extra / result.optimal * 100)}%)`],
    [t("planning"), seconds(result.planning)],
    [t("invalid"), result.invalid],
  ];

  return (
    <ResultCard questScore={group ? { stars, correct: result.perfect, total: results.length, averageMs: result.total / results.length } : null}
      title={t("result")} stars={stars}
      ageBand={group ? t(`ageGroups.${group}`) : undefined}
      notice={!needsGroup && !group && common("ageUnavailable")}
      subtitle={<p className="text-xl font-semibold">{t("efficiency", { value: number(percent) })}</p>}
      controls={needsGroup && (
          <label className="mx-auto flex max-w-sm flex-col gap-2 text-sm">
            {common("chooseAge")}
            <select className="min-h-11 rounded-lg border border-[#8c919c] bg-white px-3"
              value={chosen ?? ""} onChange={event => setChosen(ageGroups.find(id => id === event.target.value) ?? null)}>
              <option value="" disabled>{common("agePlaceholder")}</option>
              {ageGroups.map(id => <option key={id} value={id}>{t(`ageGroups.${id}`)}</option>)}
            </select>
          </label>
      )}
      summary={metrics.slice(0, 2)} details={metrics.slice(2)}>
      <button type="button" onClick={onComplete}>{common("done")}</button>
      {onNext && <button type="button" onClick={onNext}>{common("next")}</button>}
    </ResultCard>
  );
}
