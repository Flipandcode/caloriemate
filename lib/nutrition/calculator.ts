/**
 * Nutrition calculation engine.
 *
 * All nutrient values in the database are stored per 100 g.
 * This module scales them to the actual quantity consumed.
 *
 * Formula: nutrient_amount = (per_100g × quantity_g) / 100
 *
 * Rules:
 * - quantity_g must be > 0 (throws otherwise)
 * - results are rounded to 2 decimal places
 * - results are never negative (clamped to 0 for missing source values)
 */

import type { FoodItem } from "@/types/database";

export interface MealItemNutrition {
  calories_kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  sugar_g: number;
  saturated_fat_g: number;
  sodium_mg: number;
}

function scale(per100g: number | null | undefined, quantityG: number): number {
  const v = Number(per100g ?? 0);
  const result = (v * quantityG) / 100;
  return Math.max(0, Math.round(result * 100) / 100);
}

/**
 * Calculate nutrient totals for a food item at a given weight.
 * Throws if quantityG is zero or negative.
 */
export function calculateNutrition(
  foodItem: Pick<
    FoodItem,
    | "calories_per_100g"
    | "protein_per_100g"
    | "carbs_per_100g"
    | "fat_per_100g"
    | "fiber_per_100g"
    | "sugar_per_100g"
    | "saturated_fat_per_100g"
    | "sodium_per_100g"
  >,
  quantityGrams: number,
): MealItemNutrition {
  if (quantityGrams <= 0) {
    throw new Error(
      `quantityGrams must be greater than 0, received ${quantityGrams}`,
    );
  }

  return {
    calories_kcal:    scale(foodItem.calories_per_100g,      quantityGrams),
    protein_g:        scale(foodItem.protein_per_100g,       quantityGrams),
    carbs_g:          scale(foodItem.carbs_per_100g,         quantityGrams),
    fat_g:            scale(foodItem.fat_per_100g,           quantityGrams),
    fiber_g:          scale(foodItem.fiber_per_100g,         quantityGrams),
    sugar_g:          scale(foodItem.sugar_per_100g,         quantityGrams),
    saturated_fat_g:  scale(foodItem.saturated_fat_per_100g, quantityGrams),
    sodium_mg:        scale(foodItem.sodium_per_100g,        quantityGrams),
  };
}

/** Sum nutrition across multiple meal items. */
export function sumNutrition(items: MealItemNutrition[]): MealItemNutrition {
  return items.reduce(
    (acc, item) => ({
      calories_kcal:   Math.round((acc.calories_kcal   + item.calories_kcal)   * 100) / 100,
      protein_g:       Math.round((acc.protein_g       + item.protein_g)       * 100) / 100,
      carbs_g:         Math.round((acc.carbs_g         + item.carbs_g)         * 100) / 100,
      fat_g:           Math.round((acc.fat_g           + item.fat_g)           * 100) / 100,
      fiber_g:         Math.round((acc.fiber_g         + item.fiber_g)         * 100) / 100,
      sugar_g:         Math.round((acc.sugar_g         + item.sugar_g)         * 100) / 100,
      saturated_fat_g: Math.round((acc.saturated_fat_g + item.saturated_fat_g) * 100) / 100,
      sodium_mg:       Math.round((acc.sodium_mg       + item.sodium_mg)       * 100) / 100,
    }),
    {
      calories_kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0,
      fiber_g: 0, sugar_g: 0, saturated_fat_g: 0, sodium_mg: 0,
    },
  );
}
