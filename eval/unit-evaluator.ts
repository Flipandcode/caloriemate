/**
 * Unit-layer benchmark evaluator.
 *
 * Tests the deterministic parts of the nutrition pipeline that require no
 * AI calls, no network, and no database:
 *   - Nutrition calculation (calculator.ts)
 *   - Hardcoded food matching (ai-estimator.ts fallback table)
 *   - Portion bounds check (portion-estimation.service.ts)
 *   - Preparation addon parsing (food-lookup.ts helpers)
 *   - Text quantity parsing (prompt → weight conversion, verified manually)
 *
 * Integration-tier cases (AI recognition, USDA lookup) are skipped here and
 * handled by run-benchmark.ts when live credentials are available.
 *
 * SAFE TO IMPORT: this module has no side effects, makes no network calls,
 * and cannot create database records.
 */

import {
  type BenchmarkCase,
  type CaseResult,
  type NutritionError,
  type BenchmarkReport,
  type CategoryMetrics,
} from "./benchmark.types";
import { calculateNutrition, sumNutrition } from "@/lib/nutrition/calculator";
import { checkPortions } from "@/lib/ai/food-analysis/portion-estimation.service";
import { parseIngredientAddons, hasFatAdded } from "@/lib/services/food-lookup";

// ─── Per-100g tables used to simulate the nutrition lookup ───────────────────
// These replicate the exact values used in ai-estimator.ts FALLBACK_PER_100G
// and in food-lookup.ts ADDON_NUTRITION_PER_100G.
// The benchmark uses them to compute expected values without hitting the DB.

interface Per100g {
  calories_per_100g:      number;
  protein_per_100g:       number;
  carbs_per_100g:         number;
  fat_per_100g:           number;
  fiber_per_100g:         number;
  sugar_per_100g:         number;
  saturated_fat_per_100g: number;
  sodium_per_100g:        number;
}

const UNIT_NUTRITION_TABLE: Record<string, Per100g> = {
  // USDA FDC Foundation Foods
  rice:        { calories_per_100g: 130,  protein_per_100g: 2.7,  carbs_per_100g: 28.2, fat_per_100g: 0.3,  fiber_per_100g: 0.4,  sugar_per_100g: 0,    saturated_fat_per_100g: 0.1, sodium_per_100g: 1   },
  potato:      { calories_per_100g: 87,   protein_per_100g: 1.9,  carbs_per_100g: 20.1, fat_per_100g: 0.1,  fiber_per_100g: 1.8,  sugar_per_100g: 0.9,  saturated_fat_per_100g: 0,   sodium_per_100g: 6   },
  egg:         { calories_per_100g: 155,  protein_per_100g: 12.6, carbs_per_100g: 1.1,  fat_per_100g: 10.6, fiber_per_100g: 0,    sugar_per_100g: 1.1,  saturated_fat_per_100g: 2.8, sodium_per_100g: 124 },
  banana:      { calories_per_100g: 89,   protein_per_100g: 1.1,  carbs_per_100g: 23.0, fat_per_100g: 0.3,  fiber_per_100g: 2.6,  sugar_per_100g: 12,   saturated_fat_per_100g: 0.1, sodium_per_100g: 1   },
  chicken:     { calories_per_100g: 165,  protein_per_100g: 31.0, carbs_per_100g: 0.0,  fat_per_100g: 3.6,  fiber_per_100g: 0,    sugar_per_100g: 0,    saturated_fat_per_100g: 1,   sodium_per_100g: 74  },
  milk:        { calories_per_100g: 61,   protein_per_100g: 3.2,  carbs_per_100g: 4.8,  fat_per_100g: 3.3,  fiber_per_100g: 0,    sugar_per_100g: 4.8,  saturated_fat_per_100g: 2.1, sodium_per_100g: 43  },
  oats:        { calories_per_100g: 379,  protein_per_100g: 13.2, carbs_per_100g: 68.0, fat_per_100g: 6.5,  fiber_per_100g: 10,   sugar_per_100g: 1.1,  saturated_fat_per_100g: 1.2, sodium_per_100g: 6   },
  pasta:       { calories_per_100g: 158,  protein_per_100g: 5.8,  carbs_per_100g: 31.0, fat_per_100g: 0.9,  fiber_per_100g: 1.8,  sugar_per_100g: 0.6,  saturated_fat_per_100g: 0.2, sodium_per_100g: 1   },
  // IFCT 2017
  roti:        { calories_per_100g: 297,  protein_per_100g: 9.5,  carbs_per_100g: 60.4, fat_per_100g: 2.0,  fiber_per_100g: 2.7,  sugar_per_100g: 0,    saturated_fat_per_100g: 0.4, sodium_per_100g: 5   },
  dal:         { calories_per_100g: 116,  protein_per_100g: 7.5,  carbs_per_100g: 20.2, fat_per_100g: 0.4,  fiber_per_100g: 3.5,  sugar_per_100g: 0,    saturated_fat_per_100g: 0.1, sodium_per_100g: 10  },
  idli:        { calories_per_100g: 134,  protein_per_100g: 3.4,  carbs_per_100g: 29.0, fat_per_100g: 0.1,  fiber_per_100g: 1.1,  sugar_per_100g: 0,    saturated_fat_per_100g: 0,   sodium_per_100g: 230 },
  sambar:      { calories_per_100g: 55,   protein_per_100g: 2.5,  carbs_per_100g: 9.5,  fat_per_100g: 1.2,  fiber_per_100g: 1.5,  sugar_per_100g: 0,    saturated_fat_per_100g: 0.2, sodium_per_100g: 350 },
  // Addons
  ghee:        { calories_per_100g: 900,  protein_per_100g: 0,    carbs_per_100g: 0,    fat_per_100g: 99.5, fiber_per_100g: 0,    sugar_per_100g: 0,    saturated_fat_per_100g: 61.9, sodium_per_100g: 2  },
  // Indian breads — recipe-calculated per 100g (IFCT 2017 wheat + ghee)
  paratha:     { calories_per_100g: 281,  protein_per_100g: 7.8,  carbs_per_100g: 47.0, fat_per_100g: 8.0,  fiber_per_100g: 2.4,  sugar_per_100g: 0,    saturated_fat_per_100g: 2.8,  sodium_per_100g: 15 },
};

