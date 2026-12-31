import { TEST_GAMES, type TestGame, type TestLevel } from "../testGames";
import type { CognitiveDimensionKey } from "@/types/cognitive";

const games = Object.entries(TEST_GAMES).flatMap(([dimension, entries]) =>
  entries.map(game => ({ game, dimension: dimension as CognitiveDimensionKey }))
);

function task(title: string) {
  const match = games.find(entry => entry.game.title === title);
  if (!match) throw new Error(`Unknown Quest game: ${title}`);
  return match;
}

const foundations = [
  task("focus.flankerTitle"),
  task("memory.nBackTitle"),
  task("gameHub.mentalRotation"),
  task("gameHub.reactionClick"),
  task("logic.patternTitle"),
  task("strategy.hanoiTitle"),
];
const trial = [
  task("strategy.londonTitle"),
  task("focus.schulteTitle"),
  task("logic.syllogismTitle"),
  task("gameHub.paperFolding"),
  task("memory.cdTitle"),
  task("reaction.choiceTitle"),
];
const grove = [
  task("gameHub.construction"),
  task("gameHub.spatialOrientation"),
  task("memory.sternbergTitle"),
  task("strategy.routeTitle"),
  task("focus.stroopTitle"),
  task("logic.analogyTitle"),
];
const circuit = [
  foundations[1], foundations[5], foundations[0],
  foundations[2], foundations[4], trial[5],
];
const mindforge = [trial[3], trial[2], grove[4], trial[4], grove[1], trial[0]];
const mastery = [grove[5], grove[3], trial[5], grove[2], grove[0], grove[4]];
const levelOneGames = [...foundations, ...trial, ...grove];

export interface QuestStage {
  number: number;
  level: TestLevel;
  tasks: { game: TestGame; dimension: CognitiveDimensionKey; options?: TestGame[] }[];
  mixed: boolean;
}

// Percent centers on each map, from the first stage at the bottom to the gate.
const themes = [
  {
    color: "#aebc43", tag: "#693211", border: "#faca4f", marker: "stump",
    positions: [[57.7, 94], [51.7, 81.4], [44.2, 69.3], [56.3, 56.6], [52.2, 44.3], [45.8, 32.1], [49.7, 22]],
  },
  {
    color: "#34585a", tag: "#811810", border: "#febb4b", marker: "hat",
    positions: [[56.7, 93.8], [51, 81.2], [44, 69], [54.7, 56.2], [49.6, 44], [45, 31.8], [51, 21.5]],
  },
  {
    color: "#007e58", tag: "#5c3b78", border: "#c999ef", marker: "",
    positions: [[52.7, 93.1], [51.7, 80.1], [51.2, 66.6], [48, 54], [50.2, 41.8], [48.2, 29.4], [48, 20.7]],
  },
  {
    color: "#7c9396", tag: "#505050", border: "#c5c5c5", marker: "crate",
    positions: [[57.6, 93.8], [51.9, 81], [44.9, 69.2], [55.3, 56.7], [50, 43.7], [46.3, 31.7], [50, 18.8]],
  },
  {
    color: "#005197", tag: "#81b0de", border: "#84c3ff", marker: "blue",
    positions: [[49.5, 94.6], [50.8, 80.4], [49, 65.5], [54.5, 52.3], [53.3, 39.9], [48.8, 28], [49, 13]],
  },
  {
    color: "#5a3b00", tag: "#ffa500", border: "#e96f00", marker: "",
    positions: [[45, 91.4], [48, 78.6], [51, 65], [47, 52.7], [51.5, 40.6], [47.8, 29.4], [49, 18.8]],
  },
] as const;

export const QUEST_WORLDS = [foundations, trial, grove, mastery, circuit, mindforge].map((tasks, index) => {
  const level: TestLevel = index < 4 ? 1 : 2;
  // Each finale scores all six dimensions, including worlds with two spatial stages.
  const dimensions = new Set([...tasks, ...levelOneGames].map(item => item.dimension));
  const finale = Array.from(dimensions, dimension => {
    const local = tasks.filter(item => item.dimension === dimension);
    const pool = index === 3 || !local.length ? levelOneGames : local;
    const options = pool.filter(item => item.dimension === dimension && (level === 1 || !item.game.singleLevel))
      .map(item => item.game);
    return { dimension, game: options[0], options };
  });
  const stages: QuestStage[] = [...tasks.map(item => [item]), finale].map((items, offset) => ({
    number: index * 7 + offset + 1,
    level,
    mixed: index === 3 || offset === 6,
    tasks: index === 3 && offset !== 6
      ? levelOneGames.filter(task => task.dimension === tasks[offset].dimension)
      : items,
  }));
  return { ...themes[index], number: index + 1, stages };
});

const roundCounts: Record<string, number> = {
  "memory.nBackTitle": 8,
  "memory.cdTitle": 4,
  "memory.sternbergTitle": 4,
  "focus.flankerTitle": 6,
  "focus.stroopTitle": 6,
  "gameHub.reactionClick": 5,
  "reaction.choiceTitle": 6,
};

export function drawChallenge(stage: QuestStage) {
  const groups = stage.tasks.map(({ dimension, game: initial, options }) => {
    const game = options ? options[Math.floor(Math.random() * options.length)] : initial;
    const rounds = roundCounts[game.title] ?? (dimension === "logic" || dimension === "spatial" ? 2 : 1);
    const timed = dimension !== "logic" && dimension !== "spatial";
    return { game, dimension, rounds, timed };
  });
  for (let index = groups.length - 1; index > 0; index--) {
    const other = Math.floor(Math.random() * (index + 1));
    [groups[index], groups[other]] = [groups[other], groups[index]];
  }
  return groups;
}

export type ChallengeGroup = ReturnType<typeof drawChallenge>[number];
export type QuestWorld = typeof QUEST_WORLDS[number];
