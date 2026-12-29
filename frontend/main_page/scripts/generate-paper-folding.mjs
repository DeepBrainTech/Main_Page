// Run with node scripts/generate-paper-folding.mjs from the frontend directory.
import { writeFileSync } from "node:fs";
import { strict as assert } from "node:assert";

const square = [[0, 0], [100, 0], [100, 100], [0, 100]];
const axes = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const diagonals = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const distance = ([x, y], { normal: [a, b], offset }) => a * x + b * y - offset;
const reflect = (p, fold) => {
  const [a, b] = fold.normal;
  const scale = 2 * distance(p, fold) / (a * a + b * b);
  return [p[0] - a * scale, p[1] - b * scale];
};
const key = points => points.map(p => p.join(",")).sort().join(";");
const length = ([x, y], [u, v]) => Math.hypot(x - u, y - v);

function shuffle(items, seed) {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

// The positive side of the crease moves. Clip the stationary outline to
// the other half-plane, including intersection points on the crease.
function clip(paper, fold) {
  const result = [];
  for (const [i, p] of paper.entries()) {
    const q = paper[(i + 1) % paper.length];
    const d = distance(p, fold);
    const e = distance(q, fold);
    if (d <= 0) result.push(p);
    if (d * e < 0) result.push(p.map((v, k) => v + (q[k] - v) * d / (d - e)));
  }
  return result;
}

function inside(p, paper, margin = 0) {
  return paper.every(([x, y], i) => {
    const [u, v] = paper[(i + 1) % paper.length];
    return (u - x) * (p[1] - y) - (v - y) * (p[0] - x) >= margin * Math.hypot(u - x, v - y);
  });
}

function addFold(steps, normal, depth) {
  const paper = steps.at(-1)?.after ?? square;
  const values = paper.map(([x, y]) => x * normal[0] + y * normal[1]);
  const span = Math.max(...values) - Math.min(...values);
  const offset = Math.max(...values) - (depth ?? span / 2);
  const fold = { normal, offset };
  const after = clip(paper, fold);
  const moving = paper.filter(p => distance(p, fold) > 0);
  if (!moving.length || moving.some(p => !inside(reflect(p, fold), after))) return null;
  const crease = after.filter(p => distance(p, fold) === 0);
  if (crease.length !== 2) return null;
  const origin = moving.reduce((sum, p) => sum.map((v, i) => v + p[i] / moving.length), [0, 0]);
  const center = crease[0].map((v, i) => (v + crease[1][i]) / 2);
  const from = center.map((v, i) => Number((v + (origin[i] - v) * 0.55).toFixed(2)));
  const flap = clip(paper, { normal: normal.map(n => -n), offset: -offset }).map(p => reflect(p, fold));
  return [...steps, { ...fold, paper, after, flap, crease, arrow: [from, reflect(from, fold)] }];
}

function sequences(level) {
  const groups = [[], [], []];
  for (const a of axes) {
    const first = addFold([], a);
    if (level === 1) {
      groups[a.includes(1) ? 0 : 1].push(first);
      continue;
    }
    for (const b of axes.filter(b => a[0] * b[0] + a[1] * b[1] === 0)) {
      const second = addFold(first, b);
      if (level === 2) {
        groups[0].push(second);
      } else {
        for (const dir of [a, a.map(n => -n)]) {
          groups[0].push(addFold(second, dir));
          groups[2].push(addFold(second, dir, 15), addFold(second, dir, 20));
        }
        for (const diagonal of diagonals) groups[1].push(addFold(second, diagonal));
      }
    }
    for (const diagonal of diagonals) {
      // Fold a corner of the rectangular half-sheet along a 45-degree line.
      const second = addFold(first, diagonal, 50);
      if (level === 2) groups[1].push(second);
      else {
        for (const b of axes.filter(b => a[0] * b[0] + a[1] * b[1] === 0)) {
          const third = addFold(second, b);
          if (third) groups[1].push(third);
        }
      }
    }
  }
  if (level === 1) groups[2] = diagonals.map(dir => addFold([], dir));
  return groups.filter(group => group.length);
}

// Track the original paper points through every fold, preserving all layers.
const grid = Array.from({ length: 21 * 21 }, (_, i) => [i % 21 * 5, Math.floor(i / 21) * 5]);
function forward(steps) {
  const layers = new Map();
  for (const original of grid) {
    const position = steps.reduce((p, fold) => distance(p, fold) > 0 ? reflect(p, fold) : p, original);
    const name = position.join(",");
    if (!layers.has(name)) layers.set(name, { punch: position, holes: [] });
    layers.get(name).holes.push(original);
  }
  return [...layers.values()];
}

function unfold(steps, punch) {
  let holes = [punch];
  for (const fold of [...steps].reverse()) {
    const reflected = holes.map(p => reflect(p, fold)).filter(p => inside(p, fold.paper));
    holes = [...holes, ...reflected];
  }
  return holes;
}

function optionsFor({ holes, steps, punch }, seed) {
  const used = new Set([key(holes)]);
  const wrong = [];
  function add(points, type) {
    const k = key(points);
    if (used.has(k) || points.some(p => !inside(p, square, 8))) return;
    if (points.some((p, i) => points.slice(i + 1).some(q => length(p, q) < 12))) return;
    used.add(k);
    wrong.push({ holes: points, type });
  }
  // Simulate an incorrect reflection or an offset punch without wrapping the paper.
  for (const transform of [([x, y]) => [100 - x, y], ([x, y]) => [x, 100 - y], ([x, y]) => [y, x]]) {
    add(holes.map(transform), "reflection");
  }
  for (const [dx, dy] of shuffle([[10, 0], [-10, 0], [0, 10], [0, -10], [10, 10], [-10, -10]], seed)) {
    add(holes.map(([x, y]) => [x + dx, y + dy]), "position");
  }
  for (const [i, p] of holes.entries()) {
    for (const [dx, dy] of [[10, 0], [0, -10], [-10, 0], [0, 10]]) {
      add(holes.map((q, j) => j === i ? [p[0] + dx, p[1] + dy] : q), "reflection");
    }
  }
  const choices = wrong.slice(0, 4);
  if (steps.length === 3 && seed % 2 === 0) {
    const missed = unfold(steps.slice(1), punch);
    if (missed.length < holes.length && missed.length > 1) {
      add(missed, "reflection");
      if (wrong.at(-1)?.holes === missed) choices[3] = wrong.at(-1);
    }
  }
  return choices;
}

function generate(level) {
  const seen = new Set();
  const result = [];
  for (const [group, list] of sequences(level).entries()) {
    const candidates = [];
    for (const steps of list) {
      for (const { punch, holes } of forward(steps)) {
        if (!inside(punch, steps.at(-1).after, 8) || holes.length < 2) continue;
        if (level === 3 && holes.length < 4) continue;
        if (holes.some(p => !inside(p, square, 8))) continue;
        if (holes.some((p, i) => holes.slice(i + 1).some(q => length(p, q) < 15))) continue;
        if (holes.some(p => {
          let position = p;
          for (const fold of steps) {
            if (Math.abs(distance(position, fold)) / Math.hypot(...fold.normal) < 7) return true;
            if (distance(position, fold) > 0) position = reflect(position, fold);
          }
          return false;
        })) continue;
        assert.equal(key(holes), key(unfold(steps, punch)));
        candidates.push({ steps, punch, holes });
      }
    }
    const seed = 101 * level + group;
    const count = [16, 16, 8][group];
    for (const item of shuffle(candidates, seed)) {
      if (seen.has(key(item.holes))) continue;
      if (level === 3 && group === 2 && result.filter(q => q.group === 2 && q.layers === item.holes.length).length >= 4) continue;
      if (level === 2 && group === 1 && result.filter(q => q.group === 1 && q.layers === item.holes.length).length >= 8) continue;
      const wrong = optionsFor(item, seed + result.length);
      if (wrong.length !== 4) continue;
      assert.equal(new Set([item.holes, ...wrong.map(option => option.holes)].map(key)).size, 5);
      seen.add(key(item.holes));
      result.push({ id: `${level}-${result.length + 1}`, seed, group, ...item, layers: item.holes.length, wrong });
      if (result.filter(q => q.group === group).length === count) break;
    }
    assert.equal(result.filter(q => q.group === group).length, count, `Level ${level} group ${group}`);
  }
  return result;
}

const bank = [1, 2, 3].map(generate);
const output = bank.map(level => "[\n" + level.map(q => "    " + JSON.stringify(q)).join(",\n") + "\n  ]");
writeFileSync(new URL("../components/features/test/spatial/paperFoldingBank.json", import.meta.url),
  "[\n  " + output.join(",\n  ") + "\n]\n", "utf8");