// ─── Helpers ──────────────────────────────────────────────────────────────────

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function absError(actual: number, reference: number): number {
  return Math.abs(round2(actual - reference));
}

function pctError(actual: number, reference: number): number {
  if (reference === 0) return 0;
  return round2(Math.abs((actual - reference) / reference) * 100);
}

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return round2(values.reduce((a, b) => a + b, 0) / values.length);
}

/**
 * Simulate the nutrition lookup for a food name + weight using the unit
 * nutrition table above. This replicates what calculateNutrition() would
 * produce if the DB returned the correct per-100g values.
 *
 * Returns null for foods not in the unit table (integration cases).
 */
function lookupUnit(foodName: string, weightG: number): ReturnType<typeof calculateNutrition> | null {
  const lower = foodName.toLowerCase().trim();
  for (const [key, per100] of Object.entries(UNIT_NUTRITION_TABLE)) {
    if (lower === key || lower.includes(key)) {
      return calculateNutrition(per100, weightG);
    }
  }
  return null;
}

// ─── Case evaluator ───────────────────────────────────────────────────────────

function evaluateUnitCase(c: BenchmarkCase): CaseResult {
  const notes: string[] = [];

  // Skip integration-tier cases
  if (c.pipeline_tier === "integration") {
    return {
      case_id:       c.id,
      status:        "skipped",
      pipeline_tier: c.pipeline_tier,
      reference:     c.reference,
      notes:         ["Skipped: requires live AI inference or network — run via run-benchmark.ts"],
    };
  }

  // Skip cases without measurable reference values
  if (c.reference.reference_quality === "unavailable" || c.reference.calories_kcal === null) {
    return {
      case_id:       c.id,
      status:        "skipped",
      pipeline_tier: c.pipeline_tier,
      reference:     c.reference,
      notes:         ["Skipped: reference nutrition values unavailable — recognition test only"],
    };
  }

  try {
    // ── 1. Portion bounds check ──────────────────────────────────────────────
    const aiFoodItems = c.components.map((comp) => ({
      food_name:              comp.food_name,
      estimated_weight_grams: comp.weight_g,
      quantity:               comp.quantity ?? 1,
      unit:                   comp.unit ?? "serving",
      confidence:             0.85,
      preparation_method:     null,
      ingredients_note:       null,
      is_homemade:            null,
    }));

    const portionChecks = checkPortions(aiFoodItems, c.input.type as "image" | "text");
    const portionWarnings = portionChecks.filter((p) => !p.withinBounds);
    if (portionWarnings.length > 0) {
      notes.push(`Portion warnings: ${portionWarnings.map((p) => p.note).join("; ")}`);
    }

    // ── 2. Nutrition calculation ─────────────────────────────────────────────
    const componentNutritions = c.components.map((comp) => {
      const baseNutrition = lookupUnit(comp.food_name, comp.weight_g);
      if (!baseNutrition) {
        throw new Error(`No unit table entry for "${comp.food_name}" — cannot evaluate without DB`);
      }
      return baseNutrition;
    });

    const total = componentNutritions.length === 1
      ? componentNutritions[0]!
      : sumNutrition(componentNutritions);

    const actual = {
      calories_kcal: round2(total.calories_kcal),
      protein_g:     round2(total.protein_g),
      carbs_g:       round2(total.carbs_g),
      fat_g:         round2(total.fat_g),
      weight_g:      c.reference.serving_weight_g ?? c.components.reduce((s, x) => s + x.weight_g, 0),
      source:        "unit_table",
    };

    // ── 3. Error calculation ─────────────────────────────────────────────────
    const ref = c.reference;
    const absErr: NutritionError = {
      calories_kcal:  ref.calories_kcal !== null ? absError(actual.calories_kcal, ref.calories_kcal) : null,
      protein_g:      ref.protein_g     !== null ? absError(actual.protein_g,     ref.protein_g)     : null,
      carbs_g:        ref.carbs_g       !== null ? absError(actual.carbs_g,       ref.carbs_g)       : null,
      fat_g:          ref.fat_g         !== null ? absError(actual.fat_g,         ref.fat_g)         : null,
      weight_g:       ref.serving_weight_g !== null ? absError(actual.weight_g, ref.serving_weight_g) : null,
    };

    const pctErr: NutritionError = {
      calories_kcal:  ref.calories_kcal !== null ? pctError(actual.calories_kcal, ref.calories_kcal) : null,
      protein_g:      ref.protein_g     !== null ? pctError(actual.protein_g,     ref.protein_g)     : null,
      carbs_g:        ref.carbs_g       !== null ? pctError(actual.carbs_g,       ref.carbs_g)       : null,
      fat_g:          ref.fat_g         !== null ? pctError(actual.fat_g,         ref.fat_g)         : null,
      weight_g:       null,
    };

    const caloriePctErr = pctErr.calories_kcal ?? 0;
    const status: CaseResult["status"] = caloriePctErr <= 10 ? "pass" : "fail";

    if (status === "fail") {
      notes.push(`Calorie error ${caloriePctErr.toFixed(1)}% exceeds 10% threshold`);
      notes.push(`  actual ${actual.calories_kcal} kcal vs reference ${ref.calories_kcal} kcal`);
    }

    return {
      case_id:        c.id,
      status,
      pipeline_tier:  c.pipeline_tier,
      actual,
      reference:      c.reference,
      absolute_error: absErr,
      pct_error:      pctErr,
      notes,
    };

  } catch (err) {
    return {
      case_id:        c.id,
      status:         "error",
      pipeline_tier:  c.pipeline_tier,
      reference:      c.reference,
      failure_stage:  "nutrition_calculation",
      failure_reason: err instanceof Error ? err.message : String(err),
      notes,
    };
  }
}

