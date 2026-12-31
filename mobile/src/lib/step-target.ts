/**
 * Step-target calculation logic.
 * Pure functions only — no React, no platform imports.
 */

import type { Goal } from "./types";

// ── Final daily step targets ───────────────────────────────────────────────

/** Final targets by [goal][ageGroup]: under60 / 60+ */
const FINAL_TARGETS: Record<Goal, { under60: number; over60: number }> = {
  lose_weight:     { under60: 8500, over60: 8000 },
  maintain_weight: { under60: 8000, over60: 7000 },
  gain_muscle:     { under60: 7000, over60: 7000 },
};

/** Final target for ages 13–17: same 10,000 for every goal. */
const TEEN_TARGET = 10_000;

export function finalTarget(goal: Goal, ageYears: number | null): number {
  // Unknown age → treat as under 60 adult.
  if (ageYears !== null && ageYears >= 13 && ageYears < 18) return TEEN_TARGET;
  const bucket = FINAL_TARGETS[goal];
  const isOver60 = ageYears !== null && ageYears >= 60;
  return isOver60 ? bucket.over60 : bucket.under60;
}

// ── Age helper ────────────────────────────────────────────────────────────

/** Returns age in whole years from a YYYY-MM-DD birth date, or null if absent/invalid. */
export function ageFromDob(dob: string | null | undefined, today = new Date()): number | null {
  if (!dob) return null;
  const parts = dob.split("-");
  if (parts.length !== 3) return null;
  const y = Number(parts[0]);
  const m = Number(parts[1]);
  const d = Number(parts[2]);
  if (isNaN(y) || isNaN(m) || isNaN(d)) return null;
  const birth = new Date(y, m - 1, d);
  if (isNaN(birth.getTime())) return null;
  let age = today.getFullYear() - birth.getFullYear();
  const hadBirthday =
    today.getMonth() > birth.getMonth() ||
    (today.getMonth() === birth.getMonth() && today.getDate() >= birth.getDate());
  if (!hadBirthday) age -= 1;
  return age;
}

// ── Ramp-up target ────────────────────────────────────────────────────────

export type StepTargetResult =
  | { kind: "final"; steps: number; provisional: boolean }
  | { kind: "ramp"; steps: number }
  | { kind: "no_target" }; // under 13

/**
 * Compute today's step target.
 *
 * @param goal         User's goal type.
 * @param dob          YYYY-MM-DD date of birth string (or null).
 * @param history      Step counts for each of the last 7 days (not including today).
 *                     Pass undefined/null days as null to indicate no data.
 */
export function computeStepTarget(
  goal: Goal,
  dob: string | null | undefined,
  history: (number | null)[],
): StepTargetResult {
  const age = ageFromDob(dob);

  // Under 13: show steps only, no target.
  if (age !== null && age < 13) return { kind: "no_target" };

  const final = finalTarget(goal, age);

  // Days with actual data (non-null, non-zero).
  const dataPoints = history.filter((v): v is number => v !== null && v > 0);

  if (dataPoints.length < 4) {
    return { kind: "final", steps: final, provisional: true };
  }

  const baseline = Math.round(dataPoints.reduce((s, v) => s + v, 0) / dataPoints.length);
  const ramped = Math.min(final, baseline + 1000);
  // Round to nearest 500.
  const rounded = Math.round(ramped / 500) * 500;

  return { kind: "ramp", steps: rounded };
}

// ── Goal description copy ─────────────────────────────────────────────────

export function whyThisTarget(
  goal: Goal,
  result: StepTargetResult,
  ageYears: number | null = null,
): string {
  if (result.kind === "no_target") return "";

  const provisional =
    result.kind === "final" && result.provisional
      ? " (provisional — based on fewer than 4 days of data)"
      : "";

  const isTeen = ageYears !== null && ageYears >= 13 && ageYears < 18;

  // Teens: neutral movement messaging, no weight-loss or calorie-burn framing.
  if (isTeen) {
    return (
      "Active teens benefit from daily movement for energy, focus and overall health. " +
      `Your target increases gradually as your baseline rises.${provisional} ` +
      "This is general guidance, not medical advice."
    );
  }

  const base: Record<Goal, string> = {
    lose_weight:
      "Walking helps create a calorie deficit without stressing your joints. " +
      "Your target increases gradually as your baseline rises.",
    maintain_weight:
      "Consistent daily movement supports metabolic health and energy balance.",
    gain_muscle:
      "Moderate steps keep you active without burning calories needed for muscle growth. " +
      "Strength training and adequate protein drive muscle gain — steps are supplementary.",
  };

  return `${base[goal]}${provisional} This is general guidance, not medical advice.`;
}
