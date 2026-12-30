/**
 * AI nutrition estimator — SERVER SIDE ONLY.
 *
 * Fallback when a food item is not found in the local database.
 * Returns nutritional values for the EXACT quantity specified (not per 100g).
 */

import { createAiProvider } from "@/lib/ai/ai-provider.factory";
import type { MealItemNutrition } from "@/lib/nutrition/calculator";

interface EstimateInput {
  food_name: string;
  quantity_g: number;
  preparation_notes?: string | null;
}

export interface AiNutritionEstimate extends MealItemNutrition {
  source: "ai_estimated";
  confidence: "low" | "medium" | "high";
}

// Hardcoded fallback values for very common foods that the DB might miss.
// Per 100g values — multiplied by quantity_g/100 when used.
const FALLBACK_PER_100G: Record<string, Omit<MealItemNutrition, "calories_kcal"> & { calories_kcal: number }> = {
  // ── Dairy ──────────────────────────────────────────────────────────────────
  milk:        { calories_kcal: 61,  protein_g: 3.2,  carbs_g: 4.8,  fat_g: 3.3,  fiber_g: 0,    sugar_g: 4.8,  saturated_fat_g: 2.1,  sodium_mg: 43  },
  muesli:      { calories_kcal: 367, protein_g: 9.5,  carbs_g: 66,   fat_g: 7.5,  fiber_g: 7.4,  sugar_g: 24,   saturated_fat_g: 1.3,  sodium_mg: 180 },
  oats:        { calories_kcal: 379, protein_g: 13.2, carbs_g: 68,   fat_g: 6.5,  fiber_g: 10,   sugar_g: 1.1,  saturated_fat_g: 1.2,  sodium_mg: 6   },
  egg:         { calories_kcal: 155, protein_g: 12.6, carbs_g: 1.1,  fat_g: 10.6, fiber_g: 0,    sugar_g: 1.1,  saturated_fat_g: 2.8,  sodium_mg: 124 },
  bread:       { calories_kcal: 265, protein_g: 9.0,  carbs_g: 49,   fat_g: 3.2,  fiber_g: 2.7,  sugar_g: 5,    saturated_fat_g: 0.7,  sodium_mg: 491 },
  yogurt:      { calories_kcal: 61,  protein_g: 3.5,  carbs_g: 4.7,  fat_g: 3.3,  fiber_g: 0,    sugar_g: 4.7,  saturated_fat_g: 2.1,  sodium_mg: 46  },
  cheese:      { calories_kcal: 402, protein_g: 25,   carbs_g: 1.3,  fat_g: 33,   fiber_g: 0,    sugar_g: 0.5,  saturated_fat_g: 21,   sodium_mg: 621 },
  butter:      { calories_kcal: 717, protein_g: 0.9,  carbs_g: 0.1,  fat_g: 81,   fiber_g: 0,    sugar_g: 0.1,  saturated_fat_g: 51,   sodium_mg: 576 },
  whey:        { calories_kcal: 352, protein_g: 75,   carbs_g: 11,   fat_g: 4,    fiber_g: 0,    sugar_g: 7,    saturated_fat_g: 1.5,  sodium_mg: 350 },
  // ── Proteins ───────────────────────────────────────────────────────────────
  chicken:     { calories_kcal: 165, protein_g: 31,   carbs_g: 0,    fat_g: 3.6,  fiber_g: 0,    sugar_g: 0,    saturated_fat_g: 1,    sodium_mg: 74  },
  salmon:      { calories_kcal: 208, protein_g: 20,   carbs_g: 0,    fat_g: 13,   fiber_g: 0,    sugar_g: 0,    saturated_fat_g: 3,    sodium_mg: 59  },
  tuna:        { calories_kcal: 132, protein_g: 28,   carbs_g: 0,    fat_g: 1.3,  fiber_g: 0,    sugar_g: 0,    saturated_fat_g: 0.3,  sodium_mg: 50  },
  // ── Grains ─────────────────────────────────────────────────────────────────
  rice:        { calories_kcal: 130, protein_g: 2.7,  carbs_g: 28.2, fat_g: 0.3,  fiber_g: 0.4,  sugar_g: 0,    saturated_fat_g: 0.1,  sodium_mg: 1   },
  pasta:       { calories_kcal: 158, protein_g: 5.8,  carbs_g: 31,   fat_g: 0.9,  fiber_g: 1.8,  sugar_g: 0.6,  saturated_fat_g: 0.2,  sodium_mg: 1   },
  // ── Fruits ─────────────────────────────────────────────────────────────────
  guava:       { calories_kcal: 68,  protein_g: 2.6,  carbs_g: 14.3, fat_g: 1.0,  fiber_g: 5.4,  sugar_g: 8.9,  saturated_fat_g: 0.3,  sodium_mg: 2   },
  banana:      { calories_kcal: 89,  protein_g: 1.1,  carbs_g: 23,   fat_g: 0.3,  fiber_g: 2.6,  sugar_g: 12,   saturated_fat_g: 0.1,  sodium_mg: 1   },
  apple:       { calories_kcal: 52,  protein_g: 0.3,  carbs_g: 14,   fat_g: 0.2,  fiber_g: 2.4,  sugar_g: 10,   saturated_fat_g: 0,    sodium_mg: 1   },
  orange:      { calories_kcal: 47,  protein_g: 0.9,  carbs_g: 12,   fat_g: 0.1,  fiber_g: 2.4,  sugar_g: 9,    saturated_fat_g: 0,    sodium_mg: 0   },
  mango:       { calories_kcal: 60,  protein_g: 0.8,  carbs_g: 15,   fat_g: 0.4,  fiber_g: 1.6,  sugar_g: 13.7, saturated_fat_g: 0.1,  sodium_mg: 1   },
  grapes:      { calories_kcal: 69,  protein_g: 0.7,  carbs_g: 18,   fat_g: 0.2,  fiber_g: 0.9,  sugar_g: 15.5, saturated_fat_g: 0.1,  sodium_mg: 2   },
  watermelon:  { calories_kcal: 30,  protein_g: 0.6,  carbs_g: 7.6,  fat_g: 0.2,  fiber_g: 0.4,  sugar_g: 6.2,  saturated_fat_g: 0,    sodium_mg: 1   },
  pineapple:   { calories_kcal: 50,  protein_g: 0.5,  carbs_g: 13.1, fat_g: 0.1,  fiber_g: 1.4,  sugar_g: 9.9,  saturated_fat_g: 0,    sodium_mg: 1   },
  papaya:      { calories_kcal: 43,  protein_g: 0.5,  carbs_g: 11,   fat_g: 0.3,  fiber_g: 1.7,  sugar_g: 7.8,  saturated_fat_g: 0.1,  sodium_mg: 8   },
  strawberry:  { calories_kcal: 32,  protein_g: 0.7,  carbs_g: 7.7,  fat_g: 0.3,  fiber_g: 2.0,  sugar_g: 4.9,  saturated_fat_g: 0,    sodium_mg: 1   },
  blueberry:   { calories_kcal: 57,  protein_g: 0.7,  carbs_g: 14.5, fat_g: 0.3,  fiber_g: 2.4,  sugar_g: 10,   saturated_fat_g: 0,    sodium_mg: 1   },
  pomegranate: { calories_kcal: 83,  protein_g: 1.7,  carbs_g: 18.7, fat_g: 1.2,  fiber_g: 4.0,  sugar_g: 13.7, saturated_fat_g: 0.1,  sodium_mg: 3   },
  kiwi:        { calories_kcal: 61,  protein_g: 1.1,  carbs_g: 14.7, fat_g: 0.5,  fiber_g: 3.0,  sugar_g: 9.0,  saturated_fat_g: 0,    sodium_mg: 3   },
  pear:        { calories_kcal: 57,  protein_g: 0.4,  carbs_g: 15.2, fat_g: 0.1,  fiber_g: 3.1,  sugar_g: 9.8,  saturated_fat_g: 0,    sodium_mg: 1   },
  peach:       { calories_kcal: 39,  protein_g: 0.9,  carbs_g: 9.5,  fat_g: 0.3,  fiber_g: 1.5,  sugar_g: 8.4,  saturated_fat_g: 0,    sodium_mg: 0   },
  lychee:      { calories_kcal: 66,  protein_g: 0.8,  carbs_g: 16.5, fat_g: 0.4,  fiber_g: 1.3,  sugar_g: 15.2, saturated_fat_g: 0.1,  sodium_mg: 1   },
  // ── Vegetables ─────────────────────────────────────────────────────────────
  spinach:     { calories_kcal: 23,  protein_g: 2.9,  carbs_g: 3.6,  fat_g: 0.4,  fiber_g: 2.2,  sugar_g: 0.4,  saturated_fat_g: 0.1,  sodium_mg: 79  },
  broccoli:    { calories_kcal: 34,  protein_g: 2.8,  carbs_g: 7,    fat_g: 0.4,  fiber_g: 2.6,  sugar_g: 1.7,  saturated_fat_g: 0,    sodium_mg: 33  },
  carrot:      { calories_kcal: 41,  protein_g: 0.9,  carbs_g: 10,   fat_g: 0.2,  fiber_g: 2.8,  sugar_g: 4.7,  saturated_fat_g: 0,    sodium_mg: 69  },
  tomato:      { calories_kcal: 18,  protein_g: 0.9,  carbs_g: 3.9,  fat_g: 0.2,  fiber_g: 1.2,  sugar_g: 2.6,  saturated_fat_g: 0,    sodium_mg: 5   },
  potato:      { calories_kcal: 87,  protein_g: 1.9,  carbs_g: 20,   fat_g: 0.1,  fiber_g: 1.8,  sugar_g: 0.9,  saturated_fat_g: 0,    sodium_mg: 6   },
  cucumber:    { calories_kcal: 15,  protein_g: 0.7,  carbs_g: 3.6,  fat_g: 0.1,  fiber_g: 0.5,  sugar_g: 1.7,  saturated_fat_g: 0,    sodium_mg: 2   },
  // ── Nuts & fats ────────────────────────────────────────────────────────────
  almonds:     { calories_kcal: 579, protein_g: 21.2, carbs_g: 21.6, fat_g: 49.9, fiber_g: 12.5, sugar_g: 4.4,  saturated_fat_g: 3.8,  sodium_mg: 1   },
  walnuts:     { calories_kcal: 654, protein_g: 15.2, carbs_g: 13.7, fat_g: 65.2, fiber_g: 6.7,  sugar_g: 2.6,  saturated_fat_g: 6.1,  sodium_mg: 2   },
  cashews:     { calories_kcal: 553, protein_g: 18.2, carbs_g: 30.2, fat_g: 43.9, fiber_g: 3.3,  sugar_g: 5.9,  saturated_fat_g: 8.6,  sodium_mg: 12  },
  peanuts:     { calories_kcal: 585, protein_g: 25.8, carbs_g: 21.5, fat_g: 49.7, fiber_g: 8.5,  sugar_g: 4.3,  saturated_fat_g: 7.0,  sodium_mg: 230 },
  "peanut butter": { calories_kcal: 588, protein_g: 25.1, carbs_g: 20.1, fat_g: 50.4, fiber_g: 6.0, sugar_g: 9.2, saturated_fat_g: 10.4, sodium_mg: 440 },
  sugar:       { calories_kcal: 387, protein_g: 0,    carbs_g: 100,  fat_g: 0,    fiber_g: 0,    sugar_g: 100,  saturated_fat_g: 0,    sodium_mg: 1   },
  honey:       { calories_kcal: 304, protein_g: 0.3,  carbs_g: 82.4, fat_g: 0,    fiber_g: 0.2,  sugar_g: 82.1, saturated_fat_g: 0,    sodium_mg: 4   },
  coffee:      { calories_kcal: 2,   protein_g: 0.3,  carbs_g: 0,    fat_g: 0,    fiber_g: 0,    sugar_g: 0,    saturated_fat_g: 0,    sodium_mg: 2   },
  tea:         { calories_kcal: 1,   protein_g: 0,    carbs_g: 0.2,  fat_g: 0,    fiber_g: 0,    sugar_g: 0,    saturated_fat_g: 0,    sodium_mg: 1   },
  chocolate:   { calories_kcal: 546, protein_g: 4.9,  carbs_g: 59.4, fat_g: 31.3, fiber_g: 7.0,  sugar_g: 48,   saturated_fat_g: 18.5, sodium_mg: 24  },
  "diet coke": { calories_kcal: 1,   protein_g: 0,    carbs_g: 0.1,  fat_g: 0,    fiber_g: 0,    sugar_g: 0.1,  saturated_fat_g: 0,    sodium_mg: 11  },
  "diet pepsi":{ calories_kcal: 1,   protein_g: 0,    carbs_g: 0.1,  fat_g: 0,    fiber_g: 0,    sugar_g: 0,    saturated_fat_g: 0,    sodium_mg: 14  },
  "coca cola": { calories_kcal: 42,  protein_g: 0,    carbs_g: 10.6, fat_g: 0,    fiber_g: 0,    sugar_g: 10.6, saturated_fat_g: 0,    sodium_mg: 10  },
  cola:        { calories_kcal: 42,  protein_g: 0,    carbs_g: 10.6, fat_g: 0,    fiber_g: 0,    sugar_g: 10.6, saturated_fat_g: 0,    sodium_mg: 10  },
  "coconut water": { calories_kcal: 19, protein_g: 0.7, carbs_g: 3.7, fat_g: 0.2, fiber_g: 1.1,  sugar_g: 2.6,  saturated_fat_g: 0.2,  sodium_mg: 105 },
};

