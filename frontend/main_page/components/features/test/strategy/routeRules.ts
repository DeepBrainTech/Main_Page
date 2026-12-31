import type { TestLevel } from "../testGames";

export type Edge = [from: string, to: string, cost: number];
export interface Graph {
  nodes: Record<string, [number, number]>;
  edges: Edge[];
}

export const practiceGraph: Graph = {
  nodes: { S: [30, 120], A: [180, 42], B: [180, 198], G: [330, 120] },
  edges: [["S", "A", 4], ["A", "G", 4], ["S", "B", 2], ["B", "G", 3]],
};


export function connects([from, to]: Edge, a: string, b: string) {
  return (from === a && to === b) || (from === b && to === a);
}

export function shortestCost(graph: Graph) {
  const remaining = new Set(Object.keys(graph.nodes));
  const costs: Record<string, number> = { S: 0 };
  while (remaining.size) {
    const current = [...remaining].sort((a, b) => (costs[a] ?? Infinity) - (costs[b] ?? Infinity))[0];
    if (current === "G") return costs.G ?? Infinity;
    remaining.delete(current);
    for (const [from, to, cost] of graph.edges) {
      if (from !== current && to !== current) continue;
      const next = from === current ? to : from;
      costs[next] = Math.min(costs[next] ?? Infinity, (costs[current] ?? Infinity) + cost);
    }
  }
  throw new Error("Unsolvable route graph");
}

export const ageGroups = ["children", "teens", "youngAdults", "middleAged", "seniors"] as const;
export type AgeGroup = typeof ageGroups[number];

export function ageGroup(age: number): AgeGroup | null {
  if (age < 0) return null;
  if (age <= 12) return "children";
  if (age <= 18) return "teens";
  if (age <= 35) return "youngAdults";
  if (age <= 60) return "middleAged";
  return "seniors";
}

const thresholds = {
  1: [[70, 85, 100], [80, 90, 100], [85, 95, 100], [80, 90, 100], [70, 85, 95]],
  2: [[60, 75, 90], [70, 85, 95], [75, 90, 100], [70, 85, 95], [60, 75, 90]],
  3: [[50, 65, 80], [60, 75, 90], [65, 80, 95], [60, 75, 90], [50, 65, 80]],
};

export function routeStars(level: TestLevel, group: AgeGroup, efficiency: number) {
  return thresholds[level][ageGroups.indexOf(group)].filter(minimum => efficiency >= minimum).length;
}

export interface RouteResult {
  optimal: number;
  actual: number;
  planning: number;
  total: number;
  invalid: number;
}

export function efficiency(result: RouteResult) {
  return result.optimal / result.actual * 100;
}

export function summarizeRoutes(results: readonly RouteResult[]) {
  const sums = { optimal: 0, actual: 0, planning: 0, total: 0, invalid: 0, perfect: 0, percent: 0 };
  for (const result of results) {
    sums.optimal += result.optimal;
    sums.actual += result.actual;
    sums.planning += result.planning;
    sums.total += result.total;
    sums.invalid += result.invalid;
    sums.perfect += Number(result.actual === result.optimal);
    sums.percent += efficiency(result);
  }
  // Give every puzzle equal weight, regardless of its route costs.
  return { ...sums, percent: results.length ? sums.percent / results.length : 0 };
}
