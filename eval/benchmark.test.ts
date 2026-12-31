/**
 * CalorieMate nutrition accuracy benchmark — unit-layer test suite.
 *
 * Runs the deterministic portion of the benchmark (no AI, no network, no DB).
 * Integration-tier cases are skipped automatically.
 *
 * To run the full integration benchmark (requires live credentials):
 *   npx ts-node eval/run-benchmark.ts
 *
 * Pass/fail threshold: ≤10% calorie error relative to reference.
 */

import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { join } from "path";
import { runUnitBenchmark } from "./unit-evaluator";
import type { BenchmarkDataset, BenchmarkCase } from "./benchmark.types";
import { calculateNutrition, sumNutrition } from "@/lib/nutrition/calculator";
import { checkPortions, getTypicalWeight } from "@/lib/ai/food-analysis/portion-estimation.service";
import { parseIngredientAddons } from "@/lib/services/food-lookup";

// ─── Load dataset ─────────────────────────────────────────────────────────────

const dataset = JSON.parse(
  readFileSync(join(__dirname, "benchmark-cases.json"), "utf-8"),
) as BenchmarkDataset;

// ─── Dataset integrity checks ─────────────────────────────────────────────────

describe("Dataset integrity", () => {
  it("loads without error", () => {
    expect(dataset.cases.length).toBeGreaterThan(0);
    expect(dataset._meta.version).toBeTruthy();
  });

  it("every case has a unique id", () => {
    const ids = dataset.cases.map((c) => c.id);
    const unique = new Set(ids);
    expect(unique.size).toBe(ids.length);
  });

  it("every measured reference case has non-null calorie value", () => {
    const measured = dataset.cases.filter(
      (c) => c.reference.reference_quality === "measured",
    );
    for (const c of measured) {
      expect(c.reference.calories_kcal).not.toBeNull();
    }
  });

  it("every recipe_calculated case has non-null calorie value", () => {
    const rcalc = dataset.cases.filter(
      (c) => c.reference.reference_quality === "recipe_calculated",
    );
    for (const c of rcalc) {
      expect(c.reference.calories_kcal).not.toBeNull();
    }
  });

  it("every case has at least one component", () => {
    for (const c of dataset.cases) {
      expect(c.components.length).toBeGreaterThan(0);
    }
  });

  it("unit-tier cases have USDA_FDC, IFCT_2017, or recipe_calculated source", () => {
    const unitCases = dataset.cases.filter((c) => c.pipeline_tier === "unit");
    for (const c of unitCases) {
      expect(["USDA_FDC", "IFCT_2017", "recipe_calculated"]).toContain(c.reference.source);
    }
  });
});

// ─── Per-case calculator accuracy tests ──────────────────────────────────────

/**
 * Shared per-100g table — mirrors the values in unit-evaluator.ts.
 * We use it here to verify that calculateNutrition() produces the expected
 * result for each reference case independently of the evaluator.
 */
