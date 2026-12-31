import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { splitVocabularySentence } from "../lib/readingVocabulary.ts";

test("vocabulary emphasis follows the question and preserves the full sentence", () => {
  const course = JSON.parse(readFileSync(new URL("../../../backend/api/config/english_reading_course.json", import.meta.url), "utf8"));
  const questions = course.flatMap(unit => unit.lessons.flatMap(lesson => lesson.vocabularyQuestions ?? []));
  assert.ok(questions.length > 0);
  for (const { sentence, question, term } of questions) {
    const parts = splitVocabularySentence(sentence, question, term);
    assert.equal(parts.join(""), sentence);
    assert.ok(parts.length > 1, question);
  }
});

test("only complete vocabulary words and phrases are emphasized", () => {
  assert.deepEqual(splitVocabularySentence("A safety margin helps.", "What does “safety margin” mean?", "Margin"),
    ["A ", "safety margin", " helps."]);
  assert.deepEqual(splitVocabularySentence("Ten trials.", "What does “trial” mean?"), ["Ten ", "trials", "."]);
  assert.deepEqual(splitVocabularySentence("Ridges and bridges.", "What does “ridge” mean?"), ["", "Ridges", " and bridges."]);
  assert.deepEqual(splitVocabularySentence("Crust replaces crust.", "What does “crust” mean?"), ["", "Crust", " replaces ", "crust", "."]);
});
