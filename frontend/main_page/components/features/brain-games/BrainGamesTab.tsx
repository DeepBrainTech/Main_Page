"use client";

import Image, { type StaticImageData } from "next/image";
import { useEffect, useMemo, useState } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/lib/i18n-navigation";
import { getGameDetailHref } from "@/lib/game-details";
import { GAMES_BY_DIMENSION } from "@/config/brain-games";
import { COGNITIVE_DIMENSION_KEYS } from "@/types/cognitive";
import type { GameEntry } from "@/config/brain-games";
import { useGameLikes } from "@/hooks/useGameLikes";
import { useUrlFilter } from "@/hooks/useUrlFilter";
import chessmaterGif from "../../../public/brain-games/chessmater.gif";
import sudokuGif from "../../../public/brain-games/sudoku.gif";
import knightoursChessGif from "../../../public/brain-games/knightours-chess.gif";
import quantumGoGif from "../../../public/brain-games/quantumgo.gif";
import fogChessGif from "../../../public/brain-games/fogchess.gif";
import intercontinentalChessGif from "../../../public/brain-games/intercontinental-chess.gif";
import numberBlastGif from "../../../public/brain-games/number-blast.gif";

const GAME_COVER_MAP: Record<string, string | StaticImageData> = {
  chessmater: chessmaterGif,
  sudoku: sudokuGif,
  "chess-tourmaster": knightoursChessGif,
  quantumgo: quantumGoGif,
  fogchess: fogChessGif,
  "intercontinental-chess": intercontinentalChessGif,
  "number-blast": numberBlastGif,
};

interface BrainGamesTabProps {
  onLaunchGame: (entry: GameEntry) => void;
}

type FeaturedKey = "fogchess" | "quantumgo";

const FEATURED_GAMES: { key: FeaturedKey; title: string; subtitle: string }[] = [
  { key: "fogchess", title: "FogChess", subtitle: "Hidden information, pure strategy." },
  { key: "quantumgo", title: "Quantum Go", subtitle: "Uncertain moves, precise planning." },
];

/** When Top-3 still has empty slots among 0-like games, pull from these keys first; order shuffled once per load/refresh. */
const RIBBON_ZERO_FILL_KEYS = ["chessmater", "quantumgo", "fogchess"] as const;

const RANK_MEDAL_SRC = ["/brain-games/gold.svg", "/brain-games/silver.svg", "/brain-games/bronze.svg"] as const;

/** Keys accepted by `POST/DELETE /api/games/likes/{game_key}` (see backend `SUPPORTED_GAME_KEYS`). */
const BACKEND_LIKE_GAME_KEYS = new Set<string>([
  "sudoku",
  "intercontinental-chess",
  "mathchess",
  "chessmater",
  "quantumgo",
  "fogchess",
  "chess-tourmaster",
  "dash-dot-simulator",
  "stack_math_chess",
  "recon_chess",
  "soccer_chess",
  "no-king-chess",
]);

