"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useTranslations } from "next-intl";
import type { CognitiveDimensionKey } from "@/types/cognitive";
import TestRunner from "./TestRunner";
import { preloadStroopFruits } from "./focus/stroopFruits";
import { TEST_DIMENSION_ICON_SRC, TEST_DIMENSION_RING } from "./testDimensionAssets";
import { TEST_GAMES, type TestGame, type TestLevel } from "./testGames";
import { TEST_HUB_GRID_ORDER } from "./testHubUtils";

const headingId = "test-view-heading";
const gameLevels = [1, 2, 3] satisfies TestLevel[];

const cardClass =
  "flex h-full w-full flex-col items-start gap-2 rounded-3xl border border-slate-200 bg-white p-5 text-left shadow-sm";

export default function TestTab() {
  const t = useTranslations("test");
  const tDim = useTranslations("dimensions");
  const tCard = useTranslations("test.dimensionCard");
  const [dimension, setDimension] = useState<CognitiveDimensionKey | null>(null);
  const [game, setGame] = useState<TestGame | null>(null);
  const [selectedLevels, setSelectedLevels] = useState<Partial<Record<string, TestLevel>>>({});
  const pendingFocusId = useRef<string | null>(null);

  useEffect(() => {
    if (dimension === "focus") void preloadStroopFruits();
  }, [dimension]);

  useEffect(() => {
    if (!pendingFocusId.current) return;
    document.getElementById(pendingFocusId.current)?.focus();
    pendingFocusId.current = null;
  }, [dimension, game]);

  const returnToGames = useCallback(() => {
    if (!game) return;
    pendingFocusId.current = `test-game-${game.title}`;
    setGame(null);
  }, [game]);

  const returnToCategories = () => {
    if (!dimension) return;
    pendingFocusId.current = `test-dimension-${dimension}`;
    setDimension(null);
  };

  const runner = game && (
    <TestRunner
      key={game.title}
      game={game}
      level={selectedLevels[game.title] ?? gameLevels[0]}
      onComplete={returnToGames}
    />
  );
  if (game?.fullScreen) return runner;

  return (
    <div className="w-full min-w-0 space-y-5 font-app-body">
      {dimension && (
        <button
          type="button"
          onClick={game ? returnToGames : returnToCategories}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-medium text-sky-800 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700"
        >
          <span aria-hidden="true">←</span>
          {t(game ? "gameHub.backToGames" : "gameHub.backToCategories")}
        </button>
      )}

      <header className="rounded-3xl bg-white p-5 shadow-sm sm:p-7">
        <h1 id={headingId} tabIndex={-1} className="text-xl font-bold text-[#003366] sm:text-2xl">
          {game ? t(game.title) : dimension ? tDim(dimension) : t("title")}
        </h1>
        {game && <p className="mt-2 text-sm leading-relaxed text-slate-600">{t(game.description)}</p>}
      </header>

      {game ? (
        runner
      ) : dimension ? (
        <ul role="list" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {TEST_GAMES[dimension].map((item) => {
            const id = `test-game-${item.title}`;
            const name = t(item.title);
            const selectedLevel = selectedLevels[item.title] ?? gameLevels[0];

            return (
              <li key={item.title} className={cardClass}>
                <h2 className="text-lg font-bold text-[#003366]">{name}</h2>
                <p id={`${id}-description`} className="text-sm leading-relaxed text-slate-600">
                  {t(item.description)}
                </p>

                {!item.singleLevel && <fieldset className="mt-auto min-w-0 pt-1">
                  <legend className="text-sm font-semibold text-slate-700">{t("gameHub.difficulty")}</legend>
                  <div className="flex flex-wrap gap-2">
                    {gameLevels.map((level) => {
                      const optionId = `${id}-level-${level}`;

                      return (
                        <label key={level} htmlFor={optionId} className="relative cursor-pointer">
                          <input
                            id={optionId}
                            type="radio"
                            name={`${id}-level`}
                            value={level}
                            checked={selectedLevel === level}
                            onChange={() => setSelectedLevels((current) => ({ ...current, [item.title]: level }))}
                            className="peer sr-only"
                          />
                          <span className="inline-flex min-h-12 items-center rounded-lg border border-slate-500 px-2.5 text-sm font-medium text-slate-700 transition hover:bg-slate-50 peer-checked:border-sky-800 peer-checked:bg-sky-100 peer-checked:font-bold peer-checked:text-sky-950 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-sky-700">
                            {t("gameHub.level", { level })}
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </fieldset>}

                <button
                  id={id}
                  type="button"
                  className={`inline-flex min-h-11 items-center gap-1 rounded-md text-sm font-semibold text-sky-800 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700 ${item.singleLevel ? "mt-auto" : ""}`}
                  aria-label={t("gameHub.playGame", { game: name })}
                  aria-describedby={`${id}-description`}
                  onClick={() => {
                    pendingFocusId.current = item.fullScreen ? null : headingId;
                    setGame(item);
                  }}
                >
                  {t("gameHub.playNow")} <span aria-hidden="true">→</span>
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <ul role="list" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {TEST_HUB_GRID_ORDER.map((key) => (
            <li key={key}>
              <button
                id={`test-dimension-${key}`}
                type="button"
                className={`${cardClass} transition hover:border-sky-300 hover:shadow-md focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-700`}
                onClick={() => {
                  pendingFocusId.current = headingId;
                  setDimension(key);
                }}
              >
                <span
                  className={`mb-2 flex size-12 items-center justify-center rounded-full ${TEST_DIMENSION_RING[key]}`}
                >
                  <Image src={TEST_DIMENSION_ICON_SRC[key]} alt="" width={26} height={26} />
                </span>
                <span className="text-base font-bold text-[#003366]">{tDim(key)}</span>
                <span className="text-sm leading-snug text-slate-600">{tCard(key)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
