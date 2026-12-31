import assert from "node:assert/strict";
import { test } from "node:test";
import { ageFromDob, computeStepTarget, finalTarget, whyThisTarget } from "../src/lib/step-target.ts";

// ── ageFromDob ────────────────────────────────────────────────────────────────

test("ageFromDob: null/empty input returns null", () => {
  assert.equal(ageFromDob(null), null);
  assert.equal(ageFromDob(undefined), null);
  assert.equal(ageFromDob(""), null);
  assert.equal(ageFromDob("not-a-date"), null);
});

test("ageFromDob: computes whole years correctly", () => {
  // Person born 2000-06-15, checked on 2026-06-15 (birthday today) → 26
  assert.equal(ageFromDob("2000-06-15", new Date(2026, 5, 15)), 26);
  // One day before birthday → still 25
  assert.equal(ageFromDob("2000-06-15", new Date(2026, 5, 14)), 25);
  // One day after birthday → 26
  assert.equal(ageFromDob("2000-06-15", new Date(2026, 5, 16)), 26);
});

test("ageFromDob: year boundary", () => {
  assert.equal(ageFromDob("1990-01-01", new Date(2026, 0, 1)), 36);
  assert.equal(ageFromDob("1990-12-31", new Date(2026, 0, 1)), 35);
});

// ── finalTarget ───────────────────────────────────────────────────────────────

test("finalTarget: lose_weight under 60 → 8500", () => {
  assert.equal(finalTarget("lose_weight", 30), 8500);
  assert.equal(finalTarget("lose_weight", 59), 8500);
});

test("finalTarget: lose_weight 60+ → 8000", () => {
  assert.equal(finalTarget("lose_weight", 60), 8000);
  assert.equal(finalTarget("lose_weight", 75), 8000);
});

test("finalTarget: maintain_weight under 60 → 8000", () => {
  assert.equal(finalTarget("maintain_weight", 40), 8000);
});

test("finalTarget: maintain_weight 60+ → 7000", () => {
  assert.equal(finalTarget("maintain_weight", 65), 7000);
});

test("finalTarget: gain_muscle both adult buckets → 7000", () => {
  assert.equal(finalTarget("gain_muscle", 25), 7000);
  assert.equal(finalTarget("gain_muscle", 70), 7000);
});

test("finalTarget: null age treated as under-60 adult", () => {
  assert.equal(finalTarget("lose_weight", null), 8500);
  assert.equal(finalTarget("maintain_weight", null), 8000);
});

test("finalTarget: ages 13–17 → 10000 for every goal", () => {
  for (const goal of ["lose_weight", "maintain_weight", "gain_muscle"] as const) {
    assert.equal(finalTarget(goal, 13), 10_000, `goal=${goal} age=13`);
    assert.equal(finalTarget(goal, 17), 10_000, `goal=${goal} age=17`);
  }
});

test("finalTarget: age 18 is NOT a teen → uses adult bucket", () => {
  assert.equal(finalTarget("lose_weight", 18), 8500);
  assert.equal(finalTarget("maintain_weight", 18), 8000);
});

test("finalTarget: age 12 is NOT a teen → uses adult bucket (no_target handled upstream)", () => {
  // finalTarget itself doesn't know about no_target; that's computeStepTarget's job.
  // Age 12 falls through to adult bucket.
  assert.equal(finalTarget("lose_weight", 12), 8500);
});

// ── computeStepTarget ─────────────────────────────────────────────────────────

// ── Helpers for time-stable DOB strings ──────────────────────────────────────
// computeStepTarget uses the wall clock internally, so we derive DOBs from it.

function dobYearsAgo(years: number): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() - years);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

// ── computeStepTarget ─────────────────────────────────────────────────────────

test("under 13: returns no_target", () => {
  const r = computeStepTarget("lose_weight", dobYearsAgo(5), [5000, 6000, 7000, 8000, 5000, 6000, 7000]);
  assert.equal(r.kind, "no_target");
});

test("age 13: gets a target (10000), not no_target", () => {
  const r = computeStepTarget("lose_weight", dobYearsAgo(13), [null, null, null, null, null, null, null]);
  assert.notEqual(r.kind, "no_target");
  if (r.kind === "final") assert.equal(r.steps, 10_000);
});

test("age 17: gets teen target 10000 provisional", () => {
  const r = computeStepTarget("gain_muscle", dobYearsAgo(17), [null, null, null, null, null, null, null]);
  assert.equal(r.kind, "final");
  if (r.kind === "final") {
    assert.equal(r.steps, 10_000);
    assert.equal(r.provisional, true);
  }
});

test("teen age 15: ramp works the same as adults", () => {
  // baseline = 4000, ramp = 5000 ≤ 10000 → 5000
  const r = computeStepTarget("lose_weight", dobYearsAgo(15), [4000, 4000, 4000, 4000, null, null, null]);
  assert.equal(r.kind, "ramp");
  if (r.kind === "ramp") assert.equal(r.steps, 5000);
});

test("teen ramp is capped at 10000", () => {
  // baseline = 10500, ramp = 11500 → cap at 10000
  const r = computeStepTarget("lose_weight", dobYearsAgo(15), [10500, 10500, 10500, 10500, null, null, null]);
  assert.equal(r.kind, "ramp");
  if (r.kind === "ramp") assert.equal(r.steps, 10_000);
});

