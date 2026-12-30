/**
 * Portion estimation service.
 *
 * Applies domain knowledge post-AI to sanity-check and adjust estimated
 * weights. This runs entirely in-process — no AI call.
 *
 * Purpose: catch obviously wrong AI estimates (e.g. 500 g for a single roti)
 * before they reach the nutrition engine, and surface uncertainty about
 * image-derived weights to the user for review.
 *
 * Rules:
 * - Never silently replace a weight. Always return the original item intact
 *   and let the user decide whether to apply the suggestion.
 * - For image-based analysis, flag weights that look suspiciously precise
 *   (not a round number) since images provide no measurement reference.
 * - For foods not in the specific table, fall back to category-level bounds
 *   derived from dish-type keywords in the food name.
 */

import type { AiFoodItem } from "@/lib/ai/schemas/food-analysis.schema";

export type AnalysisInputType = "image" | "text";

// ─── Specific food portion bounds ─────────────────────────────────────────────

/**
 * Reasonable weight ranges in grams (min, max, typical) for a SINGLE serving.
 * Keys are matched as substrings of the normalised food name (lowercase,
 * punctuation stripped). Longer / more specific keys are listed first so they
 * take priority over shorter generic ones (e.g. "dal makhani" before "dal").
 *
 * Sources: IFCT 2017 serving guidelines, common recipe references, USDA.
 */
const PORTION_BOUNDS: Array<[string, { min: number; max: number; typical: number }]> = [
  // ── Indian breads ──────────────────────────────────────────────────────────
  ["chapati",        { min: 20,  max: 100,  typical: 40  }],
  ["bhatura",        { min: 60,  max: 150,  typical: 90  }],
  ["kulcha",         { min: 60,  max: 150,  typical: 90  }],
  ["paratha",        { min: 50,  max: 200,  typical: 90  }],
  ["naan",           { min: 60,  max: 150,  typical: 90  }],
  ["puri",           { min: 20,  max: 60,   typical: 35  }],
  ["roti",           { min: 20,  max: 100,  typical: 40  }],
  // ── Indian rice dishes ─────────────────────────────────────────────────────
  ["biryani",        { min: 150, max: 600,  typical: 320 }],
  ["pulao",          { min: 100, max: 400,  typical: 200 }],
  ["khichdi",        { min: 100, max: 400,  typical: 200 }],
  ["rice",           { min: 50,  max: 500,  typical: 180 }],
  // ── Indian lentils / legumes ───────────────────────────────────────────────
  ["dal makhani",    { min: 100, max: 400,  typical: 200 }],
  ["rajma",          { min: 100, max: 400,  typical: 200 }],
  ["chole",          { min: 100, max: 400,  typical: 200 }],
  ["dal",            { min: 50,  max: 400,  typical: 180 }],
  // ── Indian vegetable dishes ────────────────────────────────────────────────
  ["palak paneer",   { min: 100, max: 350,  typical: 180 }],
  ["paneer bhurji",  { min: 50,  max: 300,  typical: 120 }],
  ["matar paneer",   { min: 100, max: 350,  typical: 180 }],
  ["aloo gobi",      { min: 100, max: 350,  typical: 180 }],
  ["paneer",         { min: 50,  max: 300,  typical: 100 }],
  ["sabzi",          { min: 50,  max: 300,  typical: 150 }],
  // ── South Indian ──────────────────────────────────────────────────────────
  ["uttapam",        { min: 60,  max: 180,  typical: 100 }],
  ["sambar",         { min: 50,  max: 300,  typical: 150 }],
  ["idli",           { min: 25,  max: 70,   typical: 45  }],
  ["dosa",           { min: 40,  max: 150,  typical: 80  }],
  ["upma",           { min: 100, max: 350,  typical: 180 }],
  ["poha",           { min: 100, max: 300,  typical: 150 }],
  // ── Dairy / beverages ─────────────────────────────────────────────────────
  ["lassi",          { min: 150, max: 400,  typical: 250 }],
  ["curd",           { min: 50,  max: 300,  typical: 100 }],
  ["milk",           { min: 100, max: 500,  typical: 200 }],
  ["chai",           { min: 100, max: 300,  typical: 150 }],
  ["coffee",         { min: 100, max: 400,  typical: 200 }],
  ["tea",            { min: 100, max: 300,  typical: 150 }],
  // ── Eggs ──────────────────────────────────────────────────────────────────
  ["egg",            { min: 40,  max: 70,   typical: 55  }],
  // ── Western / global ──────────────────────────────────────────────────────
  ["sandwich",       { min: 100, max: 350,  typical: 180 }],
  ["burger",         { min: 100, max: 400,  typical: 220 }],
  ["pizza",          { min: 80,  max: 350,  typical: 150 }],
  ["pasta",          { min: 100, max: 400,  typical: 200 }],
  ["noodles",        { min: 100, max: 400,  typical: 200 }],
  ["bread",          { min: 20,  max: 50,   typical: 30  }],
  // ── Protein ───────────────────────────────────────────────────────────────
  ["chicken",        { min: 50,  max: 400,  typical: 150 }],
  ["mutton",         { min: 50,  max: 300,  typical: 150 }],
  ["fish",           { min: 50,  max: 300,  typical: 150 }],
  // ── Fruits ────────────────────────────────────────────────────────────────
  ["banana",         { min: 80,  max: 180,  typical: 120 }],
  ["mango",          { min: 100, max: 350,  typical: 200 }],
  ["orange",         { min: 100, max: 250,  typical: 150 }],
  ["apple",          { min: 100, max: 250,  typical: 160 }],
  // ── Snacks ────────────────────────────────────────────────────────────────
  ["bhel puri",      { min: 100, max: 300,  typical: 150 }],
  ["samosa",         { min: 50,  max: 150,  typical: 80  }],
  ["pakora",         { min: 50,  max: 200,  typical: 100 }],
  ["vada",           { min: 40,  max: 120,  typical: 60  }],
  // ── Soups / liquids ───────────────────────────────────────────────────────
  ["smoothie",       { min: 150, max: 500,  typical: 300 }],
  ["juice",          { min: 100, max: 400,  typical: 200 }],
  ["soup",           { min: 100, max: 500,  typical: 250 }],
  // ── Cereals / breakfast ───────────────────────────────────────────────────
  ["cornflakes",     { min: 25,  max: 80,   typical: 40  }],
  ["muesli",         { min: 30,  max: 80,   typical: 50  }],
  ["oats",           { min: 20,  max: 100,  typical: 40  }],
  // ── Condiments / extras ───────────────────────────────────────────────────
  ["chutney",        { min: 10,  max: 80,   typical: 30  }],
  ["pickle",         { min: 5,   max: 50,   typical: 15  }],
  ["butter",         { min: 2,   max: 30,   typical: 7   }],
  ["ghee",           { min: 2,   max: 30,   typical: 5   }],
  ["oil",            { min: 2,   max: 30,   typical: 5   }],
  // ── Sweets / desserts ─────────────────────────────────────────────────────
  ["kheer",          { min: 100, max: 300,  typical: 150 }],
  ["gulab",          { min: 50,  max: 150,  typical: 80  }],
  ["halwa",          { min: 50,  max: 200,  typical: 100 }],
  ["ladoo",          { min: 30,  max: 100,  typical: 50  }],
  ["ice cream",      { min: 50,  max: 300,  typical: 100 }],
  // ── Salads ────────────────────────────────────────────────────────────────
  ["salad",          { min: 50,  max: 400,  typical: 150 }],
  // ── Curries (generic — must come after specific curry names) ───────────────
  ["curry",          { min: 100, max: 400,  typical: 200 }],
];

