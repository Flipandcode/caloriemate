import { describe, it, expect } from "vitest";
import { foodAnalysisResponseSchema } from "./food-analysis.schema";

const validResponse = {
  meal_name: "Indian lunch",
  items: [
    {
      food_name: "Roti",
      estimated_weight_grams: 80,
      quantity: 2,
      unit: "piece",
      confidence: 0.88,
      preparation_method: "Whole wheat, homemade",
      ingredients_note: null,
      is_homemade: true,
    },
  ],
  analysis_notes: null,
  missing_info_questions: [],
};

describe("foodAnalysisResponseSchema", () => {
  it("accepts a valid response", () => {
    const result = foodAnalysisResponseSchema.safeParse(validResponse);
    expect(result.success).toBe(true);
  });

  it("rejects when items array is empty", () => {
    const result = foodAnalysisResponseSchema.safeParse({ ...validResponse, items: [] });
    expect(result.success).toBe(false);
  });

  it("rejects negative weight", () => {
    const bad = { ...validResponse, items: [{ ...validResponse.items[0], estimated_weight_grams: -10 }] };
    const result = foodAnalysisResponseSchema.safeParse(bad);
    expect(result.success).toBe(false);
  });

  it("rejects confidence > 1", () => {
    const bad = { ...validResponse, items: [{ ...validResponse.items[0], confidence: 1.5 }] };
    const result = foodAnalysisResponseSchema.safeParse(bad);
    expect(result.success).toBe(false);
  });

  it("rejects confidence < 0", () => {
    const bad = { ...validResponse, items: [{ ...validResponse.items[0], confidence: -0.1 }] };
    const result = foodAnalysisResponseSchema.safeParse(bad);
    expect(result.success).toBe(false);
  });

  it("rejects missing food_name", () => {
    const { food_name, ...noName } = validResponse.items[0];
    const bad = { ...validResponse, items: [noName] };
    const result = foodAnalysisResponseSchema.safeParse(bad);
    expect(result.success).toBe(false);
  });

  it("accepts null preparation_method", () => {
    const ok = { ...validResponse, items: [{ ...validResponse.items[0], preparation_method: null }] };
    expect(foodAnalysisResponseSchema.safeParse(ok).success).toBe(true);
  });

  it("rejects missing meal_name", () => {
    const { meal_name, ...noMeal } = validResponse;
    expect(foodAnalysisResponseSchema.safeParse(noMeal).success).toBe(false);
  });
});
