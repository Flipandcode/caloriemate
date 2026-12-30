/**
 * CalorieMate — Clinical Nutrition Target Engine
 *
 * Equations and references:
 *
 * BMR:
 *   Mifflin-St Jeor (1990) — gold standard, ±10% accuracy in validation studies
 *   Katch-McArdle as weight-only fallback (assumes ~20% body fat)
 *
 * TDEE:
 *   PAL multipliers from FAO/WHO/UNU (2001) human energy requirements report
 *
 * Calorie targets:
 *   Fat loss: 10–20% deficit below TDEE (never below 1200 kcal women / 1500 kcal men)
 *   Muscle gain: 10–15% surplus above TDEE (lean bulk — minimises fat gain)
 *   Maintenance: TDEE
 *
 * Protein:
 *   Fat loss:    1.8–2.4 g/kg (higher end preserves lean mass in deficit — ISSN 2017)
 *   Muscle gain: 1.6–2.2 g/kg (hypertrophy range — Morton et al. 2018 meta-analysis)
 *   Maintenance: 1.4–1.8 g/kg
 *
 * Fat:
 *   Fat loss:    25–30% of calories (supports hormone function in deficit)
 *   Muscle gain: 20–25% of calories (more room for carbs to fuel training)
 *   Maintenance: 25–35% of calories
 *
 * Fiber:
 *   Academy of Nutrition and Dietetics: 14g per 1000 kcal, minimum 25g women / 38g men
 *
 * Water:
 *   EFSA (2010): 35 ml/kg body weight
 */

import type { ActivityLevel, FitnessGoal, BiologicalSex } from "@/types/database";

// ─── Types ────────────────────────────────────────────────────────────────────

export interface TargetInput {
  weight_kg?: number | null;
  height_cm?: number | null;
  date_of_birth?: string | null;
  biological_sex?: BiologicalSex | null;
  activity_level: ActivityLevel;
  goal_type: FitnessGoal;
}

export interface DailyTargetValues {
  calories_kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  water_ml: number;
}

export interface CalculationDetail {
  bmr: number;
  tdee: number;
  bmi: number | null;
  bmr_equation: "mifflin_st_jeor" | "katch_mcardle" | "population_average";
  deficit_or_surplus_kcal: number;
  deficit_pct: number;
}

export interface TargetResult {
  targets: DailyTargetValues;
  detail: CalculationDetail;
}

// ─── Constants ────────────────────────────────────────────────────────────────

/**
 * PAL multipliers — FAO/WHO/UNU 2001.
 * These are the most widely validated activity multipliers in clinical practice.
 */
const PAL: Record<ActivityLevel, number> = {
  sedentary:         1.2,    // desk job, no exercise
  lightly_active:    1.375,  // 1–3 days light exercise/week
  moderately_active: 1.55,   // 3–5 days moderate exercise/week
  very_active:       1.725,  // 6–7 days hard exercise/week
  extremely_active:  1.9,    // twice/day training or hard physical job
};

/**
 * Minimum safe calorie intake by sex.
 * Below these, nutrient deficiencies become clinically significant.
 * Source: Academy of Nutrition and Dietetics
 */
const CALORIE_FLOOR: Record<"male" | "female" | "unknown", number> = {
  male:    1500,
  female:  1200,
  unknown: 1300, // conservative midpoint when sex not provided
};

/**
 * Maximum recommended deficit as a fraction of TDEE.
 * 20% is the clinical upper limit for sustainable fat loss.
 * Beyond this, lean mass loss accelerates significantly.
 */
const MAX_DEFICIT_FRACTION = 0.20;

/**
 * Maximum recommended surplus as a fraction of TDEE for lean bulk.
 * 15% surplus minimises fat gain while supporting hypertrophy.
 */
const MAX_SURPLUS_FRACTION = 0.15;

// ─── BMR equations ────────────────────────────────────────────────────────────

function ageFromDob(dob: string): number {
  const birth = new Date(dob);
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) age--;
  return Math.max(13, Math.min(age, 100)); // clamp to valid range
}

/**
 * Mifflin-St Jeor (1990) — most accurate general-population BMR equation.
 * Validated within ±10% for 80% of adults (Frankenfield et al. 2005).
 *
 * Male:   BMR = 10W + 6.25H − 5A + 5
 * Female: BMR = 10W + 6.25H − 5A − 161
 */