const PER_100G: Record<string, { calories_per_100g: number; protein_per_100g: number; carbs_per_100g: number; fat_per_100g: number; fiber_per_100g: number; sugar_per_100g: number; saturated_fat_per_100g: number; sodium_per_100g: number }> = {
  roti:    { calories_per_100g: 297,  protein_per_100g: 9.5,  carbs_per_100g: 60.4, fat_per_100g: 2.0,  fiber_per_100g: 2.7,  sugar_per_100g: 0,    saturated_fat_per_100g: 0.4, sodium_per_100g: 5   },
  dal:     { calories_per_100g: 116,  protein_per_100g: 7.5,  carbs_per_100g: 20.2, fat_per_100g: 0.4,  fiber_per_100g: 3.5,  sugar_per_100g: 0,    saturated_fat_per_100g: 0.1, sodium_per_100g: 10  },
  rice:    { calories_per_100g: 130,  protein_per_100g: 2.7,  carbs_per_100g: 28.2, fat_per_100g: 0.3,  fiber_per_100g: 0.4,  sugar_per_100g: 0,    saturated_fat_per_100g: 0.1, sodium_per_100g: 1   },
  idli:    { calories_per_100g: 134,  protein_per_100g: 3.4,  carbs_per_100g: 29.0, fat_per_100g: 0.1,  fiber_per_100g: 1.1,  sugar_per_100g: 0,    saturated_fat_per_100g: 0,   sodium_per_100g: 230 },
  sambar:  { calories_per_100g: 55,   protein_per_100g: 2.5,  carbs_per_100g: 9.5,  fat_per_100g: 1.2,  fiber_per_100g: 1.5,  sugar_per_100g: 0,    saturated_fat_per_100g: 0.2, sodium_per_100g: 350 },
  egg:     { calories_per_100g: 155,  protein_per_100g: 12.6, carbs_per_100g: 1.1,  fat_per_100g: 10.6, fiber_per_100g: 0,    sugar_per_100g: 1.1,  saturated_fat_per_100g: 2.8, sodium_per_100g: 124 },
  milk:    { calories_per_100g: 61,   protein_per_100g: 3.2,  carbs_per_100g: 4.8,  fat_per_100g: 3.3,  fiber_per_100g: 0,    sugar_per_100g: 4.8,  saturated_fat_per_100g: 2.1, sodium_per_100g: 43  },
  banana:  { calories_per_100g: 89,   protein_per_100g: 1.1,  carbs_per_100g: 23.0, fat_per_100g: 0.3,  fiber_per_100g: 2.6,  sugar_per_100g: 12,   saturated_fat_per_100g: 0.1, sodium_per_100g: 1   },
  oats:    { calories_per_100g: 379,  protein_per_100g: 13.2, carbs_per_100g: 68.0, fat_per_100g: 6.5,  fiber_per_100g: 10,   sugar_per_100g: 1.1,  saturated_fat_per_100g: 1.2, sodium_per_100g: 6   },
  chicken: { calories_per_100g: 165,  protein_per_100g: 31.0, carbs_per_100g: 0.0,  fat_per_100g: 3.6,  fiber_per_100g: 0,    sugar_per_100g: 0,    saturated_fat_per_100g: 1,   sodium_per_100g: 74  },
  potato:  { calories_per_100g: 87,   protein_per_100g: 1.9,  carbs_per_100g: 20.1, fat_per_100g: 0.1,  fiber_per_100g: 1.8,  sugar_per_100g: 0.9,  saturated_fat_per_100g: 0,   sodium_per_100g: 6   },
  pasta:   { calories_per_100g: 158,  protein_per_100g: 5.8,  carbs_per_100g: 31.0, fat_per_100g: 0.9,  fiber_per_100g: 1.8,  sugar_per_100g: 0.6,  saturated_fat_per_100g: 0.2, sodium_per_100g: 1   },
  ghee:    { calories_per_100g: 900,  protein_per_100g: 0,    carbs_per_100g: 0,    fat_per_100g: 99.5, fiber_per_100g: 0,    sugar_per_100g: 0,    saturated_fat_per_100g: 61.9, sodium_per_100g: 2  },
  // Recipe-calculated from IFCT 2017 wheat flour + ghee
  paratha: { calories_per_100g: 281,  protein_per_100g: 7.8,  carbs_per_100g: 47.0, fat_per_100g: 8.0,  fiber_per_100g: 2.4,  sugar_per_100g: 0,    saturated_fat_per_100g: 2.8,  sodium_per_100g: 15 },
};

function calc(key: string, weightG: number) {
  const per100 = PER_100G[key];
  if (!per100) throw new Error(`No per-100g entry for "${key}"`);
  return calculateNutrition(per100, weightG);
}