// ─── Category-level fallback bounds ───────────────────────────────────────────

/**
 * When no specific key matches, these category keywords are checked in order.
 * They are intentionally wide-ranged to avoid false positives.
 */
const CATEGORY_BOUNDS: Array<[string, { min: number; max: number; typical: number }]> = [
  ["drink",    { min: 100, max: 500, typical: 200 }],
  ["juice",    { min: 100, max: 400, typical: 200 }],
  ["shake",    { min: 150, max: 500, typical: 300 }],
  ["sauce",    { min: 20,  max: 150, typical: 50  }],
  ["stir",     { min: 100, max: 400, typical: 200 }],
  ["fried",    { min: 50,  max: 400, typical: 150 }],
  ["roasted",  { min: 50,  max: 300, typical: 150 }],
  ["baked",    { min: 50,  max: 300, typical: 150 }],
  ["bowl",     { min: 100, max: 400, typical: 200 }],
];

// ─── Helpers ──────────────────────────────────────────────────────────────────

function normaliseName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}

/** Find specific bounds. Returns the first matching entry (most specific key wins). */
function findSpecificBounds(
  foodName: string,
): { min: number; max: number; typical: number } | null {
  const lower = normaliseName(foodName);
  for (const [key, bounds] of PORTION_BOUNDS) {
    if (lower.includes(key)) return bounds;
  }
  return null;
}

/** Find category-level bounds when no specific entry matches. */
function findCategoryBounds(
  foodName: string,
): { min: number; max: number; typical: number } | null {
  const lower = normaliseName(foodName);
  for (const [key, bounds] of CATEGORY_BOUNDS) {
    if (lower.includes(key)) return bounds;
  }
  return null;
}

/**
 * Returns the typical serving weight for a food name, or 100 if unknown.
 * Used by normalizeModelOutput to pick a better default than a flat 100 g.
 */
