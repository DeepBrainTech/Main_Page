import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { readingSentenceInstruction as instruction } from "../lib/readingSentenceInstruction.ts";

const copy = JSON.parse(readFileSync(new URL("../language/en.json", import.meta.url), "utf8")).learning.home;

function text(question, range) {
  const result = instruction(question, range);
  return result && copy.lessonWritingResponseLength[result.key].replace("{range}", result.range);
}

test("short responses share the wording and placement of lesson 1.1", () => {
  assert.equal(text("firstIdea", "1–2"), "Write 1–2 sentences explaining your thinking.");
  assert.equal(text("centralIdea", "2–3"), undefined);
  assert.equal(text("connect.0", "2–3"), "Write 2–3 sentences.");
  assert.equal(text("interpretation", "2–4"), "Write 2–4 sentences");
  assert.equal(text("reflection"), "Explain in 2–3 sentences.");
  assert.equal(text("compareRelationship", "2–3"), "Write 2–3 sentences");
  for (const id of ["firstIdea", "connect.0", "interpretation", "reflection", "compareRelationship"]) {
    assert.equal(instruction(id).inline, false, id);
  }
  for (const id of ["explainChoice", "explainReasoning", "explainOwnReasoning"]) {
    assert.equal(text(id, "2–3"), "Write 1–2 sentences.");
    assert.equal(instruction(id).inline, true, id);
  }
  for (const id of ["identifyImprovement", "explainPositionChoice"]) {
    assert.equal(text(id), "Write 2–3 sentences.");
    assert.equal(instruction(id).inline, true, id);
  }
});

test("comparison and essay instructions retain their length requirements", () => {
  assert.match(copy.lessonCompareExamples.instructions, /Write one or two sentences in each box\./);
  assert.equal(copy.initialEssay.wordCountRequirement, "Word Count: 300–350 words");
  assert.equal(copy.lessonInterpretationWriting.responseLength, "<strong>Response Length:</strong> {range} words");
});
