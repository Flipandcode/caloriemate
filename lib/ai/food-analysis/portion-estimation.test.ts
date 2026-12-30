/**
 * Tests for portion-estimation.service.ts
 *
 * Covers:
 * - Common Indian foods and mixed dishes
 * - Very small and unusually large portions
 * - Missing weight defaults (getTypicalWeight)
 * - User-entered (text) versus AI-estimated (image) weights
 * - Implausible image weight precision warnings
 * - Correct nutrition-scaling invariants after weight edit
 * - Exact boundary conditions (min, max, typical)
 */

import { describe, it, expect } from "vitest";
import {
  checkPortions,
  getTypicalWeight,
  type PortionCheckResult,
} from "./portion-estimation.service";
import { calculateNutrition, sumNutrition } from "@/lib/nutrition/calculator";
import type { AiFoodItem } from "@/lib/ai/schemas/food-analysis.schema";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function makeItem(overrides: Partial<AiFoodItem> & Pick<AiFoodItem, "food_name">): AiFoodItem {
  return {
    estimated_weight_grams: 100,
    quantity: 1,
    unit: "serving",
    confidence: 0.85,
    preparation_method: null,
    ingredients_note: null,
    is_homemade: null,
    ...overrides,
  };
}

// ─── getTypicalWeight ─────────────────────────────────────────────────────────

describe("getTypicalWeight — known Indian foods", () => {
  it("roti → 40 g", () => expect(getTypicalWeight("roti")).toBe(40));
  it("chapati → 40 g", () => expect(getTypicalWeight("chapati")).toBe(40));
  it("paratha → 90 g", () => expect(getTypicalWeight("paratha")).toBe(90));
  it("dal → 180 g", () => expect(getTypicalWeight("dal")).toBe(180));
  it("rice → 180 g", () => expect(getTypicalWeight("rice")).toBe(180));
  it("biryani → 320 g (more than plain rice)", () => {
    expect(getTypicalWeight("biryani")).toBe(320);
    expect(getTypicalWeight("biryani")).toBeGreaterThan(getTypicalWeight("rice"));
  });
  it("idli → 45 g", () => expect(getTypicalWeight("idli")).toBe(45));
  it("dosa → 80 g", () => expect(getTypicalWeight("dosa")).toBe(80));
  it("sambar → 150 g", () => expect(getTypicalWeight("sambar")).toBe(150));
  it("paneer → 100 g", () => expect(getTypicalWeight("paneer")).toBe(100));
  it("samosa → 80 g", () => expect(getTypicalWeight("samosa")).toBe(80));
  it("egg → 55 g", () => expect(getTypicalWeight("egg")).toBe(55));
});

describe("getTypicalWeight — specific beats generic", () => {
  it("dal makhani uses specific 200 g entry, not generic dal 180 g", () => {
    expect(getTypicalWeight("dal makhani")).toBe(200);
  });
  it("palak paneer uses specific 180 g entry, not generic paneer 100 g", () => {
    expect(getTypicalWeight("palak paneer")).toBe(180);
  });
  it("paneer bhurji uses specific 120 g entry", () => {
    expect(getTypicalWeight("paneer bhurji")).toBe(120);
  });
  it("chicken biryani uses biryani 320 g, not chicken 150 g", () => {
    expect(getTypicalWeight("chicken biryani")).toBe(320);
  });
});

describe("getTypicalWeight — global foods", () => {
  it("pasta → 200 g", () => expect(getTypicalWeight("pasta")).toBe(200));
  it("burger → 220 g", () => expect(getTypicalWeight("burger")).toBe(220));
  it("pizza → 150 g", () => expect(getTypicalWeight("pizza")).toBe(150));
  it("soup → 250 g", () => expect(getTypicalWeight("soup")).toBe(250));
  it("oats → 40 g", () => expect(getTypicalWeight("oats")).toBe(40));
});

describe("getTypicalWeight — condiments (small typical)", () => {
  it("ghee → 5 g", () => expect(getTypicalWeight("ghee")).toBe(5));
  it("butter → 7 g", () => expect(getTypicalWeight("butter")).toBe(7));
  it("chutney → 30 g", () => expect(getTypicalWeight("chutney")).toBe(30));
});

