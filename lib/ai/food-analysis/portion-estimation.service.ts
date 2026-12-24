/**
 * Portion estimation service.
 *
 * Applies domain knowledge post-AI to sanity-check and adjust estimated
 * weights. This runs entirely in-process — no AI call.
 *
 * Purpose: catch obviously wrong AI estimates (e.g. 500 g for a single roti)
 * before they reach the nutrition engine.
 */

import type { AiFoodItem } from "@/lib/ai/schemas/food-analysis.schema";

/** Reasonable weight ranges for common foods in grams (min, max, typical). */
const PORTION_BOUNDS: Record<
  string,
  { min: number; max: number; typical: number }
> = {
  roti:        { min: 20, max: 100, typical: 40 },
  chapati:     { min: 20, max: 100, typical: 40 },
  paratha:     { min: 50, max: 200, typical: 90 },
  "dal":       { min: 50, max: 400, typical: 180 },
  rice:        { min: 50, max: 500, typical: 180 },
  idli:        { min: 25, max: 70,  typical: 45 },
  dosa:        { min: 40, max: 150, typical: 80 },
  sambar:      { min: 50, max: 300, typical: 150 },
  curd:        { min: 50, max: 300, typical: 100 },
  "paneer bhurji": { min: 50, max: 300, typical: 120 },
  bread:       { min: 20, max: 50,  typical: 30 },
  egg:         { min: 40, max: 70,  typical: 55 },
  banana:      { min: 80, max: 180, typical: 120 },
  apple:       { min: 100, max: 250, typical: 160 },
};

/** Find a matching rule for a food name (case-insensitive, partial match). */
function findBounds(
  foodName: string,
): { min: number; max: number; typical: number } | null {
  const lower = foodName.toLowerCase();
  for (const [key, bounds] of Object.entries(PORTION_BOUNDS)) {
    if (lower.includes(key)) return bounds;
  }
  return null;
}

export interface PortionCheckResult {
  item: AiFoodItem;
  /** True if the AI estimate was within plausible bounds. */
  withinBounds: boolean;
  /** Suggested weight if the AI estimate was outside bounds. */
  suggestedWeightGrams: number | null;
  /** Human-readable note if something was flagged. */
  note: string | null;
}

/**
 * Check all items from an AI analysis against known portion bounds.
 * Items with no matching rule pass through unchanged.
 */
export function checkPortions(items: AiFoodItem[]): PortionCheckResult[] {
  return items.map((item) => {
    const bounds = findBounds(item.food_name);

    if (!bounds) {
      return {
        item,
        withinBounds: true,
        suggestedWeightGrams: null,
        note: null,
      };
    }

    // Scale bounds by quantity (a bowl of dal ≠ 3 bowls of dal)
    const qty = Math.max(1, item.quantity);
    const scaledMin = bounds.min * qty;
    const scaledMax = bounds.max * qty;
    const scaledTypical = bounds.typical * qty;

    if (
      item.estimated_weight_grams >= scaledMin &&
      item.estimated_weight_grams <= scaledMax
    ) {
      return {
        item,
        withinBounds: true,
        suggestedWeightGrams: null,
        note: null,
      };
    }

    // Outside bounds — flag but don't auto-correct (user must confirm)
    const isTooHigh = item.estimated_weight_grams > scaledMax;
    return {
      item,
      withinBounds: false,
      suggestedWeightGrams: scaledTypical,
      note: isTooHigh
        ? `Estimated ${item.estimated_weight_grams}g for "${item.food_name}" seems high. Typical is ~${scaledTypical}g.`
        : `Estimated ${item.estimated_weight_grams}g for "${item.food_name}" seems low. Typical is ~${scaledTypical}g.`,
    };
  });
}