describe("TC-001: 2 rotis (80g) — IFCT 2017", () => {
  it("calories match reference ±10%", () => {
    const result = calc("roti", 80);
    expect(result.calories_kcal).toBeCloseTo(237.6, 0);
    expect(Math.abs(result.calories_kcal - 237.6) / 237.6).toBeLessThan(0.10);
  });
  it("protein matches reference", () => {
    expect(calc("roti", 80).protein_g).toBeCloseTo(7.6, 1);
  });
});

describe("TC-002: 1 roti + 1 tsp ghee — recipe calculated", () => {
  it("base roti 40g contributes ~118.8 kcal", () => {
    const roti = calc("roti", 40);
    expect(roti.calories_kcal).toBeCloseTo(118.8, 0);
  });
  it("parseIngredientAddons extracts 4g ghee from '1 tsp ghee'", () => {
    const addons = parseIngredientAddons("1 tsp ghee");
    expect(addons).toHaveLength(1);
    expect(addons[0]!.quantity_g).toBe(4);
  });
  it("ghee addon contributes ~36 kcal", () => {
    const addons = parseIngredientAddons("1 tsp ghee");
    expect(addons[0]!.nutrition.calories_kcal).toBeCloseTo(36, 0);
  });
  it("total ghee roti = roti + addon ≈ 154.8 kcal", () => {
    const roti = calc("roti", 40);
    const addons = parseIngredientAddons("1 tsp ghee");
    const total = sumNutrition([roti, ...addons.map((a) => a.nutrition)]);
    expect(total.calories_kcal).toBeCloseTo(154.8, 0);
    expect(Math.abs(total.calories_kcal - 154.8) / 154.8).toBeLessThan(0.10);
  });
});

describe("TC-003: 1 plain paratha (90g) — recipe calculated", () => {
  it("calories match reference ±10%", () => {
    const result = calc("paratha", 90);
    // 281 kcal/100g × 90g = 252.9 kcal (not 253 — the reference was rounded up by 0.1)
    expect(result.calories_kcal).toBeCloseTo(252.9, 0);
    expect(Math.abs(result.calories_kcal - 252.9) / 252.9).toBeLessThan(0.10);
  });
});

describe("TC-004: 1 bowl dal (180g) — IFCT 2017", () => {
  it("calories match reference ±10%", () => {
    const result = calc("dal", 180);
    expect(result.calories_kcal).toBeCloseTo(208.8, 0);
  });
  it("protein matches reference", () => {
    expect(calc("dal", 180).protein_g).toBeCloseTo(13.5, 0);
  });
});

describe("TC-005: 1 bowl rice (180g) — USDA FDC", () => {
  it("calories match reference ±10%", () => {
    expect(calc("rice", 180).calories_kcal).toBeCloseTo(234.0, 0);
  });
});

describe("TC-006: 2 idlis (90g) — IFCT 2017", () => {
  it("calories match reference ±10%", () => {
    const result = calc("idli", 90);
    expect(result.calories_kcal).toBeCloseTo(120.6, 0);
  });
});

describe("TC-007: sambar 150g — IFCT 2017", () => {
  it("calories match reference ±10%", () => {
    expect(calc("sambar", 150).calories_kcal).toBeCloseTo(82.5, 0);
  });
});

describe("TC-008: 1 egg (55g) — USDA FDC", () => {
  it("calories match reference ±10%", () => {
    expect(calc("egg", 55).calories_kcal).toBeCloseTo(85.3, 0);
  });
  it("protein matches reference", () => {
    expect(calc("egg", 55).protein_g).toBeCloseTo(6.9, 1);
  });
});

describe("TC-009: 6 eggs (330g) — USDA FDC quantity scaling", () => {
  it("calories correctly scale to 330g", () => {
    expect(calc("egg", 330).calories_kcal).toBeCloseTo(511.5, 0);
  });
  it("protein correctly scales to 330g", () => {
    expect(calc("egg", 330).protein_g).toBeCloseTo(41.6, 0);
  });
  it("6× result equals single-egg × 6", () => {
    const single = calc("egg", 55);
    const six    = calc("egg", 330);
    expect(six.calories_kcal).toBeCloseTo(single.calories_kcal * 6, 0);
  });
});

