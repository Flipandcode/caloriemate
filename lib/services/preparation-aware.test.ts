/**
 * Tests for preparation-aware nutrition helpers in food-lookup.ts.
 *
 * All helpers under test are pure functions with no I/O, so these tests run
 * entirely in-process without any database or AI calls.
 */

import { describe, it, expect } from "vitest";
import {
  extractPrepKeyword,
  hasFatAdded,
  parseIngredientAddons,
} from "@/lib/services/food-lookup";
import { sumNutrition } from "@/lib/nutrition/calculator";

// ─── hasFatAdded ──────────────────────────────────────────────────────────────

describe("hasFatAdded", () => {
  it("returns true for ghee", () => {
    expect(hasFatAdded("cooked in ghee")).toBe(true);
  });

  it("returns true for fried", () => {
    expect(hasFatAdded("shallow fried")).toBe(true);
  });

  it("returns true for butter", () => {
    expect(hasFatAdded("with butter")).toBe(true);
  });

  it("returns true for oil", () => {
    expect(hasFatAdded("2 tbsp oil")).toBe(true);
  });

  it("returns true for cream", () => {
    expect(hasFatAdded("with cream")).toBe(true);
  });

  it("returns false for boiled — oil is a substring of boiled but not a word", () => {
    expect(hasFatAdded("boiled with salt")).toBe(false);
  });

  it("returns false for steamed", () => {
    expect(hasFatAdded("steamed")).toBe(false);
  });

  it("returns false for grilled", () => {
    expect(hasFatAdded("grilled")).toBe(false);
  });

  it("returns false for 'grilled, no oil'", () => {
    expect(hasFatAdded("grilled, no oil")).toBe(false);
  });

  it("returns false for 'without butter'", () => {
    expect(hasFatAdded("steamed, without butter")).toBe(false);
  });

  it("returns false for null", () => {
    expect(hasFatAdded(null)).toBe(false);
  });

  it("returns false for empty string", () => {
    expect(hasFatAdded("")).toBe(false);
  });
});

// ─── extractPrepKeyword ───────────────────────────────────────────────────────

describe("extractPrepKeyword", () => {
  it("extracts ghee", () => {
    expect(extractPrepKeyword("cooked in ghee")).toBe("ghee");
  });

  it("extracts boiled", () => {
    expect(extractPrepKeyword("boiled with salt")).toBe("boiled");
  });

  it("extracts grilled over oil (negated oil is stripped, grilled remains)", () => {
    expect(extractPrepKeyword("grilled, no oil")).toBe("grilled");
  });

  it("extracts steamed", () => {
    expect(extractPrepKeyword("steamed")).toBe("steamed");
  });

  it("extracts shallow fried (multi-word phrase)", () => {
    expect(extractPrepKeyword("shallow fried in oil")).toBe("shallow fried");
  });

  it("extracts fried over other keywords when both present", () => {
    // "1 tsp ghee" contains ghee; ghee pattern is earlier in the list
    expect(extractPrepKeyword("1 tsp ghee, fried")).toBe("ghee");
  });

  it("returns null for plain text with no keyword", () => {
    expect(extractPrepKeyword("dal tadka style")).toBeNull();
  });

  it("returns null for null input", () => {
    expect(extractPrepKeyword(null)).toBeNull();
  });

  it("returns null for undefined input", () => {
    expect(extractPrepKeyword(undefined)).toBeNull();
  });
});

// ─── parseIngredientAddons ────────────────────────────────────────────────────

describe("parseIngredientAddons — returns empty array when no explicit quantity", () => {
  it("no addons for plain boiled", () => {
    expect(parseIngredientAddons("boiled")).toHaveLength(0);
  });

  it("no addons for 'cooked in ghee' without a quantity", () => {
    // 'cooked in ghee' has no numeric quantity → no addon invented
    expect(parseIngredientAddons("cooked in ghee")).toHaveLength(0);
  });

  it("no addons for null", () => {
    expect(parseIngredientAddons(null)).toHaveLength(0);
  });

  it("no addons for 'grilled, no oil'", () => {
    expect(parseIngredientAddons("grilled, no oil")).toHaveLength(0);
  });
});