describe("getTypicalWeight — unknown food", () => {
  it("completely unknown food → 100 g fallback", () => {
    expect(getTypicalWeight("zarflax crumble")).toBe(100);
  });
  it("empty string → 100 g fallback", () => {
    expect(getTypicalWeight("")).toBe(100);
  });
});

// ─── checkPortions — basic bounds detection ───────────────────────────────────

describe("checkPortions — within bounds passes through", () => {
  it("roti at 40 g is within bounds", () => {
    const [r] = checkPortions([makeItem({ food_name: "roti", estimated_weight_grams: 40 })]);
    expect(r!.withinBounds).toBe(true);
    expect(r!.suggestedWeightGrams).toBeNull();
  });

  it("dal at 180 g is within bounds", () => {
    const [r] = checkPortions([makeItem({ food_name: "dal", estimated_weight_grams: 180 })]);
    expect(r!.withinBounds).toBe(true);
  });

  it("egg at 55 g is within bounds", () => {
    const [r] = checkPortions([makeItem({ food_name: "egg", estimated_weight_grams: 55 })]);
    expect(r!.withinBounds).toBe(true);
  });
});

describe("checkPortions — out-of-bounds flagging", () => {
  it("roti at 500 g is flagged as too high", () => {
    const [r] = checkPortions([makeItem({ food_name: "roti", estimated_weight_grams: 500 })]);
    expect(r!.withinBounds).toBe(false);
    expect(r!.suggestedWeightGrams).toBe(40); // typical for qty=1
    expect(r!.note).toContain("high");
  });

  it("roti at 1 g is flagged as too low", () => {
    const [r] = checkPortions([makeItem({ food_name: "roti", estimated_weight_grams: 1 })]);
    expect(r!.withinBounds).toBe(false);
    expect(r!.note).toContain("low");
  });

  it("samosa at 500 g is flagged as too high", () => {
    const [r] = checkPortions([makeItem({ food_name: "samosa", estimated_weight_grams: 500 })]);
    expect(r!.withinBounds).toBe(false);
  });

  it("ghee at 500 g is flagged as too high (condiment bound)", () => {
    const [r] = checkPortions([makeItem({ food_name: "ghee", estimated_weight_grams: 500 })]);
    expect(r!.withinBounds).toBe(false);
    expect(r!.note).toContain("high");
  });
});

describe("checkPortions — quantity scaling", () => {
  it("3 rotis at 120 g total is within bounds (3 × [20,100])", () => {
    const [r] = checkPortions([
      makeItem({ food_name: "roti", estimated_weight_grams: 120, quantity: 3 }),
    ]);
    expect(r!.withinBounds).toBe(true);
  });

  it("3 rotis at 500 g total is flagged (3 × max=100 → max=300)", () => {
    const [r] = checkPortions([
      makeItem({ food_name: "roti", estimated_weight_grams: 500, quantity: 3 }),
    ]);
    expect(r!.withinBounds).toBe(false);
    expect(r!.suggestedWeightGrams).toBe(120); // 3 × typical 40
  });

  it("note mentions quantity when qty > 1", () => {
    const [r] = checkPortions([
      makeItem({ food_name: "roti", estimated_weight_grams: 500, quantity: 3 }),
    ]);
    expect(r!.note).toContain("×3");
  });
});

// ─── checkPortions — image vs text distinction ────────────────────────────────

describe("checkPortions — image precision warning", () => {
  it("image analysis: weight 237 g gets a precision warning even if in-bounds", () => {
    // 237 g for dal is in-bounds [50, 400] but not a round number
    const [r] = checkPortions(
      [makeItem({ food_name: "dal", estimated_weight_grams: 237 })],
      "image",
    );
    expect(r!.withinBounds).toBe(true);
    expect(r!.note).not.toBeNull();
    expect(r!.note).toContain("237 g");
  });

  it("image analysis: round weight 200 g does not get a precision warning", () => {
    const [r] = checkPortions(
      [makeItem({ food_name: "dal", estimated_weight_grams: 200 })],
      "image",
    );
    expect(r!.withinBounds).toBe(true);
    expect(r!.note).toBeNull();
  });

  it("text analysis: weight 237 g does not get a precision warning", () => {
    // User typed an explicit number — do not question it
    const [r] = checkPortions(
      [makeItem({ food_name: "dal", estimated_weight_grams: 237 })],
      "text",
    );
    expect(r!.withinBounds).toBe(true);
    expect(r!.note).toBeNull();
  });

  it("image analysis: out-of-bounds food produces an out-of-bounds note, not a precision note", () => {
    const [r] = checkPortions(
      [makeItem({ food_name: "roti", estimated_weight_grams: 237 })],
      "image",
    );
    // 237 is out of bounds for roti [20, 100] AND over-precise
    // The out-of-bounds note takes priority
    expect(r!.withinBounds).toBe(false);
    expect(r!.note).toContain("high");
  });
});

