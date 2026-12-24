/**
 * Calorie and macronutrient target calculation engine.
 *
 * Uses the Mifflin-St Jeor equation for BMR when sex and measurements are
 * available, with the Katch-McArdle formula as a fallback using weight alone.
 *
 * Activity multipliers and goal adjustments are well-established values used
 * in clinical nutrition practice.
 *
 * These are estimates — the UI informs users of this clearly.
 */

import type { ActivityLevel, FitnessGoal, BiologicalSex } from "@/types/database";

interface TargetInput {
  weight_kg?: number | null;
  height_cm?: number | null;
  date_of_birth?: string | null;
  biological_sex?: BiologicalSex | null;
  activity_level: ActivityLevel;
  goal_type: FitnessGoal;
}

interface DailyTargetValues {
  calories_kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  water_ml: number;
}

// Activity multipliers (PAL — physical activity level)
const ACTIVITY_MULTIPLIERS: Record<ActivityLevel, number> = {
  sedentary:          1.2,   // desk job, little exercise
  lightly_active:     1.375, // light exercise 1–3 days/week
  moderately_active:  1.55,  // moderate exercise 3–5 days/week
  very_active:        1.725, // hard exercise 6–7 days/week
  extremely_active:   1.9,   // very hard exercise + physical job
};

// Calorie adjustments for goal (kcal/day relative to TDEE)
const GOAL_ADJUSTMENTS: Record<FitnessGoal, number> = {
  lose_weight:     -500, // ~0.5 kg/week loss
  gain_muscle:     +300, // lean bulk
  maintain_weight:    0,
};

/** Calculate age in full years from an ISO date string. */
function ageFromDob(dob: string): number {
  const birth = new Date(dob);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return age;
}

/**
 * Mifflin-St Jeor BMR (kcal/day)
 * Male:   10W + 6.25H − 5A + 5
 * Female: 10W + 6.25H − 5A − 161
 */
function mifflinBmr(
  weight_kg: number,
  height_cm: number,
  age: number,
  sex: BiologicalSex,
): number {
  const base = 10 * weight_kg + 6.25 * height_cm - 5 * age;
  return sex === "male" ? base + 5 : base - 161;
}

/**
 * Fallback BMR using weight only (rough estimate via Katch-McArdle
 * adjusted for average body composition).
 */
function weightOnlyBmr(weight_kg: number): number {
  // Assume ~25% body fat, then LBM = weight * 0.75
  // Katch-McArdle: BMR = 370 + 21.6 × LBM(kg)
  return 370 + 21.6 * (weight_kg * 0.75);
}

/**
 * Calculate personalized daily nutrition targets.
 *
 * Returns safe minimums (1200 kcal for all, 50 g protein) even if input is
 * sparse. All returned values are rounded to 1 decimal place.
 */
export function calculateDailyTargets(input: TargetInput): DailyTargetValues {
  const { weight_kg, height_cm, date_of_birth, biological_sex, activity_level, goal_type } = input;

  // ── BMR ──────────────────────────────────────────────────────────────────
  let bmr: number;

  if (weight_kg && height_cm && date_of_birth && biological_sex) {
    const age = ageFromDob(date_of_birth);
    bmr = mifflinBmr(weight_kg, height_cm, age, biological_sex);
  } else if (weight_kg) {
    bmr = weightOnlyBmr(weight_kg);
  } else {
    // No body data — use a reasonable population average
    bmr = 1600;
  }

  // ── TDEE (total daily energy expenditure) ────────────────────────────────
  const tdee = bmr * ACTIVITY_MULTIPLIERS[activity_level];

  // ── Calorie target with goal adjustment ──────────────────────────────────
  const rawCalories = tdee + GOAL_ADJUSTMENTS[goal_type];

  // Safety floor: never recommend below 1200 kcal (all genders)
  const calories_kcal = Math.max(1200, Math.round(rawCalories * 10) / 10);

  // ── Macronutrient split ───────────────────────────────────────────────────
  // Protein: higher for muscle gain, standard for others
  // Fat: 25–30% of calories
  // Carbs: remainder

  let proteinMultiplier: number; // g per kg body weight
  switch (goal_type) {
    case "gain_muscle":
      proteinMultiplier = 2.0; // 2 g/kg — well-supported for hypertrophy
      break;
    case "lose_weight":
      proteinMultiplier = 1.8; // higher protein preserves muscle in deficit
      break;
    default:
      proteinMultiplier = 1.6; // maintenance
  }

  const bodyWeight = weight_kg ?? 70; // fallback to population average
  const protein_g = Math.max(50, Math.round(bodyWeight * proteinMultiplier * 10) / 10);

  // Fat: 28% of calories
  const fat_g = Math.round((calories_kcal * 0.28) / 9 * 10) / 10;

  // Carbs: fill remaining calories
  const proteinCalories = protein_g * 4;
  const fatCalories     = fat_g * 9;
  const carbCalories    = Math.max(0, calories_kcal - proteinCalories - fatCalories);
  const carbs_g         = Math.round((carbCalories / 4) * 10) / 10;

  // ── Fiber ─────────────────────────────────────────────────────────────────
  // General recommendation: 14 g per 1000 kcal (DRI)
  const fiber_g = Math.round((calories_kcal / 1000) * 14 * 10) / 10;

  // ── Water ─────────────────────────────────────────────────────────────────
  // 35 ml per kg body weight (European Food Safety Authority guideline)
  const water_ml = Math.round((bodyWeight * 35) / 50) * 50; // round to nearest 50 ml

  return {
    calories_kcal,
    protein_g,
    carbs_g,
    fat_g,
    fiber_g,
    water_ml: Math.max(1500, water_ml),
  };
}

/** Human-readable labels for the UI */
export const ACTIVITY_LEVEL_LABELS: Record<ActivityLevel, string> = {
  sedentary:          "Sedentary (little or no exercise)",
  lightly_active:     "Lightly active (light exercise 1–3 days/week)",
  moderately_active:  "Moderately active (moderate exercise 3–5 days/week)",
  very_active:        "Very active (hard exercise 6–7 days/week)",
  extremely_active:   "Extremely active (very hard exercise + physical job)",
};

export const FITNESS_GOAL_LABELS: Record<FitnessGoal, string> = {
  lose_weight:     "Lose weight",
  gain_muscle:     "Gain muscle",
  maintain_weight: "Maintain weight",
};
