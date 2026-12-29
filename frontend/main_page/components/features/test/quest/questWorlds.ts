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

const themes = [
  { color: "#aebc43", tag: "#693211", border: "#faca4f", marker: "stump", positions: [58, 52, 45, 56, 52, 46] },
  { color: "#34585a", tag: "#811810", border: "#febb4b", marker: "mirror", positions: [57, 51, 45, 56, 53, 47] },
  { color: "#007e58", tag: "#5c3b78", border: "#c999ef", marker: "", positions: [53, 49, 51, 48, 50, 48] },
  { color: "#7c9396", tag: "#505050", border: "#c5c5c5", marker: "crate", positions: [57, 51, 45, 56, 53, 47] },
  { color: "#005197", tag: "#81b0de", border: "#84c3ff", marker: "blue", positions: [56, 52, 47, 54, 52, 48] },
  { color: "#5a3b00", tag: "#ffa500", border: "#e96f00", marker: "", positions: [51, 52, 52, 48, 52, 48] },
];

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