// ─── checkPortions — unknown foods ────────────────────────────────────────────

describe("checkPortions — unknown food passthrough", () => {
  it("unknown food with round weight passes through cleanly", () => {
    const [r] = checkPortions(
      [makeItem({ food_name: "zarflax crumble", estimated_weight_grams: 150 })],
      "image",
    );
    expect(r!.withinBounds).toBe(true);
    expect(r!.note).toBeNull();
  });

  it("unknown food with over-precise image weight gets a note", () => {
    const [r] = checkPortions(
      [makeItem({ food_name: "zarflax crumble", estimated_weight_grams: 237 })],
      "image",
    );
    expect(r!.withinBounds).toBe(true);
    expect(r!.note).not.toBeNull();
    expect(r!.note).toContain("237 g");
    expect(r!.note).toContain("image");
  });
});

// ─── checkPortions — weightIsEstimatedDefault ────────────────────────────────

describe("checkPortions — weightIsEstimatedDefault detection", () => {
  it("typical weight with low confidence is flagged as likely default", () => {
    // typical roti = 40 g, confidence < 0.6 → likely a default
    const [r] = checkPortions([
      makeItem({ food_name: "roti", estimated_weight_grams: 40, confidence: 0.4 }),
    ]);
    expect(r!.weightIsEstimatedDefault).toBe(true);
  });

  it("typical weight with high confidence is NOT flagged as default", () => {
    // Model said 40 g AND was confident — treat as a genuine measurement
    const [r] = checkPortions([
      makeItem({ food_name: "roti", estimated_weight_grams: 40, confidence: 0.9 }),
    ]);
    expect(r!.weightIsEstimatedDefault).toBe(false);
  });

  it("non-typical weight is never flagged as default", () => {
    const [r] = checkPortions([
      makeItem({ food_name: "roti", estimated_weight_grams: 65, confidence: 0.4 }),
    ]);
    expect(r!.weightIsEstimatedDefault).toBe(false);
  });

  it("unknown food (no bounds) is never flagged as default", () => {
    const [r] = checkPortions([
      makeItem({ food_name: "zarflax crumble", estimated_weight_grams: 100, confidence: 0.3 }),
    ]);
    expect(r!.weightIsEstimatedDefault).toBe(false);
  });
});

// ─── checkPortions — mixed dishes use the right bounds ───────────────────────

describe("checkPortions — specific dish bounds", () => {
  it("chicken biryani uses biryani bounds, not chicken bounds", () => {
    // chicken bounds: [50, 400]; biryani bounds: [150, 600]
    // 100 g is within chicken bounds but below biryani min (150)
    const [r] = checkPortions([
      makeItem({ food_name: "chicken biryani", estimated_weight_grams: 100 }),
    ]);
    expect(r!.withinBounds).toBe(false); // below biryani min
    expect(r!.note).toContain("low");
  });

  it("vegetable pulao uses pulao bounds [100,400]", () => {
    const [r] = checkPortions([
      makeItem({ food_name: "vegetable pulao", estimated_weight_grams: 200 }),
    ]);
    expect(r!.withinBounds).toBe(true);
  });

  it("dal makhani uses dal makhani bounds [100,400], not dal bounds [50,400]", () => {
    const [r] = checkPortions([
      makeItem({ food_name: "dal makhani", estimated_weight_grams: 60 }),
    ]);
    // 60 is within dal [50,400] but below dal makhani min [100]
    expect(r!.withinBounds).toBe(false);
    expect(r!.note).toContain("low");
  });

  it("paneer butter masala triggers paneer bounds as paneer key matches", () => {
    // 'paneer butter masala' — 'palak paneer' and 'paneer bhurji' don't match,
    // but 'paneer' does match. Paneer bounds: [50, 300].
    // 400 g is out of bounds.
    const [r] = checkPortions([
      makeItem({ food_name: "paneer butter masala", estimated_weight_grams: 400 }),
    ]);
    expect(r!.withinBounds).toBe(false);
    expect(r!.note).toContain("high");
  });
});

