import { describe, it, expect } from "vitest";
import { calculateNutrition, sumNutrition } from "./calculator";

const mockFood = {
  calories_per_100g:      264,
  protein_per_100g:       8.5,
  carbs_per_100g:         54.0,
  fat_per_100g:           3.7,
  fiber_per_100g:         3.2,
  sugar_per_100g:         0.5,
  saturated_fat_per_100g: 0.6,
  sodium_per_100g:        190,
};

describe("calculateNutrition", () => {
  it("calculates correctly for 100g (identity)", () => {
    const result = calculateNutrition(mockFood, 100);
    expect(result.calories_kcal).toBe(264);
    expect(result.protein_g).toBe(8.5);
    expect(result.carbs_g).toBe(54);
    expect(result.fat_g).toBe(3.7);
  });

  it("scales correctly for 40g (one roti)", () => {
    const result = calculateNutrition(mockFood, 40);
    expect(result.calories_kcal).toBe(105.6);
    expect(result.protein_g).toBe(3.4);
  });

  it("scales correctly for 200g", () => {
    const result = calculateNutrition(mockFood, 200);
    expect(result.calories_kcal).toBe(528);
  });

  it("throws for zero quantity", () => {
    expect(() => calculateNutrition(mockFood, 0)).toThrow("greater than 0");
  });

  it("throws for negative quantity", () => {
    expect(() => calculateNutrition(mockFood, -10)).toThrow("greater than 0");
  });

  it("never returns negative values for zero nutrient fields", () => {
    const zeroFood = { ...mockFood, protein_per_100g: 0, fiber_per_100g: 0 };
    const result   = calculateNutrition(zeroFood, 50);
    expect(result.protein_g).toBe(0);
    expect(result.fiber_g).toBe(0);
    expect(result.calories_kcal).toBeGreaterThan(0);
  });

  it("rounds to 2 decimal places", () => {
    const result = calculateNutrition(mockFood, 33);
    expect(result.calories_kcal).toBe(87.12);
  });
});

describe("sumNutrition", () => {
  it("sums two items", () => {
    const a = calculateNutrition(mockFood, 40);
    const b = calculateNutrition(mockFood, 60);
    const sum = sumNutrition([a, b]);
    const expected = calculateNutrition(mockFood, 100);
    expect(sum.calories_kcal).toBeCloseTo(expected.calories_kcal, 1);
  });

  it("returns zeros for empty array", () => {
    const sum = sumNutrition([]);
    expect(sum.calories_kcal).toBe(0);
    expect(sum.protein_g).toBe(0);
  });
});
