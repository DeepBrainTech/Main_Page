import assert from "node:assert/strict";
import test from "node:test";
import { formatMembershipPeriodDate, getPaidPlanChangeTiming } from "../lib/membershipPlans.ts";

test("renewing the same subscription does not change the plan", () => {
  for (const plan of ["plus", "premium"]) {
    for (const interval of ["monthly", "annual"]) {
      assert.equal(getPaidPlanChangeTiming(plan, interval, plan, interval), "no_change");
    }
  }
});

test("upgrades are immediate unless the plan or interval is downgraded", () => {
  for (const [from, interval, to, nextInterval, expected] of [
    ["plus", "monthly", "premium", "monthly", "immediate"],
    ["premium", "monthly", "premium", "annual", "immediate"],
    ["plus", "annual", "premium", "monthly", "scheduled"],
    ["premium", "monthly", "plus", "annual", "scheduled"],
    ["plus", null, "premium", "monthly", "scheduled"],
    ["premium", "annual", "free", "annual", "scheduled"],
  ]) {
    assert.equal(getPaidPlanChangeTiming(from, interval, to, nextInterval), expected);
  }
});

test("invalid billing dates cannot activate a pending plan label", () => {
  assert.equal(formatMembershipPeriodDate("invalid", "zh"), "");
  assert.equal(formatMembershipPeriodDate("2026-03-04T12:00:00", "en"), "03/04/2026");
});