function mifflinStJeor(w: number, h: number, age: number, sex: BiologicalSex): number {
  const base = 10 * w + 6.25 * h - 5 * age;
  return sex === "male" ? base + 5 : base - 161;
}

/**
 * Katch-McArdle — weight-only fallback.
 * Assumes 20% body fat (conservative general-population average).
 * LBM = weight × 0.80
 * BMR = 370 + 21.6 × LBM
 */
function katchMcArdle(w: number): number {
  const lbm = w * 0.80;
  return 370 + 21.6 * lbm;
}

function bmi(weight_kg: number, height_cm: number): number {
  const hm = height_cm / 100;
  return Math.round((weight_kg / (hm * hm)) * 10) / 10;
}

// ─── Main calculation ─────────────────────────────────────────────────────────

function round1(n: number): number { return Math.round(n * 10) / 10; }
function round0(n: number): number { return Math.round(n); }

export function calculateDailyTargets(input: TargetInput): DailyTargetValues {
  return calculateDailyTargetsWithDetail(input).targets;
}

export function calculateDailyTargetsWithDetail(input: TargetInput): TargetResult {
  const { weight_kg, height_cm, date_of_birth, biological_sex, activity_level, goal_type } = input;

  const sex = biological_sex ?? "unknown";
  const w   = weight_kg  ?? 70;   // fallback: average adult
  const h   = height_cm  ?? 170;  // fallback: average adult

  // ── 1. BMR ────────────────────────────────────────────────────────────────
  let bmr: number;
  let bmrEquation: CalculationDetail["bmr_equation"];

  if (weight_kg && height_cm && date_of_birth && biological_sex) {
    const age = ageFromDob(date_of_birth);
    bmr = mifflinStJeor(weight_kg, height_cm, age, biological_sex);
    bmrEquation = "mifflin_st_jeor";
  } else if (weight_kg) {
    bmr = katchMcArdle(weight_kg);
    bmrEquation = "katch_mcardle";
  } else {
    bmr = sex === "male" ? 1800 : sex === "female" ? 1550 : 1680;
    bmrEquation = "population_average";
  }

  // Guard against physiologically impossible BMR values
  bmr = Math.max(1000, Math.min(bmr, 4000));

  // ── 2. TDEE ───────────────────────────────────────────────────────────────
  const tdee = round0(bmr * PAL[activity_level]);

  // ── 3. Calorie target ─────────────────────────────────────────────────────
  const floor = CALORIE_FLOOR[sex];
  let targetCalories: number;
  let deficitOrSurplus: number;

  if (goal_type === "lose_weight") {
    // 15% deficit — aggressive enough to lose ~0.5–0.75 kg/week but sustainable
    // Capped at 20% to protect lean mass
    const idealDeficit = tdee * 0.15;
    const cappedDeficit = Math.min(idealDeficit, tdee * MAX_DEFICIT_FRACTION);
    deficitOrSurplus = -Math.round(cappedDeficit);
    targetCalories = Math.max(floor, tdee + deficitOrSurplus);

  } else if (goal_type === "gain_muscle") {
    // 10% surplus for lean bulk — high enough to support hypertrophy,
    // low enough to minimise fat gain
    const idealSurplus = tdee * 0.10;
    const cappedSurplus = Math.min(idealSurplus, tdee * MAX_SURPLUS_FRACTION);
    deficitOrSurplus = Math.round(cappedSurplus);
    targetCalories = tdee + deficitOrSurplus;

  } else {
    deficitOrSurplus = 0;
    targetCalories = tdee;
  }

  const calories_kcal = round0(targetCalories);
  const deficitPct    = round1(Math.abs(deficitOrSurplus) / tdee * 100);

  // ── 4. Protein ────────────────────────────────────────────────────────────
  /**
   * Protein targets by goal (g/kg body weight):
   *
   * Fat loss:    2.0–2.4 g/kg — highest range to maximally preserve muscle
   *              during caloric deficit (Helms et al. 2014, Stokes et al. 2018)
   *
   * Muscle gain: 1.6–2.2 g/kg — sufficient for hypertrophy
   *              (Morton et al. 2018 meta-analysis: no benefit above 1.62 g/kg
   *               on average, but individuals vary so we use 2.0 g/kg)
   *
   * Maintenance: 1.4–1.8 g/kg — adequate for active adults
   *              (ISSN Position Stand 2017)
   */
  const proteinPerKg: Record<FitnessGoal, number> = {
    lose_weight:     2.2,  // maximum muscle preservation
    gain_muscle:     2.0,  // support hypertrophy
    maintain_weight: 1.6,  // general active adult
  };

  const bodyWeight = weight_kg ?? 70;

  // Absolute minimum: 0.8 g/kg (RDA baseline) or 60g — whichever is higher
  const proteinMin = Math.max(60, bodyWeight * 0.8);
  const protein_g  = round1(Math.max(proteinMin, bodyWeight * proteinPerKg[goal_type]));

  // ── 5. Fat ────────────────────────────────────────────────────────────────
  /**
   * Fat percentage of calories:
   * - Fat loss:    25% — lower end supports larger carb/protein share
   * - Muscle gain: 25% — leaves more room for carbs to fuel training
   * - Maintenance: 30% — standard balanced diet
   *
   * Minimum 20% fat is clinically important — below this, fat-soluble vitamin
   * absorption (A, D, E, K) and hormone production are compromised.
   */
  const fatPctOfCalories: Record<FitnessGoal, number> = {
    lose_weight:     0.25,
    gain_muscle:     0.25,
    maintain_weight: 0.30,
  };

  const fat_g = round1(
    Math.max(
      bodyWeight * 0.5,  // absolute minimum ~0.5g/kg (clinical floor)
      (calories_kcal * fatPctOfCalories[goal_type]) / 9,
    ),
  );

  // ── 6. Carbohydrates ──────────────────────────────────────────────────────
  // Fill remaining calories after protein and fat
  const proteinCals = protein_g * 4;
  const fatCals     = fat_g * 9;
  const carbCals    = Math.max(0, calories_kcal - proteinCals - fatCals);
  const carbs_g     = round1(carbCals / 4);

  // ── 7. Fiber ──────────────────────────────────────────────────────────────
  // Academy of Nutrition and Dietetics: 14g/1000 kcal
  // Minimum: 25g women, 38g men (DRI 2005)
  const fiberFromCalories = (calories_kcal / 1000) * 14;
  const fiberMin = sex === "male" ? 38 : sex === "female" ? 25 : 30;
  const fiber_g  = round1(Math.max(fiberMin, fiberFromCalories));

  // ── 8. Water ──────────────────────────────────────────────────────────────
  // EFSA (2010): 35 ml/kg, minimum 2000 ml
  // Add 500ml for every hour of vigorous exercise (we don't have exercise data,
  // so we account for it via the activity multiplier proxy)
  const baseWater    = bodyWeight * 35;
  const activityBonus: Record<ActivityLevel, number> = {
    sedentary:         0,
    lightly_active:    200,
    moderately_active: 400,
    very_active:       600,
    extremely_active:  800,
  };
  const water_ml = Math.max(2000, round0(baseWater + activityBonus[activity_level]));

  // ── BMI ───────────────────────────────────────────────────────────────────
  const bmiValue = weight_kg && height_cm ? bmi(weight_kg, height_cm) : null;

  return {
    targets: {
      calories_kcal,
      protein_g,
      carbs_g,
      fat_g,
      fiber_g,
      water_ml,
    },
    detail: {
      bmr:                     round0(bmr),
      tdee:                    round0(tdee),
      bmi:                     bmiValue,
      bmr_equation:            bmrEquation,
      deficit_or_surplus_kcal: deficitOrSurplus,
      deficit_pct:             deficitPct,
    },
  };
}

// ─── Labels ───────────────────────────────────────────────────────────────────

export const ACTIVITY_LEVEL_LABELS: Record<ActivityLevel, string> = {
  sedentary:         "Sedentary (desk job, no exercise)",
  lightly_active:    "Lightly active (1–3 days exercise/week)",
  moderately_active: "Moderately active (3–5 days exercise/week)",
  very_active:       "Very active (6–7 days exercise/week)",
  extremely_active:  "Extremely active (twice/day training or physical job)",
};

export const FITNESS_GOAL_LABELS: Record<FitnessGoal, string> = {
  lose_weight:     "Lose weight",
  gain_muscle:     "Gain muscle",
  maintain_weight: "Maintain weight",
};
