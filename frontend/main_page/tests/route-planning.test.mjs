import assert from "node:assert/strict";
import test from "node:test";
import { routeBank } from "../components/features/test/strategy/routeBank.ts";
import { shortestCost, summarizeRoutes, routeStars } from "../components/features/test/strategy/routeRules.ts";

for (const level of [1, 2, 3]) {
  test(`Route Planning Level ${level} has ten distinct solvable graphs`, () => {
    const questions = routeBank[level];
    assert.equal(questions.length, 10);
    assert.equal(new Set(questions.map(q => q.id)).size, 10);
    assert.equal(new Set(questions.map(q => JSON.stringify(q.edges))).size, 10);
    for (const graph of questions) {
      const { nodes, edges } = graph;
      assert.equal(Object.keys(nodes).length, [0, 5, 7, 8][level]);
      const pairs = new Set();
      for (const [a, b, weight] of edges) {
        assert.ok(nodes[a] && nodes[b] && a !== b);
        assert.ok(Number.isInteger(weight) && weight >= 1 && weight <= level * 2 + 4);
        pairs.add([a, b].sort().join("-"));
      }
      assert.equal(pairs.size, edges.length);

      // Compare the production solver with every simple path through this small graph.
      const costs = [];
      function visit(path, cost) {
        const node = path.at(-1);
        if (node === "G") return costs.push(cost);
        for (const [a, b, weight] of edges) {
          const next = a === node ? b : b === node ? a : null;
          if (next && !path.includes(next)) visit([...path, next], cost + weight);
        }
      }
      visit(["S"], 0);
      assert.ok(costs.length >= level + 1);
      assert.equal(shortestCost(graph), Math.min(...costs), graph.id);
    }
  });
}

test("Route Planning gives all ten efficiencies equal weight and counts optimal routes", () => {
  const results = Array.from({ length: 10 }, (_, i) => ({
    optimal: i < 8 ? 5 : 10, actual: i < 8 ? 5 : 20, planning: 150, total: 500, invalid: 1,
  }));
  const summary = summarizeRoutes(results);
  assert.deepEqual(summary, {
    percent: 90, perfect: 8, optimal: 60, actual: 80, planning: 1500, total: 5000, invalid: 10,
  });
  assert.equal(routeStars(2, "youngAdults", summary.percent), 2);
});