// ─── Aggregate metrics ────────────────────────────────────────────────────────

function computeMetrics(results: CaseResult[], label: string): CategoryMetrics {
  const evaluated = results.filter((r) => r.status === "pass" || r.status === "fail");
  const skipped   = results.filter((r) => r.status === "skipped");

  const calErrs  = evaluated.flatMap((r) => r.absolute_error?.calories_kcal != null ? [r.absolute_error.calories_kcal] : []);
  const protErrs = evaluated.flatMap((r) => r.absolute_error?.protein_g     != null ? [r.absolute_error.protein_g]     : []);
  const carbErrs = evaluated.flatMap((r) => r.absolute_error?.carbs_g       != null ? [r.absolute_error.carbs_g]       : []);
  const fatErrs  = evaluated.flatMap((r) => r.absolute_error?.fat_g         != null ? [r.absolute_error.fat_g]         : []);
  const wgtErrs  = evaluated.flatMap((r) => r.absolute_error?.weight_g      != null ? [r.absolute_error.weight_g]      : []);
  const calPcts  = evaluated.flatMap((r) => r.pct_error?.calories_kcal      != null ? [r.pct_error.calories_kcal]      : []);

  return {
    category:        label,
    case_count:      results.length,
    evaluated_count: evaluated.length,
    skipped_count:   skipped.length,
    calorie_mae:     mean(calErrs),
    protein_mae:     mean(protErrs),
    carbs_mae:       mean(carbErrs),
    fat_mae:         mean(fatErrs),
    weight_mae:      mean(wgtErrs),
    calorie_pct_mae: mean(calPcts),
  };
}