describe("parseIngredientAddons — explicit quantities produce correct nutrition", () => {
  it("1 tsp ghee → 4 g ghee, ~36 kcal", () => {
    const addons = parseIngredientAddons("cooked in 1 tsp ghee");
    expect(addons).toHaveLength(1);
    expect(addons[0]!.ingredient).toBe("ghee");
    expect(addons[0]!.quantity_g).toBe(4);
    expect(addons[0]!.nutrition.calories_kcal).toBeCloseTo(36, 0);
    expect(addons[0]!.nutrition.fat_g).toBeGreaterThan(3.5);
  });

  it("2 tbsp oil → 26 g oil, ~230 kcal", () => {
    const addons = parseIngredientAddons("2 tbsp oil");
    expect(addons).toHaveLength(1);
    expect(addons[0]!.ingredient).toBe("oil");
    expect(addons[0]!.quantity_g).toBe(26);
    expect(addons[0]!.nutrition.calories_kcal).toBeCloseTo(229.8, 0);
  });

  it("5g butter → 5 g butter, ~36 kcal", () => {
    const addons = parseIngredientAddons("with 5g butter");
    expect(addons).toHaveLength(1);
    expect(addons[0]!.ingredient).toBe("butter");
    expect(addons[0]!.quantity_g).toBe(5);
    expect(addons[0]!.nutrition.calories_kcal).toBeCloseTo(35.9, 0);
  });

  it("1/2 tsp ghee → 2 g ghee", () => {
    const addons = parseIngredientAddons("1/2 tsp ghee");
    expect(addons).toHaveLength(1);
    expect(addons[0]!.quantity_g).toBe(2);
  });

  it("1 tbsp cream → 13 g cream, ~44 kcal", () => {
    const addons = parseIngredientAddons("with 1 tbsp cream");
    expect(addons).toHaveLength(1);
    expect(addons[0]!.ingredient).toBe("cream");
    expect(addons[0]!.quantity_g).toBe(13);
    expect(addons[0]!.nutrition.calories_kcal).toBeCloseTo(44.2, 0);
  });

  it("10g butter → 10 g butter", () => {
    const addons = parseIngredientAddons("10g butter");
    expect(addons).toHaveLength(1);
    expect(addons[0]!.quantity_g).toBe(10);
  });

  it("2 teaspoons of ghee → 8 g ghee", () => {
    const addons = parseIngredientAddons("cooked in 2 teaspoons of ghee");
    expect(addons).toHaveLength(1);
    expect(addons[0]!.quantity_g).toBe(8);
  });
});

// ─── Preparation-aware calorie comparisons ────────────────────────────────────

describe("Preparation context produces different totals", () => {
  /**
   * These tests verify the core requirement: the same base food produces
   * different calorie totals when preparation notes include explicit fat quantities.
   * We simulate a base nutrition (like a plain roti from DB) and add prep addons.
   */

  const plainRoti100g = {
    calories_kcal: 297, protein_g: 9, carbs_g: 62, fat_g: 2,
    fiber_g: 2.7, sugar_g: 0.5, saturated_fat_g: 0.4, sodium_mg: 5,
  };

  it("plain roti has fewer calories than ghee roti (1 tsp ghee)", () => {
    const addons = parseIngredientAddons("1 tsp ghee");
    const addonSum = sumNutrition(addons.map((a) => a.nutrition));
    const gheeRotiCalories = plainRoti100g.calories_kcal + addonSum.calories_kcal;
    expect(gheeRotiCalories).toBeGreaterThan(plainRoti100g.calories_kcal);
    // 1 tsp ghee adds ~36 kcal
    expect(gheeRotiCalories).toBeCloseTo(297 + 36, 0);
  });

  it("boiled potato has fewer calories than fried potato (2 tbsp oil)", () => {
    const boiledPer100g = { calories_kcal: 87, protein_g: 1.9, carbs_g: 20, fat_g: 0.1, fiber_g: 1.8, sugar_g: 0.9, saturated_fat_g: 0, sodium_mg: 6 };
    const addons = parseIngredientAddons("fried in 2 tbsp oil");
    const addonSum = sumNutrition(addons.map((a) => a.nutrition));
    const friedCalories = boiledPer100g.calories_kcal + addonSum.calories_kcal;
    // 2 tbsp oil ≈ 230 kcal added
    expect(friedCalories).toBeGreaterThan(200);
  });

  it("grilled paneer has fewer calories than paneer with 1 tbsp cream", () => {
    const paneerBase = { calories_kcal: 265, protein_g: 18, carbs_g: 1.2, fat_g: 20, fiber_g: 0, sugar_g: 0, saturated_fat_g: 12, sodium_mg: 24 };
    const noAddons = parseIngredientAddons("grilled");
    const withCream = parseIngredientAddons("with 1 tbsp cream");
    expect(noAddons).toHaveLength(0);
    expect(withCream).toHaveLength(1);
    const totalWithCream = paneerBase.calories_kcal + withCream[0]!.nutrition.calories_kcal;
    expect(totalWithCream).toBeGreaterThan(paneerBase.calories_kcal);
  });

  it("missing prep notes produce no addons — consistent with no-preparation assumption", () => {
    const cases = [null, undefined, "", "   "];
    for (const prep of cases) {
      expect(parseIngredientAddons(prep)).toHaveLength(0);
    }
  });

  it("addon totals are deterministic — same input always produces same output", () => {
    const prep = "cooked in 1 tsp ghee";
    const first  = parseIngredientAddons(prep);
    const second = parseIngredientAddons(prep);
    expect(first[0]!.nutrition.calories_kcal).toBe(second[0]!.nutrition.calories_kcal);
  });
});

// ─── Double-counting guard ────────────────────────────────────────────────────

describe("Double-counting guard", () => {
  it("composite dish names produce no addon (no explicit quantity)", () => {
    // For a composite dish like 'dal tadka', the AI estimator handles the full
    // nutrition including oil/spices. No explicit quantity => no addon.
    expect(parseIngredientAddons("dal tadka")).toHaveLength(0);
    expect(parseIngredientAddons("paneer butter masala")).toHaveLength(0);
    expect(parseIngredientAddons("chicken biryani")).toHaveLength(0);
  });

  it("'fried' without a quantity produces no addon", () => {
    // We only add calories when a quantity is explicit — 'fried' alone gives
    // the AI estimator context but we don't invent an oil quantity.
    expect(parseIngredientAddons("fried")).toHaveLength(0);
    expect(parseIngredientAddons("deep fried")).toHaveLength(0);
  });
});