describe("TC-010: milk 250g — USDA FDC", () => {
  it("calories match reference ±10%", () => {
    expect(calc("milk", 250).calories_kcal).toBeCloseTo(152.5, 0);
  });
});

describe("TC-011: banana 120g — USDA FDC", () => {
  it("calories match reference ±10%", () => {
    expect(calc("banana", 120).calories_kcal).toBeCloseTo(106.8, 0);
  });
});

describe("TC-012: oats 40g — USDA FDC", () => {
  it("calories match reference ±10%", () => {
    expect(calc("oats", 40).calories_kcal).toBeCloseTo(151.6, 0);
  });
});

describe("TC-013: chicken 150g — USDA FDC", () => {
  it("calories match reference ±10%", () => {
    expect(calc("chicken", 150).calories_kcal).toBeCloseTo(247.5, 0);
  });
  it("protein matches reference", () => {
    expect(calc("chicken", 150).protein_g).toBeCloseTo(46.5, 0);
  });
});

describe("TC-014: potato boiled 200g — USDA FDC", () => {
  it("calories match reference ±10%", () => {
    expect(calc("potato", 200).calories_kcal).toBeCloseTo(174.0, 0);
  });
});

describe("TC-015: thali (2 rotis + dal + rice) — sum of components", () => {
  it("total calories match sum of individual references ±10%", () => {
    const roti = calc("roti", 80);
    const dal  = calc("dal",  180);
    const rice = calc("rice", 180);
    const total = sumNutrition([roti, dal, rice]);
    // Reference: 237.6 + 208.8 + 234.0 = 680.4
    expect(total.calories_kcal).toBeCloseTo(680.4, 0);
  });
  it("total protein matches sum of individual references", () => {
    const total = sumNutrition([calc("roti",80), calc("dal",180), calc("rice",180)]);
    expect(total.protein_g).toBeCloseTo(26.0, 0);
  });
});

describe("TC-016: idli sambar — split components", () => {
  it("combined calories = idli + sambar ±10%", () => {
    const total = sumNutrition([calc("idli", 90), calc("sambar", 150)]);
    // 120.6 + 82.5 = 203.1
    expect(total.calories_kcal).toBeCloseTo(203.1, 0);
  });
});

describe("TC-021: pasta 200g — USDA FDC", () => {
  it("calories match reference ±10%", () => {
    expect(calc("pasta", 200).calories_kcal).toBeCloseTo(316.0, 0);
  });
});

describe("TC-022: 1 tsp ghee (4g) — USDA FDC", () => {
  it("ghee 4g gives ~36 kcal", () => {
    expect(calc("ghee", 4).calories_kcal).toBeCloseTo(36.0, 0);
  });
  it("ghee 4g is within condiment portion bounds", () => {
    const item = {
      food_name: "ghee", estimated_weight_grams: 4,
      quantity: 1, unit: "tsp", confidence: 0.9,
      preparation_method: null, ingredients_note: null, is_homemade: null,
    };
    const [result] = checkPortions([item], "text");
    expect(result!.withinBounds).toBe(true);
  });
});

// ─── Portion bounds tests for benchmark foods ─────────────────────────────────

