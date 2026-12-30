import assert from "node:assert/strict";
import test from "node:test";
import { withRankChanges } from "../lib/leaderboardTrends.ts";

const board = (...ids) => ids.map((user_id, i) => ({ user_id, rank: i + 1, username: "private" }));
const changes = rows => rows.map(row => row.movement);

test("rank changes use each board's previous order and survive duplicate updates", () => {
  const initial = withRankChanges(1, { total: board(1, 2, 3), focus: board(2, 1) });
  assert.deepEqual(changes(initial.total), [0, 0, 0]);
  const next = { total: board(3, 1, 2, 4), focus: board(1, 2) };
  const result = withRankChanges(1, next, initial);
  assert.deepEqual(changes(result.total), [2, -1, -1, 0]);
  assert.deepEqual(changes(result.focus), [1, -1]);
  assert.deepEqual(withRankChanges(1, next, result), result);
  assert.equal(next.total[0].movement, undefined);
});

test("storage keeps only rank order, separates viewers and tolerates corrupt data", t => {
  const store = new Map();
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true, value: { getItem: key => store.get(key), setItem: (key, value) => store.set(key, value) },
  });
  t.after(() => Reflect.deleteProperty(globalThis, "localStorage"));
  withRankChanges(7, { total: board(10, 20) });
  assert.deepEqual(JSON.parse([...store.values()][0]), { total: [10, 20] });
  const update = { total: board(20, 10) };
  assert.deepEqual(changes(withRankChanges(8, update).total), [0, 0]);
  assert.deepEqual(changes(withRankChanges(7, update).total), [1, -1]);
  store.set([...store.keys()][0], "{");
  assert.deepEqual(changes(withRankChanges(7, update).total), [0, 0]);
});