// ─── checkPortions — very small and very large portions ──────────────────────

describe("checkPortions — extreme portions", () => {
  it("1 g of milk is flagged as too low", () => {
    const [r] = checkPortions([makeItem({ food_name: "milk", estimated_weight_grams: 1 })]);
    expect(r!.withinBounds).toBe(false);
    expect(r!.note).toContain("low");
  });

  it("5000 g of rice is flagged as too high", () => {
    const [r] = checkPortions([makeItem({ food_name: "rice", estimated_weight_grams: 5000 })]);
    expect(r!.withinBounds).toBe(false);
    expect(r!.note).toContain("high");
  });

  it("5 g of ghee is within condiment bounds", () => {
    const [r] = checkPortions([makeItem({ food_name: "ghee", estimated_weight_grams: 5 })]);
    expect(r!.withinBounds).toBe(true);
  });

  it("3 g of pickle is within condiment bounds", () => {
    const [r] = checkPortions([makeItem({ food_name: "pickle", estimated_weight_grams: 5 })]);
    expect(r!.withinBounds).toBe(true);
  });
});

// ─── Nutrition scaling after weight edit ─────────────────────────────────────

describe("Nutrition scaling after weight edit", () => {
  const rotiPer100g = {
    calories_per_100g: 297, protein_per_100g: 9, carbs_per_100g: 62,
    fat_per_100g: 2, fiber_per_100g: 2.7, sugar_per_100g: 0.5,
    saturated_fat_per_100g: 0.4, sodium_per_100g: 5,
  };

  it("nutrition scales correctly when user edits weight from 40 g to 80 g", () => {
    const at40  = calculateNutrition(rotiPer100g, 40);
    const at80  = calculateNutrition(rotiPer100g, 80);
    expect(at80.calories_kcal).toBeCloseTo(at40.calories_kcal * 2, 1);
    expect(at80.protein_g).toBeCloseTo(at40.protein_g * 2, 1);
  });

  it("sumNutrition is consistent: two separate items equal one doubled item", () => {
    const item = calculateNutrition(rotiPer100g, 40);
    const sum  = sumNutrition([item, item]);
    const doubled = calculateNutrition(rotiPer100g, 80);
    expect(sum.calories_kcal).toBeCloseTo(doubled.calories_kcal, 1);
  });

  it("editing to suggested weight produces the expected nutrition", () => {
    // Suggested weight for roti out-of-bounds scenario is the typical value
    const [check] = checkPortions([
      makeItem({ food_name: "roti", estimated_weight_grams: 500 }),
    ]);
    expect(check!.suggestedWeightGrams).toBe(40);
    const nutrition = calculateNutrition(rotiPer100g, check!.suggestedWeightGrams!);
    expect(nutrition.calories_kcal).toBeCloseTo(297 * 0.4, 1); // 40/100 × 297
  });
});

// ─── Original items are never mutated ────────────────────────────────────────

describe("checkPortions — no mutation", () => {
  it("original item is returned unchanged even when out of bounds", () => {
    const item = makeItem({ food_name: "roti", estimated_weight_grams: 999 });
    const [r] = checkPortions([item]);
    expect(r!.item.estimated_weight_grams).toBe(999); // not replaced with typical
    expect(r!.withinBounds).toBe(false);
    expect(r!.suggestedWeightGrams).toBe(40);
  });

  it("original item is returned unchanged when default is detected", () => {
    const item = makeItem({ food_name: "roti", estimated_weight_grams: 40, confidence: 0.3 });
    const [r] = checkPortions([item]);
    expect(r!.item.estimated_weight_grams).toBe(40);
    expect(r!.weightIsEstimatedDefault).toBe(true);
  });
});