describe("Portion bounds for benchmark reference weights", () => {
  const cases: Array<[string, number, number]> = [
    ["roti",    80, 1],   // TC-001: 2 rotis, but portion bounds per piece × qty
    ["roti",    40, 1],   // TC-002: 1 roti
    ["paratha", 90, 1],   // TC-003: 1 paratha
    ["dal",    180, 1],   // TC-004
    ["rice",   180, 1],   // TC-005
    ["idli",    90, 2],   // TC-006: 2 idlis at 90g total → quantity:2 so bounds scale to [50,140]
    ["sambar", 150, 1],   // TC-007
    ["egg",     55, 1],   // TC-008
    ["milk",   250, 1],   // TC-010
    ["banana", 120, 1],   // TC-011
    ["potato", 200, 1],   // TC-014
    ["ghee",     4, 1],   // TC-022
  ];

  for (const [name, weight, quantity] of cases) {
    it(`${name} at ${weight}g (qty ${quantity}) is within portion bounds`, () => {
      const item = {
        food_name: name, estimated_weight_grams: weight,
        quantity, unit: "g", confidence: 0.85,
        preparation_method: null, ingredients_note: null, is_homemade: null,
      };
      const [result] = checkPortions([item], "text");
      expect(result!.withinBounds).toBe(true);
    });
  }
});

// ─── Aggregated benchmark report ─────────────────────────────────────────────

describe("Unit benchmark report", () => {
  const report = runUnitBenchmark(dataset as unknown as Parameters<typeof runUnitBenchmark>[0]);

  it("evaluates all unit-tier cases with verified references", () => {
    expect(report.evaluated).toBeGreaterThan(0);
  });

  it("skips all integration-tier cases", () => {
    expect(report.skipped).toBe(report.integration_cases + report.unit_cases - report.evaluated);
  });

  it("produces zero errors (all unit cases must run cleanly)", () => {
    const errors = report.case_results.filter((r) => r.status === "error");
    if (errors.length > 0) {
      console.error("Error cases:", errors.map((e) => `${e.case_id}: ${e.failure_reason}`));
    }
    expect(report.errors).toBe(0);
  });

  it("overall calorie MAE is below 15 kcal", () => {
    expect(report.overall.calorie_mae).not.toBeNull();
    expect(report.overall.calorie_mae!).toBeLessThan(15);
  });

  it("overall calorie percentage MAE is below 5%", () => {
    expect(report.overall.calorie_pct_mae).not.toBeNull();
    expect(report.overall.calorie_pct_mae!).toBeLessThan(5);
  });

  it("all evaluated cases pass the 10% calorie threshold", () => {
    const failed = report.case_results.filter((r) => r.status === "fail");
    if (failed.length > 0) {
      console.error("Failed cases:", failed.map((f) => `${f.case_id}: ${f.notes.join(" | ")}`));
    }
    expect(failed).toHaveLength(0);
  });

  it("prints a summary to stdout for CI visibility", () => {
    console.log("\n=== Unit Benchmark Summary ===");
    console.log(`Cases: ${report.total_cases} total, ${report.unit_cases} unit, ${report.integration_cases} integration`);
    console.log(`Evaluated: ${report.evaluated}  Skipped: ${report.skipped}  Errors: ${report.errors}`);
    console.log(`Calorie MAE: ${report.overall.calorie_mae?.toFixed(1) ?? "n/a"} kcal`);
    console.log(`Calorie %MAE: ${report.overall.calorie_pct_mae?.toFixed(2) ?? "n/a"}%`);
    console.log(`Protein MAE: ${report.overall.protein_mae?.toFixed(1) ?? "n/a"} g`);
    console.log(`Carbs MAE:   ${report.overall.carbs_mae?.toFixed(1) ?? "n/a"} g`);
    console.log(`Fat MAE:     ${report.overall.fat_mae?.toFixed(1) ?? "n/a"} g`);
    console.log("\nBy category:");
    for (const cat of report.by_category) {
      if (cat.evaluated_count > 0) {
        console.log(`  ${cat.category.padEnd(22)} | n=${cat.evaluated_count} | cal_mae=${cat.calorie_mae?.toFixed(1) ?? "n/a"} kcal | cal_%mae=${cat.calorie_pct_mae?.toFixed(1) ?? "n/a"}%`);
      }
    }
    console.log("================================\n");
    expect(true).toBe(true); // ensure test always passes
  });
});