export function getTypicalWeight(foodName: string): number {
  const specific = findSpecificBounds(foodName);
  if (specific) return specific.typical;
  const category = findCategoryBounds(foodName);
  if (category) return category.typical;
  return 100;
}

/**
 * A weight from an image estimate is suspiciously over-precise if it is above
 * 20 g but not a multiple of 5. Models tend to invent decimal-level precision
 * that images cannot support — round numbers are far more likely to be genuine
 * estimates while odd values like 237 g suggest spurious precision.
 */
function looksOverprecise(weight: number): boolean {
  if (weight <= 20) return false; // small condiment weights: any integer is fine
  return weight % 5 !== 0;
}

// ─── Public interface ─────────────────────────────────────────────────────────

export interface PortionCheckResult {
  item: AiFoodItem;
  /** True if the AI estimate was within plausible bounds. */
  withinBounds: boolean;
  /** Suggested weight if the AI estimate was outside bounds, null otherwise. */
  suggestedWeightGrams: number | null;
  /** Human-readable note if something was flagged, null otherwise. */
  note: string | null;
  /**
   * True when the item weight was not provided by the model and was filled in
   * with a typical-serving default. The frontend should ask the user to confirm
   * the weight rather than treating it as a measured value.
   */
  weightIsEstimatedDefault: boolean;
}

/**
 * Check all items from an AI analysis against known portion bounds.
 *
 * @param items     - Food items returned by the AI.
 * @param inputType - Whether the analysis came from an image or a text description.
 *                    Image estimates trigger an additional precision warning because
 *                    images provide no measurement reference.
 */
export function checkPortions(
  items: AiFoodItem[],
  inputType: AnalysisInputType = "image",
): PortionCheckResult[] {
  return items.map((item) => {
    const specific = findSpecificBounds(item.food_name);
    const category = !specific ? findCategoryBounds(item.food_name) : null;
    const bounds = specific ?? category;

    // Detect default-weight items: weight is exactly the typical value for this
    // food (set by normalizeModelOutput when the model returned 0 / missing).
    // We cannot distinguish "model said 180g" from "default was 180g" perfectly,
    // but items whose weight matches the typical exactly AND have low confidence
    // are very likely defaults.
    const isLikelyDefault =
      bounds !== null &&
      item.estimated_weight_grams === bounds.typical &&
      item.confidence < 0.6;

    if (!bounds) {
      // No bounds known for this food — pass through but warn on image overprecision
      if (inputType === "image" && looksOverprecise(item.estimated_weight_grams)) {
        return {
          item,
          withinBounds: true,  // Not flagging as out-of-bounds — we have no reference
          suggestedWeightGrams: null,
          note: `Weight shown as ${item.estimated_weight_grams} g. This was estimated from the image — please verify, as images provide no measurement reference.`,
          weightIsEstimatedDefault: false,
        };
      }
      return {
        item,
        withinBounds: true,
        suggestedWeightGrams: null,
        note: null,
        weightIsEstimatedDefault: isLikelyDefault,
      };
    }

    // Scale bounds by quantity
    const qty = Math.max(1, item.quantity);
    const scaledMin     = bounds.min     * qty;
    const scaledMax     = bounds.max     * qty;
    const scaledTypical = bounds.typical * qty;

    const inRange =
      item.estimated_weight_grams >= scaledMin &&
      item.estimated_weight_grams <= scaledMax;

    if (inRange) {
      // Within acceptable range — still warn on image overprecision
      const precisionNote =
        inputType === "image" && looksOverprecise(item.estimated_weight_grams)
          ? `Weight shown as ${item.estimated_weight_grams} g. This was estimated from the image without a scale — a typical serving is ~${scaledTypical} g.`
          : null;

      // If weight is a default estimate, ensure there is always a note so the
      // user knows to verify it, even if it falls within acceptable bounds.
      const defaultNote =
        !precisionNote && isLikelyDefault
          ? `Weight shown as ${item.estimated_weight_grams} g is a typical-serving estimate — please verify the actual amount.`
          : null;

      return {
        item,
        withinBounds: true,
        suggestedWeightGrams: null,
        note: precisionNote ?? defaultNote,
        weightIsEstimatedDefault: isLikelyDefault,
      };
    }

    // Outside bounds — flag but do not auto-correct
    const isTooHigh = item.estimated_weight_grams > scaledMax;
    const direction = isTooHigh ? "high" : "low";
    const note = `Estimated ${item.estimated_weight_grams} g for "${item.food_name}" looks ${direction}. A typical serving${qty > 1 ? ` (×${qty})` : ""} is ~${scaledTypical} g.`;

    return {
      item,
      withinBounds: false,
      suggestedWeightGrams: scaledTypical,
      note,
      weightIsEstimatedDefault: isLikelyDefault,
    };
  });
}
