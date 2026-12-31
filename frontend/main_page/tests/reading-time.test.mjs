import assert from "node:assert/strict";
import test from "node:test";
import { estimatedCourseHours, visibleMilliseconds } from "../lib/readingTime.ts";

test("full course estimate counts each lesson once, including previews", () => {
  assert.equal(estimatedCourseHours([{ durationA: "45–65 minutes" }, { durationA: "55-75 minutes" }]), 2);
  assert.equal(estimatedCourseHours([{ durationA: "30 minutes" }]), 1);
  assert.equal(estimatedCourseHours([{ durationA: "509 minutes" }]), 8);
  assert.equal(estimatedCourseHours([{ durationA: "510 minutes" }]), 9);
  assert.equal(estimatedCourseHours([{ durationA: "TBD" }]), null);
});

test("reading time excludes earlier navigation, background periods and time after exit", () => {
  const entries = [
    { name: "visible", startTime: 0 },
    { name: "hidden", startTime: 3000 },
    { name: "visible", startTime: 9000 },
    { name: "hidden", startTime: 13000 },
  ];
  assert.equal(visibleMilliseconds(entries, 1000, 11000), 4000);
  assert.equal(visibleMilliseconds(entries, 4000, 8000), 0);
  assert.equal(visibleMilliseconds([], 1000, 3000), 2000);
});
