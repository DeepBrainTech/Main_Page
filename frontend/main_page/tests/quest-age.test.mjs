import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import test from "node:test";

// Resolve the same extensionless TypeScript imports as the app in Node's test runner.
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.includes("/components/features/test/") && specifier.startsWith(".") && !specifier.endsWith(".ts")) {
      return next(specifier + ".ts", context);
    }
    return next(specifier, context);
  },
});
const load = name => import(`../components/features/test/${name}.ts`);
const { schulteReport } = await load("focus/schulteMetrics");
const { flankerReport } = await load("focus/flankerMetrics");
const { stroopReport } = await load("focus/stroopMetrics");
const { scoreChoiceReaction } = await load("reaction/choiceReactionMetrics");
const { scoreSimpleReaction } = await load("reaction/simpleReactionMetrics");
const { buildChangeDetectionTrials, scoreChangeDetection } = await load("memory/changeDetectionMetrics");
const { scoreNBack } = await load("memory/nBackMetrics");
const { scoreSternbergLevel } = await load("memory/sternbergMemoryMetrics");
const { transitiveReport } = await load("logic/transitiveMetrics");
const { analogyReport } = await load("logic/analogyMetrics");
const { syllogismReport } = await load("logic/syllogismMetrics");
const { constructionReport } = await load("spatial/constructionMetrics");
const { orientationReport } = await load("spatial/orientationMetrics");
const { rotationReport } = await load("spatial/rotationMetrics");
const { paperReport } = await load("spatial/paperFoldingMetrics");
const { getHanoiAgeGroup, getHanoiRating } = await load("strategy/hanoiRules");
const { getLondonAgeGroup, londonStars } = await load("strategy/londonRules");
const { ageGroup, routeStars } = await load("strategy/routeRules");
hooks.deregister();

test("Change Detection balances six practice trials using the selected level's change rule", () => {
  for (const level of [1, 2, 3]) {
    const trials = buildChangeDetectionTrials(level, true, 8);
    assert.equal(trials.length, 6);
    assert.equal(trials.filter(trial => trial.hasChange).length, 3);
    for (const { sample, probe, hasChange } of trials) {
      const changed = sample.flatMap((value, index) => value === probe[index] ? [] : [index]);
      if (!hasChange) {
        assert.deepEqual(probe, sample);
      } else if (level === 1) {
        assert.equal(changed.length, 1);
        assert.ok(!sample.includes(probe[changed[0]]));
      } else {
        assert.equal(changed.length, 2);
        const [a, b] = changed;
        assert.equal(sample[a], probe[b]);
        assert.equal(sample[b], probe[a]);
        assert.equal(sample[a] === null || sample[b] === null, level === 2);
      }
    }
  }
});

const birthday = age => `${new Date().getFullYear() - age}-01-01`;
const answers = Array(10).fill({ correct: true, elapsedMs: 500, error: 0, rtMs: 300 });
const grids = Array(3).fill({ seconds: 10, errors: 0 });
const conflict = Array.from({ length: 15 }, (_, i) => ({
  condition: ["congruent", "neutral", "incongruent"][i % 3], correct: true, rtMs: 300,
}));
const memory = Array.from({ length: 20 }, (_, i) => ({
  trial: { hasChange: i % 2 === 0 }, answer: i % 2 === 0, isTarget: i % 2 === 0, rtMs: 500,
}));
const nBack = Array.from({ length: 20 }, (_, i) => ({ trial: { target: i < 6 }, rtMs: i < 6 ? 500 : null }));

for (const [score, trials] of [
  [schulteReport, grids], [flankerReport, conflict], [stroopReport, conflict],
  [scoreChoiceReaction, answers], [scoreChangeDetection, memory], [scoreNBack, nBack],
  [scoreSternbergLevel, memory.slice(0, 10)],
  [orientationReport, answers.map(answer => ({ ...answer, question: { shift: 45 } }))],
  ...[transitiveReport, analogyReport, syllogismReport, constructionReport,
    rotationReport, paperReport].map(report => [report, answers]),
  [function simpleReaction(_, trials, dob) { return scoreSimpleReaction(trials, dob); },
    Array(10).fill({ kind: "recorded", ms: 200 })],
]) {
  test(`${score.name} covers every age with a matching label and star rating`, () => {
    for (const level of score.name === "simpleReaction" ? [1] : [1, 2, 3]) {
      for (let age = 0; age <= 120; age++) {
        const { stars, ageBand, valid = true } = score(level, trials, birthday(age));
        const message = `age ${age}, level ${level}, band ${ageBand}`;
        assert.ok([0, 1, 2, 3].includes(stars), message);
        assert.equal(valid, true, message);
        const [min, max = Infinity] = (ageBand ?? "").match(/\d+/g)?.map(Number) ?? [];
        assert.ok(age >= min && age <= max, message);
      }
    }
  });
}

test("strategy games cover all ages and reject negative ages", () => {
  for (const group of [getHanoiAgeGroup, getLondonAgeGroup, ageGroup]) {
    assert.equal(group(-1), null);
    for (let age = 0; age <= 120; age++) assert.ok(group(age), `${group.name} at ${age}`);
  }
  for (const level of [1, 2, 3]) {
    for (let age = 0; age <= 120; age++) {
      const result = { disks: level + 2, status: "completed", elapsedMs: 1000 };
      assert.equal(getHanoiRating(result, getHanoiAgeGroup(age)).stars, 3);
      assert.equal(londonStars(level, getLondonAgeGroup(age), 100), 3);
      assert.equal(routeStars(level, ageGroup(age), 100), 3);
    }
  }
});

test("Schulte keeps the senior boundary at 65 and distinguishes zero stars from invalid scores", () => {
  for (const age of [60, 61, 62, 63, 64, 65]) {
    const slow = Array(3).fill({ seconds: 25, errors: 0 });
    assert.equal(schulteReport(1, slow, birthday(age)).stars, age < 65 ? 0 : 1);
  }
  assert.equal(schulteReport(1, grids, null).stars, null);
  assert.equal(schulteReport(1, grids, birthday(-2)).stars, null);
  assert.equal(schulteReport(1, Array(3).fill({ seconds: 10, errors: 9 }), birthday(62)).stars, null);
});