/**
 * Keys that are generic single ingredients — common enough to appear as words
 * inside composite dish names (e.g. "chicken" in "chicken biryani").
 * For these keys the food name must be an exact (whole-word) match; a loose
 * substring hit is not sufficient.
 */
const GENERIC_INGREDIENT_KEYS = new Set([
  "egg", "chicken", "rice", "butter", "spinach", "tomato", "potato",
  "mango", "milk", "bread", "cheese", "paneer",
]);

/**
 * Returns true when preparation notes indicate that calorie-adding fat was used
 * (ghee, butter, oil, cream, frying). Uses word-boundary matching to avoid
 * false positives — "boiled" contains "oil" as a substring.
 * Negations ("no oil", "without butter") are respected.
 *
 * When this returns true, the hardcoded per-100g fallback is skipped because
 * base food values undercount the calories of the cooked version.
 */
function hasFatAdded(prep: string | null | undefined): boolean {
  if (!prep) return false;
  const lower = prep.toLowerCase();
  if (/\bno\s+(oil|ghee|butter|cream)\b/.test(lower)) return false;
  if (/\bwithout\s+(oil|ghee|butter|cream)\b/.test(lower)) return false;
  return /\bghee\b|\bfried\b|\bbutter\b|\bcream\b|\boil\b|\bsauteed\b/.test(lower);
}