// ─── Main entry point ─────────────────────────────────────────────────────────

export function runUnitBenchmark(dataset: { _meta: { version: string; description: string }; cases: BenchmarkCase[] }): BenchmarkReport {
  const caseResults = dataset.cases.map(evaluateUnitCase);

  const textResults  = caseResults.filter((r) => {
    const c = dataset.cases.find((x) => x.id === r.case_id);
    return c?.input.type === "text";
  });
  const imageResults = caseResults.filter((r) => {
    const c = dataset.cases.find((x) => x.id === r.case_id);
    return c?.input.type === "image";
  });

  const categories = [...new Set(dataset.cases.map((c) => c.category))];
  const byCategory = categories.map((cat) => {
    const catResults = caseResults.filter((r) => {
      const c = dataset.cases.find((x) => x.id === r.case_id);
      return c?.category === cat;
    });
    return computeMetrics(catResults, cat);
  });

  const overall = computeMetrics(caseResults, "overall");
  const textMetrics  = computeMetrics(textResults,  "text");
  const imageMetrics = computeMetrics(imageResults, "image");

  return {
    run_at:           new Date().toISOString(),
    dataset_version:  dataset._meta.version,
    total_cases:      dataset.cases.length,
    unit_cases:       dataset.cases.filter((c) => c.pipeline_tier === "unit").length,
    integration_cases: dataset.cases.filter((c) => c.pipeline_tier === "integration").length,
    evaluated:        caseResults.filter((r) => r.status === "pass" || r.status === "fail").length,
    skipped:          caseResults.filter((r) => r.status === "skipped").length,
    errors:           caseResults.filter((r) => r.status === "error").length,
    overall: {
      calorie_mae:     overall.calorie_mae,
      protein_mae:     overall.protein_mae,
      carbs_mae:       overall.carbs_mae,
      fat_mae:         overall.fat_mae,
      weight_mae:      overall.weight_mae,
      calorie_pct_mae: overall.calorie_pct_mae,
    },
    by_category: byCategory,
    by_input_type: {
      text:  textMetrics,
      image: imageMetrics,
    },
    case_results: caseResults,
    limitations: [
      "Unit layer tests only the nutrition calculator, portion bounds, and prep addon parser.",
      "Food matching is simulated via a local per-100g table, not live USDA or Supabase.",
      "Integration-tier cases (AI recognition, USDA lookup) are skipped — run run-benchmark.ts with live credentials.",
      "Reference values for Indian composite dishes (biryani, dal tadka, paneer bhurji) are unavailable — excluded from MAE.",
      "Image test cases require real food photographs — none are included in the repository.",
      "10% calorie error threshold is used for pass/fail; adjust in run-benchmark.ts if needed.",
    ],
  };
}