function shuffleInPlace<T>(arr: T[]): T[] {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/** Likeable games that actually appear in this portal (brain-games config). */
const PORTAL_LIKEABLE_GAME_KEYS: string[] = (() => {
  const s = new Set<string>();
  for (const dim of COGNITIVE_DIMENSION_KEYS) {
    for (const e of GAMES_BY_DIMENSION[dim]) {
      if (BACKEND_LIKE_GAME_KEYS.has(e.key)) s.add(e.key);
    }
  }
  return Array.from(s);
})();

function findBrainGameEntry(gameKey: string): GameEntry | undefined {
  for (const dim of COGNITIVE_DIMENSION_KEYS) {
    const found = GAMES_BY_DIMENSION[dim].find((e) => e.key === gameKey);
    if (found) return found;
  }
  return undefined;
}

/**
 * Ribbon top-3: global sort by like count (all portal likeable games).
 * Remaining slots when likes are sparse: fill with 0-like picks from `zeroFillOrder`
 * (shuffled chessmater / quantumgo / fogchess), then any other 0-like portal games if still short.
 */
function computeRibbonTopThree(
  likeCount: (k: string) => number,
  portalKeys: readonly string[],
  zeroFillOrder: readonly string[]
): string[] {
  const picked = new Set<string>();
  const out: string[] = [];

  const positive = portalKeys
    .filter((k) => likeCount(k) > 0)
    .sort((a, b) => likeCount(b) - likeCount(a) || a.localeCompare(b));

  for (const k of positive) {
    if (out.length >= 3) break;
    out.push(k);
    picked.add(k);
  }

  for (const k of zeroFillOrder) {
    if (out.length >= 3) break;
    if (!portalKeys.includes(k)) continue;
    if (picked.has(k)) continue;
    if (likeCount(k) !== 0) continue;
    out.push(k);
    picked.add(k);
  }

  if (out.length < 3) {
    const rest = portalKeys
      .filter((k) => !picked.has(k) && likeCount(k) === 0)
      .sort((a, b) => a.localeCompare(b));
    for (const k of rest) {
      if (out.length >= 3) break;
      out.push(k);
      picked.add(k);
    }
  }

  return out.slice(0, 3);
}

const CATEGORY_ORDER: (typeof COGNITIVE_DIMENSION_KEYS)[number][] = [
  "strategy",
  "spatial",
  "memory",
  "logic",
  "focus",
  "reaction",
];

const GAME_CATEGORY_FILTERS = ["all", ...COGNITIVE_DIMENSION_KEYS] as const;

function allPortalGames(): GameEntry[] {
  const seen = new Set<string>();
  const out: GameEntry[] = [];
  for (const dim of CATEGORY_ORDER) {
    for (const entry of GAMES_BY_DIMENSION[dim]) {
      if (seen.has(entry.key)) continue;
      seen.add(entry.key);
      out.push(entry);
    }
  }
  return out;
}

const ALL_PORTAL_GAMES = allPortalGames();

const CATEGORY_META: Record<
  (typeof COGNITIVE_DIMENSION_KEYS)[number],
  { sticker: string; bgClass: string }
> = {
  memory: {
    sticker: "/brain-games/Memory.svg",
    bgClass: "from-[#B6DBFF] to-[#034A8D]",
  },
  logic: {
    sticker: "/brain-games/Logic.svg",
    bgClass: "from-[#FFBE7E] to-[#A95700]",
  },
  focus: {
    sticker: "/brain-games/Focus.svg",
    bgClass: "from-[#D491E2] to-[#84199A]",
  },
  reaction: {
    sticker: "/brain-games/Reaction.svg",
    bgClass: "from-[#AEE9DD] to-[#00886D]",
  },
  strategy: {
    sticker: "/brain-games/Chess.svg",
    bgClass: "from-[#E8CA83] to-[#986F0D]",
  },
  spatial: {
    sticker: "/brain-games/Spatial.svg",
    bgClass: "from-[#E25F4E] to-[#7C1D10]",
  },
};

/**
 * Brain games tab with featured carousel and category explorer.
 */
export default function BrainGamesTab({ onLaunchGame }: BrainGamesTabProps) {
  const tHome = useTranslations("dashboard");
  const tBrain = useTranslations("brainGames");
  const [category, setCategory] = useUrlFilter("category", GAME_CATEGORY_FILTERS, "all");
  const activeCategory = category === "all" ? null : category;
  const [featuredIndex, setFeaturedIndex] = useState(0);
  const { likeStates } = useGameLikes();
  /** New shuffle on browser refresh / remount — zeros slots follow this order among chessmater / quantumgo / fogchess. */
  const [ribbonZeroFillOrder] = useState(() => shuffleInPlace([...RIBBON_ZERO_FILL_KEYS]));

  useEffect(() => {
    const timer = window.setInterval(() => {
      setFeaturedIndex((prev) => (prev + 1) % FEATURED_GAMES.length);
    }, 5000);

    return () => {
      window.clearInterval(timer);
    };
  }, []);

  const rankedTopKeys = useMemo(() => {
    const likeCount = (k: string) => likeStates.get(k)?.count ?? 0;
    return computeRibbonTopThree(likeCount, PORTAL_LIKEABLE_GAME_KEYS, ribbonZeroFillOrder);
  }, [likeStates, ribbonZeroFillOrder]);

  const selectedGames =
    activeCategory === null ? ALL_PORTAL_GAMES : (GAMES_BY_DIMENSION[activeCategory] ?? []);

  return (
    <div className="@container space-y-8 pb-8 font-app-body xl:space-y-10">
      <section className="grid gap-6 @min-[900px]:grid-cols-[minmax(0,1063fr)_minmax(290px,490fr)]">
        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex h-7 items-center justify-between gap-3">
            <h2 className="text-xl font-semibold leading-tight text-[#106FAA]">{tBrain("ribbon.newIn")}</h2>
            <div className="flex shrink-0 items-center gap-[6px]" role="tablist" aria-label={tBrain("ribbon.newIn")}>
              {FEATURED_GAMES.map((_, i) => (
                <button
                  key={i}
                  type="button"
                  role="tab"
                  aria-selected={i === featuredIndex}
                  aria-label={`${i + 1} / ${FEATURED_GAMES.length}`}
                  onClick={() => setFeaturedIndex(i)}
                  className="inline-flex items-center justify-center px-2 py-[10px] focus:outline-none focus-visible:ring-2 focus-visible:ring-[#106FAA]/40 focus-visible:ring-offset-2"
                >
                  <span
                    className={`block h-[9px] shrink-0 rounded-[20px] transition-[width,background-color] duration-300 ${
                      i === featuredIndex
                        ? "w-[49px] bg-[rgba(160,196,219,0.6)]"
                        : "w-[18px] bg-[rgba(255,255,255,0.6)] hover:bg-[rgba(255,255,255,0.82)]"
                    }`}
                  />
                </button>
              ))}
            </div>
          </div>
          <div
            className="@container/hero grid flex-1 @min-[1300px]:min-h-[369px] overflow-hidden rounded-[32px] border border-white/60 bg-white/80 shadow-[0px_10px_15px_0px_rgba(0,0,0,0.1),0px_4px_6px_0px_rgba(0,0,0,0.1)]"
          >
            {FEATURED_GAMES.map((feature, idx) => {
              const imageSrc = GAME_COVER_MAP[feature.key];
              const isActive = idx === featuredIndex;
              const launchEntry = GAMES_BY_DIMENSION.strategy.find((entry) => entry.key === feature.key);
              return (
                <div
                  key={feature.key}
                  inert={!isActive}
                  aria-hidden={!isActive}
                  className={`col-start-1 row-start-1 grid min-w-0 transition-opacity duration-700 motion-reduce:transition-none @min-[540px]/hero:grid-cols-2 ${
                    isActive ? "opacity-100" : "pointer-events-none opacity-0"
                  }`}
                >
                  <div className="flex min-w-0 flex-col justify-center p-5 @min-[720px]/hero:p-8 @min-[960px]/hero:px-[54px]">
                    <span className="inline-flex w-fit rounded-full bg-[#EDF4FC] px-4 py-1.5 text-[14px] font-semibold text-[#045E96]">
                      {tBrain("ribbon.strategyBadge")}
                    </span>
                    <h3 className="mt-4 font-['Titan_One'] text-[clamp(2rem,5cqi,3rem)] leading-tight text-[#045E96]">
                      {feature.key === "fogchess" ? tHome("startFogChess") : tHome("quantumGo")}
                    </h3>
                    <p className="mt-3 max-w-[420px] text-[16px] leading-5 text-[#106FAA]">
                      {tBrain("ribbon.featuredIntro")}
                    </p>
                    <div className="mt-6 flex flex-wrap gap-3 @min-[960px]/hero:mt-9">
                      {launchEntry ? (
                        <button
                          type="button"
                          onClick={() => onLaunchGame(launchEntry)}
                          className="min-h-[45px] rounded-full bg-[#045E96] px-4 @min-[720px]/hero:px-7 text-[16px] font-semibold text-white shadow-[0px_3.2px_4.8px_rgba(4,94,150,0.3)]"
                        >
                          {tBrain("ribbon.playNow")}
                        </button>
                      ) : null}
                      <Link
                        href={getGameDetailHref(feature.key, activeCategory)}
                        className="inline-flex min-h-[45px] items-center justify-center rounded-full bg-[#DDEDFF] px-4 @min-[720px]/hero:px-6 text-[16px] font-semibold text-[#045E96]"
                      >
                        {tBrain("ribbon.learnMore")}
                      </Link>
                    </div>
                  </div>
                  <div className="relative aspect-[16/9] w-full overflow-hidden bg-slate-100 @min-[540px]/hero:aspect-auto">
                    {imageSrc ? (
                      <Image
                        src={imageSrc}
                        alt={feature.key === "fogchess" ? tHome("startFogChess") : tHome("quantumGo")}
                        fill
                        className="object-cover object-center"
                        sizes="(max-width: 640px) 100vw, 42vw"
                        unoptimized
                      />
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex min-w-0 flex-col gap-4">
          <h2 className="text-xl font-semibold text-[#106FAA]">{tBrain("ribbon.topRanking")}</h2>
          <div className="grid flex-1 auto-rows-fr gap-4 @min-[1300px]:gap-6">
            {rankedTopKeys.map((gameKey, index) => {
              const rankingEntry = findBrainGameEntry(gameKey);
              const imageSrc = GAME_COVER_MAP[gameKey] ?? `/brain-games/${gameKey}.gif`;
              if (!rankingEntry) return null;

              return (
                <Link
                  key={gameKey}
                  href={getGameDetailHref(rankingEntry.key, activeCategory)}
                  className="flex min-w-0 items-center gap-3 rounded-3xl border border-white/60 bg-white/80 p-3 text-left shadow-[0_10px_15px_#0000001a,0_4px_6px_#0000001a] @min-[1250px]:gap-6 @min-[1250px]:px-6 transition hover:translate-y-[-1px]"
                >
                  <div className="relative h-[29px] w-[27px] shrink-0">
                    <Image
                      src={RANK_MEDAL_SRC[index]}
                      alt=""
                      fill
                      className="object-contain"
                    />
                  </div>
                  <div className="relative aspect-[118/80] w-16 @min-[1100px]:w-20 @min-[1400px]:w-[118px] shrink-0 overflow-hidden rounded-[10px] bg-slate-200">
                    {imageSrc ? (
                      <Image
                        src={imageSrc}
                        alt=""
                        fill
                        className="object-cover"
                        unoptimized
                      />
                    ) : null}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-base font-semibold leading-tight text-[#045E96] @min-[1250px]:text-lg">
                      {tHome(rankingEntry.nameKey)}
                    </p>
                  </div>
                  <span aria-hidden="true" className="shrink-0 text-xl text-[#0B6FB4]">›</span>
                </Link>
              );
            })}
          </div>
        </div>
      </section>

      <section className="relative">
        <h2 className="relative z-20 pb-0 text-xl font-semibold leading-tight text-[#106FAA]">
          {tBrain("ribbon.gameCategories")}
        </h2>
        <div className="mt-9 grid grid-cols-2 gap-x-3 gap-y-9 @min-[540px]:grid-cols-3 @min-[900px]:grid-cols-6 @min-[1250px]:gap-x-[18px]">
          {CATEGORY_ORDER.map((dimKey) => {
            const meta = CATEGORY_META[dimKey];
            const isActive = activeCategory === dimKey;
            return (
              <button
                key={dimKey}
                type="button"
                aria-pressed={isActive}
                onClick={() => setCategory(isActive ? "all" : dimKey)}
                className={`relative flex min-h-[120px] items-end rounded-[22px] border border-white/60 bg-linear-to-b px-3 pb-3 pt-20 text-left font-semibold leading-tight text-white shadow-lg transition-transform focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-700 @min-[1250px]:min-h-[148px] @min-[1250px]:px-[22px] @min-[1250px]:pb-4 ${meta.bgClass} ${
                  isActive ? "ring-2 ring-sky-700 ring-offset-2" : "hover:-translate-y-0.5"
                }`}
              >
                <span className="pointer-events-none absolute -top-5 right-[8%] bottom-10 w-[56%]">
                  <Image
                    src={meta.sticker}
                    alt=""
                    fill
                    className="object-contain object-right-bottom"
                    sizes="140px"
                  />
                </span>
                <span className="relative">{tBrain(`categoryChip.${dimKey}` as "categoryChip.memory")}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="space-y-3">
        <h2 className="text-[22px] font-semibold text-[#106FAA]">
          {activeCategory === null
            ? tBrain("categoryListing.all")
            : tBrain(`categoryListing.${activeCategory}` as "categoryListing.memory")}
        </h2>

        {selectedGames.length === 0 ? (
          <p className="rounded-2xl bg-[#EDF4FC] px-4 py-6 text-sm text-slate-500">
            {tBrain("categoryComingSoon")}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3 xl:grid-cols-4">
            {selectedGames.map((entry) => {
              const imageSrc = entry.skipCover
                ? null
                : (GAME_COVER_MAP[entry.key] ?? `/brain-games/${entry.key}.gif`); 
              const playerText =
                entry.key === "quantumgo" || entry.key === "no-king-chess" || entry.key === "soccer_chess" || entry.key === "fogchess" || entry.key === "online-chess" ? tBrain("playersOneTwo") : tBrain("playersOne");
              const launch = () => onLaunchGame(entry);

              return (
                <div
                  key={entry.key}
                  className="@container/card relative rounded-[22px] border border-white/60 bg-white/90 p-3 text-left shadow-[0px_10px_15px_0px_rgba(0,0,0,0.1),0px_4px_6px_0px_rgba(0,0,0,0.1)] transition hover:translate-y-[-2px] sm:rounded-[26px] sm:p-3.5 md:rounded-[30px] md:p-4 lg:rounded-[32px] lg:p-[15px]"
                >
                  <Link href={getGameDetailHref(entry.key, activeCategory)} aria-label={tHome(entry.nameKey)} className="absolute inset-0 z-10 rounded-[inherit] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0075FF]" />
                  <div className="block w-full text-left">
                    <div className="relative aspect-[344/217] w-full overflow-hidden rounded-[18px] bg-slate-200 sm:rounded-[20px] md:rounded-[22px] lg:rounded-[24px]">
                      {imageSrc ? (
                        <Image
                          src={imageSrc}
                          alt={tHome(entry.nameKey)}
                          fill
                          className="object-cover"
                          unoptimized
                        />
                      ) : null}
                    </div>
                  </div>
                  {/* Figma: left column = title + players (tight gap); Play vertically centered to that block */}
                  <div className="mt-3 px-0 @min-[22rem]/card:mt-4 sm:px-0.5">
                    <div className="flex min-w-0 items-center justify-between gap-2">
                      <div className="flex min-w-0 flex-1 flex-col gap-px">
                        <div className="min-w-0 text-left">
                          <p className="m-0 break-words font-['Titan_One'] text-[15px] font-normal leading-tight text-[#045E96] @min-[18rem]/card:text-[17px] @min-[22rem]/card:text-[19px] @min-[26rem]/card:text-xl @min-[22rem]/card:leading-snug">
                            {tHome(entry.nameKey)}
                          </p>
                        </div>
                        <div
                          className="font-app-body flex min-w-0 items-center gap-2 py-0 text-left text-[12px] font-normal leading-snug text-[#106FAA] @min-[20rem]/card:text-sm @min-[20rem]/card:leading-5"
                        >
                          <span className="inline-flex h-4 w-4 shrink-0 text-[#106FAA]" aria-hidden>
                            <svg viewBox="0 0 24 24" fill="none" className="h-full w-full" stroke="currentColor" strokeWidth="1.6">
                              <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                              <circle cx="9" cy="7" r="4" />
                              <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                              <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                            </svg>
                          </span>
                          <span>{playerText}</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          launch();
                        }}
                        className="font-app-body relative z-20 inline-flex h-8 min-w-[7rem] shrink-0 items-center justify-center rounded-full bg-[#DDEDFF] px-4 text-[13px] font-medium leading-5 text-[#045E96] @min-[22rem]/card:min-w-[7.25rem] @min-[22rem]/card:px-5 @min-[22rem]/card:text-sm"
                      >
                        {tBrain("ribbon.playNow")}
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