/**
 * Normalize a food name: lowercase, collapse whitespace, strip punctuation.
 * Used for all comparisons so "Egg , Fried Rice" and "egg fried rice" are equal.
 */
function normalizeName(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Return true if `key` appears as a complete word (or exact whole-name match)
 * within `normalizedName`, AND the name is not a composite dish.
 *
 * Rules:
 * 1. Exact whole-name match always wins (e.g. "egg" query → "egg" key).
 * 2. For non-generic keys (fruits, nuts, specific products) a whole-word
 *    boundary match is accepted even inside a multi-word name, because e.g.
 *    "banana smoothie" being treated as banana is still far more accurate than
 *    no match at all.
 * 3. For generic ingredient keys the food name must be an exact match — we
 *    never use plain "egg" values for "egg fried rice".
 */
function keyMatchesName(key: string, normalizedName: string): boolean {
  // Rule 1: exact whole-name match — always accept.
  if (normalizedName === key) return true;

  if (GENERIC_INGREDIENT_KEYS.has(key)) {
    // Rule 3: generic ingredient — only accept exact whole-name match (already
    // handled above), so return false for any multi-word or compound name.
    return false;
  }

  // Rule 2: non-generic key — accept if key appears as a whole word.
  // Use word-boundary regex so "pear" doesn't match "peanut".
  const wordBoundary = new RegExp(`(?<![a-z])${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![a-z])`);
  return wordBoundary.test(normalizedName);
}

/** Find a hardcoded fallback by safe name match. */
function findHardcodedFallback(name: string, quantity_g: number): AiNutritionEstimate | null {
  const normalized = normalizeName(name);
  for (const [key, per100] of Object.entries(FALLBACK_PER_100G)) {
    if (keyMatchesName(key, normalized)) {
      const ratio = quantity_g / 100;
      return {
        calories_kcal:   Math.round(per100.calories_kcal   * ratio * 10) / 10,
        protein_g:       Math.round(per100.protein_g       * ratio * 10) / 10,
        carbs_g:         Math.round(per100.carbs_g         * ratio * 10) / 10,
        fat_g:           Math.round(per100.fat_g           * ratio * 10) / 10,
        fiber_g:         Math.round(per100.fiber_g         * ratio * 10) / 10,
        sugar_g:         Math.round(per100.sugar_g         * ratio * 10) / 10,
        saturated_fat_g: Math.round(per100.saturated_fat_g * ratio * 10) / 10,
        sodium_mg:       Math.round(per100.sodium_mg       * ratio * 10) / 10,
        source:          "ai_estimated",
        confidence:      "high",
      };
    }
  }
  return null;
}

const SYSTEM_PROMPT = `You are a nutrition database API. Return ONLY a JSON object — no explanation, no markdown, no code fences.

Given a food name and exact weight in grams, return the nutritional values for THAT EXACT WEIGHT.

Required JSON format:
{"calories_kcal":number,"protein_g":number,"carbs_g":number,"fat_g":number,"fiber_g":number,"sugar_g":number,"saturated_fat_g":number,"sodium_mg":number,"confidence":"high"|"medium"|"low"}

Base your values on USDA FoodData Central or IFCT 2017 for Indian foods.
All numbers must be >= 0. Return ONLY the JSON.`;

function extractNutritionFromResponse(raw: string): AiNutritionEstimate | null {
  try {
    const cleaned = raw
      .replace(/<think>[\s\S]*?<\/think>/gi, "")
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    const start = cleaned.indexOf("{");
    const end   = cleaned.lastIndexOf("}");
    if (start === -1 || end === -1) return null;

    const p = JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;

    // Validate — if calories are 0 and everything is 0, the model failed
    const calories = Number(p.calories_kcal ?? 0);
    if (calories === 0 && Number(p.protein_g ?? 0) === 0) return null;

    return {
      calories_kcal:    Math.max(0, calories),
      protein_g:        Math.max(0, Number(p.protein_g       ?? 0)),
      carbs_g:          Math.max(0, Number(p.carbs_g         ?? 0)),
      fat_g:            Math.max(0, Number(p.fat_g           ?? 0)),
      fiber_g:          Math.max(0, Number(p.fiber_g         ?? 0)),
      sugar_g:          Math.max(0, Number(p.sugar_g         ?? 0)),
      saturated_fat_g:  Math.max(0, Number(p.saturated_fat_g ?? 0)),
      sodium_mg:        Math.max(0, Number(p.sodium_mg       ?? 0)),
      source:           "ai_estimated",
      confidence:       (["low","medium","high"].includes(String(p.confidence)) ? p.confidence : "medium") as "low"|"medium"|"high",
    };
  } catch {
    return null;
  }
}

export async function estimateNutritionWithAi(
  input: EstimateInput,
): Promise<AiNutritionEstimate | null> {
  // 1. Try hardcoded fallback first (instant, no API call)
  //    Skip when preparation notes indicate added fat — the base food values
  //    would undercount calories and the AI call handles these cases accurately.
  const skipFallback = hasFatAdded(input.preparation_notes);
  if (!skipFallback) {
    const hardcoded = findHardcodedFallback(input.food_name, input.quantity_g);
    if (hardcoded) {
      console.log(`[ai-estimator] Hardcoded match for "${input.food_name}" at ${input.quantity_g}g: ${hardcoded.calories_kcal}kcal`);
      return hardcoded;
    }
  }

  // 2. Ask AI
  try {
    const provider = createAiProvider();
    const userPrompt = [
      `Food: ${input.food_name}`,
      `Weight: ${input.quantity_g}g`,
      input.preparation_notes ? `Preparation: ${input.preparation_notes}` : "",
    ].filter(Boolean).join("\n");

    const response = await provider.generateText({
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user",   content: userPrompt },
      ],
      maxTokens:   1024, // reasoning models spend part of this before the JSON
      temperature: 0.0,
      jsonMode:    false, // JSON mode causes validation errors on some models — parse manually
    });

    const result = extractNutritionFromResponse(response.content);
    if (result) {
      console.log(`[ai-estimator] AI estimate for "${input.food_name}" ${input.quantity_g}g: ${result.calories_kcal}kcal, ${result.protein_g}g protein`);
      return result;
    }

    console.warn(`[ai-estimator] AI returned unparseable response for "${input.food_name}":`, response.content.slice(0, 200));
    return null;
  } catch (err) {
    console.warn(`[ai-estimator] API call failed for "${input.food_name}":`, err);
    return null;
  }
}
