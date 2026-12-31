import assert from "node:assert/strict";
import test from "node:test";
import { drawQuestions, example, practiceQuestions } from "../components/features/test/spatial/orientationBank.ts";

test("practice progresses from a small shift through a right angle to a near reversal", () => {
  assert.deepEqual(practiceQuestions.map(q => q.shift), [30, 90, 150]);
  assert.deepEqual(practiceQuestions.map(q => q.direction), [60, 270, 330]);
  assert.equal(example.direction, 60);
  const scored = drawQuestions(1);
  for (const q of practiceQuestions) {
    assert.deepEqual(q.scene, scored[0].scene);
    assert.ok(!scored.some(s => s.standing === q.standing && s.facing === q.facing && s.target === q.target));
  }
});

for (const [level, shifts, turns] of [
  [1, [0, 0, 30, 45, 60, 60, 90, 90, 90, 90], [30, 45, 60, 90]],
  [2, [60, 60, 75, 90, 90, 105, 120, 120, 135, 135], [60, 75, 90, 105, 120, 135]],
  [3, [90, 90, 120, 120, 135, 150, 165, 165, 180, 180], [90, 120, 135, 150, 165, 180]],
]) {
  test(`orientation level ${level} uses a fixed scene and balanced questions`, () => {
    const questions = drawQuestions(level);
    const scene = questions[0].scene;
    assert.equal(Object.keys(scene).length, level + 4);
    const points = Object.values(scene);
    for (const { x, y } of points) {
      assert.ok(x >= 30 && x <= 370 && y >= 30 && y <= 370);
    }
    for (const [i, point] of points.entries()) {
      for (const other of points.slice(i + 1)) {
        assert.ok(Math.hypot(point.x - other.x, point.y - other.y) >= 75);
      }
    }
    const directions = new Set(questions.map(q => q.direction));
    assert.deepEqual(new Set(questions.map(q => Math.min(q.direction, 360 - q.direction))), new Set(turns));
    assert.equal(directions.size, level === 1 ? 8 : 10);
    if (level === 3) assert.ok(directions.has(165) && directions.has(195));
    assert.deepEqual(questions.map(q => q.shift).sort((a, b) => a - b), shifts);
    assert.equal(new Set(questions.map(q => [q.standing, q.facing, q.target].join())).size, 10);
    assert.equal(questions.filter(q => q.direction < 180).length, 5);
    let balance = 0;
    for (const q of questions) {
      assert.deepEqual(q.scene, scene);
      assert.equal(new Set([q.standing, q.facing, q.target]).size, 3);
      const origin = scene[q.standing];
      const facing = scene[q.facing];
      const target = scene[q.target];
      const dx = facing.x - origin.x, dy = facing.y - origin.y;
      const tx = target.x - origin.x, ty = target.y - origin.y;
      balance += Math.sign(dx);
      const shift = Math.acos(-dy / Math.hypot(dx, dy)) * 180 / Math.PI;
      const direction = Math.atan2(dx * ty - dy * tx, dx * tx + dy * ty) * 180 / Math.PI;
      assert.ok(Math.abs(shift - q.shift) < 0.05);
      assert.ok(Math.abs((direction + 360) % 360 - q.direction) < 0.05);
    }
    assert.equal(balance, 0);
    for (const q of drawQuestions(level)) assert.deepEqual(q.scene, scene);
  });
}