test("fewer than 4 data days → provisional final target (adult)", () => {
  const r = computeStepTarget("lose_weight", "1990-01-01", [5000, null, 6000, null, 7000, null, null]);
  assert.equal(r.kind, "final");
  if (r.kind === "final") {
    assert.equal(r.provisional, true);
    assert.equal(r.steps, 8500);
  }
});

test("zero-step days do not count toward baseline data points", () => {
  const r = computeStepTarget("maintain_weight", "1990-01-01", [0, 0, 0, 0, 5000, 6000, 7000]);
  assert.equal(r.kind, "final");
  if (r.kind === "final") assert.equal(r.provisional, true);
});

test("4+ data days → ramp target capped at final", () => {
  // baseline = 3000, ramp = 4000
  const r = computeStepTarget("lose_weight", "1990-01-01", [3000, 3000, 3000, 3000, null, null, null]);
  assert.equal(r.kind, "ramp");
  if (r.kind === "ramp") assert.equal(r.steps, 4000);
});

test("ramp rounds to nearest 500", () => {
  // baseline = 4800, ramp = 5800 → 6000
  const r = computeStepTarget("lose_weight", "1990-01-01", [4800, 4800, 4800, 4800, null, null, null]);
  assert.equal(r.kind, "ramp");
  if (r.kind === "ramp") assert.equal(r.steps, 6000);
});

test("ramp rounds 0.5 up — standard Math.round", () => {
  // baseline = 4750, ramp = 5750 → nearest 500 = 6000
  const r = computeStepTarget("lose_weight", "1990-01-01", [4750, 4750, 4750, 4750, null, null, null]);
  assert.equal(r.kind, "ramp");
  if (r.kind === "ramp") assert.equal(r.steps, 6000);
});

test("ramp is capped at final target", () => {
  // baseline = 9000, ramp = 10000 → cap at 8500
  const r = computeStepTarget("lose_weight", "1990-01-01", [9000, 9000, 9000, 9000, null, null, null]);
  assert.equal(r.kind, "ramp");
  if (r.kind === "ramp") assert.equal(r.steps, 8500);
});

test("null dob treated as unknown age (under-60 adult bucket)", () => {
  const r = computeStepTarget("lose_weight", null, [5000, 5000, 5000, null, null, null, null]);
  assert.equal(r.kind, "final");
  if (r.kind === "final") assert.equal(r.steps, 8500);
});

test("7 days of data gives accurate ramp", () => {
  // baseline = 7000, ramp = 8000 ≤ final 8000 → 8000
  const r = computeStepTarget("maintain_weight", "1990-01-01", [7000, 7000, 7000, 7000, 7000, 7000, 7000]);
  assert.equal(r.kind, "ramp");
  if (r.kind === "ramp") assert.equal(r.steps, 8000);
});

test("gain_muscle: cap at 7000 regardless of high baseline", () => {
  const r = computeStepTarget("gain_muscle", "1990-01-01", [10000, 10000, 10000, 10000, null, null, null]);
  assert.equal(r.kind, "ramp");
  if (r.kind === "ramp") assert.equal(r.steps, 7000);
});

// ── whyThisTarget ─────────────────────────────────────────────────────────────

test("whyThisTarget: no_target returns empty string", () => {
  assert.equal(whyThisTarget("lose_weight", { kind: "no_target" }), "");
});

test("whyThisTarget: teen messaging contains no weight-loss or calorie-burn framing", () => {
  const msg = whyThisTarget("lose_weight", { kind: "final", steps: 10_000, provisional: false }, 15);
  assert.ok(!msg.includes("calorie deficit"), "must not mention calorie deficit");
  assert.ok(!msg.includes("calorie"), "must not mention calorie");
  assert.ok(!msg.includes("weight"), "must not mention weight");
  assert.ok(msg.includes("not medical advice"), "must include disclaimer");
});

test("whyThisTarget: teen messaging applies for all goals", () => {
  for (const goal of ["lose_weight", "maintain_weight", "gain_muscle"] as const) {
    const msg = whyThisTarget(goal, { kind: "ramp", steps: 8000 }, 16);
    assert.ok(!msg.includes("calorie"), `goal=${goal}: must not mention calorie`);
    assert.ok(!msg.includes("weight"), `goal=${goal}: must not mention weight`);
  }
});

test("whyThisTarget: adult lose_weight mentions calorie deficit", () => {
  const msg = whyThisTarget("lose_weight", { kind: "ramp", steps: 8000 }, 30);
  assert.ok(msg.includes("calorie deficit"));
});

test("whyThisTarget: adult gain_muscle mentions strength training", () => {
  const msg = whyThisTarget("gain_muscle", { kind: "ramp", steps: 7000 }, 30);
  assert.ok(msg.includes("Strength training"));
});

test("whyThisTarget: provisional text is included when applicable", () => {
  const msg = whyThisTarget("lose_weight", { kind: "final", steps: 8500, provisional: true }, 30);
  assert.ok(msg.includes("provisional"));
});

test("whyThisTarget: provisional text absent when not provisional", () => {
  const msg = whyThisTarget("lose_weight", { kind: "ramp", steps: 8000 }, 30);
  assert.ok(!msg.includes("provisional"));
});

test("whyThisTarget: null age uses adult messaging", () => {
  const msg = whyThisTarget("lose_weight", { kind: "ramp", steps: 7000 }, null);
  assert.ok(msg.includes("calorie deficit"));
});
