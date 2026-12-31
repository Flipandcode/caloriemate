/**
 * Food lookup service — SERVER SIDE ONLY.
 *
 * Always fetches live from USDA FoodData Central for maximum accuracy.
 * Results are cached in the DB so the same food is never fetched twice.
 *
 * Priority chain:
 *   1. USDA FoodData Central (live, verified, 300k+ foods)
 *      → cached in food_items table on first fetch
 *   2. Local DB (curated Indian foods + previously cached USDA results)
 *   3. AI estimator as last resort (flagged in logs)
 *
 * Preparation awareness:
 *   - The USDA query is enriched with the dominant cooking keyword from
 *     preparation_notes (e.g. "potato" + "boiled" → "potato boiled") so that
 *     USDA can return the correct preparation variant when it has one.
 *   - Explicit ingredient quantities in preparation_notes (e.g. "1 tsp ghee",
 *     "2 tbsp oil") are parsed and their calorie contributions are added on top
 *     of the base food's resolved nutrition.
 *   - No arbitrary multipliers are applied. If no explicit quantity is given for
 *     an added fat, no extra calories are invented.
 */

import { type SupabaseClient } from "@supabase/supabase-js";
import type { FoodItem } from "@/types/database";
import { calculateNutrition, sumNutrition, type MealItemNutrition } from "@/lib/nutrition/calculator";
import { estimateNutritionWithAi } from "@/lib/nutrition/ai-estimator";
import { createAdminClient } from "@/lib/supabase/admin";
import { log } from "@/lib/logger";

// ─── Preparation helpers ──────────────────────────────────────────────────────

/**
 * Addon calories may add at most this fraction of the base food's calories.
 * Defence-in-depth bound: preparation notes are client-supplied text, so a
 * note like "500g butter" must never dominate the item's nutrition. When the
 * parsed addon total exceeds this share it is scaled down proportionally and
 * the capping is logged.
 */
export const MAX_ADDON_CALORIE_SHARE = 0.3;

function round2(n: number): number {
  return Math.max(0, Math.round(n * 100) / 100);
}

/** Multiply every nutrient of a snapshot by `factor`, preserving 2-dp rounding. */
export function scaleNutrition(n: MealItemNutrition, factor: number): MealItemNutrition {
  return {
    calories_kcal:   round2(n.calories_kcal   * factor),
    protein_g:       round2(n.protein_g       * factor),
    carbs_g:         round2(n.carbs_g         * factor),
    fat_g:           round2(n.fat_g           * factor),
    fiber_g:         round2(n.fiber_g        * factor),
    sugar_g:         round2(n.sugar_g         * factor),
    saturated_fat_g: round2(n.saturated_fat_g * factor),
    sodium_mg:       round2(n.sodium_mg       * factor),
  };
}

/**
 * Cap an addon nutrition snapshot so its calories never exceed
 * MAX_ADDON_CALORIE_SHARE of the base food's calories. Returns the (possibly
 * scaled) addon plus whether capping was applied, so callers can log it.
 */
export function capAddonToShare(
  baseCalories: number,
  addon: MealItemNutrition,
): { addon: MealItemNutrition; capped: boolean; factor: number } {
  const maxAddonCalories = Math.max(0, baseCalories) * MAX_ADDON_CALORIE_SHARE;
  if (addon.calories_kcal <= maxAddonCalories || addon.calories_kcal <= 0) {
    return { addon, capped: false, factor: 1 };
  }
  const factor = maxAddonCalories / addon.calories_kcal;
  return { addon: scaleNutrition(addon, factor), capped: true, factor };
}

/**
 * Map a food_items.source value to the meal_items.nutrition_source tier.
 * Used when an item was logged via an explicit food_item_id (search selection).
 */
export function nutritionSourceForFoodItem(
  food: Pick<FoodItem, "source">,
): "usda" | "database" {
  return food.source === "usda" ? "usda" : "database";
}

/**
 * Extract the single most significant cooking keyword from a preparation string.
 * Used to enrich the USDA search query so the correct preparation variant is
 * returned (e.g. "potatoes, boiled" rather than "potatoes, raw").
 *
 * Returns null when no recognised keyword is present, or when the keyword is
 * negated ("no oil", "without butter").
 */
export function extractPrepKeyword(prep: string | null | undefined): string | null {
  if (!prep) return null;
  const lower = prep.toLowerCase();
  // Strip negated fat mentions so "grilled, no oil" doesn't surface "oil"
  const stripped = lower.replace(/\b(no|without)\s+(oil|ghee|butter|cream)\b/g, "");
  // Check longer phrases before shorter tokens to avoid partial matches
  const patterns: Array<[RegExp, string]> = [
    [/\bshallow.?fried\b/, "shallow fried"],
    [/\bdeep.?fried\b/,    "deep fried"],
    [/\bstir.?fried\b/,    "stir-fried"],
    [/\bghee\b/,           "ghee"],
    [/\bfried\b/,          "fried"],
    [/\bbutter\b/,         "butter"],
    [/\bcream\b/,          "cream"],
    [/\boil\b/,            "oil"],
    [/\bsauteed\b/,        "sauteed"],
    [/\bboiled\b/,         "boiled"],
    [/\bsteamed\b/,        "steamed"],
    [/\bgrilled\b/,        "grilled"],
    [/\bbaked\b/,          "baked"],
    [/\broasted\b/,        "roasted"],
    [/\braw\b/,            "raw"],
    [/\bpoached\b/,        "poached"],
  ];
  for (const [re, label] of patterns) {
    if (re.test(stripped)) return label;
  }
  return null;
}

/**
 * Returns true when the preparation string indicates that fat (ghee, butter,
 * oil, cream) was added during cooking, using word-boundary matching to avoid
 * false positives ("boil" contains "oil" as a substring).
 */
export function hasFatAdded(prep: string | null | undefined): boolean {
  if (!prep) return false;
  const lower = prep.toLowerCase();
  if (/\bno\s+(oil|ghee|butter|cream)\b/.test(lower)) return false;
  if (/\bwithout\s+(oil|ghee|butter|cream)\b/.test(lower)) return false;
  return /\bghee\b|\bfried\b|\bbutter\b|\bcream\b|\boil\b|\bsauteed\b/.test(lower);
}

/** Nutrition values per 100 g for calorie-significant cooking additions. */
const ADDON_NUTRITION_PER_100G: Record<string, MealItemNutrition> = {
  ghee:   { calories_kcal: 900,  protein_g: 0,   carbs_g: 0,   fat_g: 99.5, fiber_g: 0, sugar_g: 0,   saturated_fat_g: 61.9, sodium_mg: 2  },
  butter: { calories_kcal: 717,  protein_g: 0.9, carbs_g: 0.1, fat_g: 81,   fiber_g: 0, sugar_g: 0.1, saturated_fat_g: 51,   sodium_mg: 576 },
  oil:    { calories_kcal: 884,  protein_g: 0,   carbs_g: 0,   fat_g: 100,  fiber_g: 0, sugar_g: 0,   saturated_fat_g: 14,   sodium_mg: 0  },
  cream:  { calories_kcal: 340,  protein_g: 2.1, carbs_g: 2.8, fat_g: 35,   fiber_g: 0, sugar_g: 2.8, saturated_fat_g: 21.9, sodium_mg: 38 },
};

/** Maps ingredient name variants found in prep text to their ADDON_NUTRITION_PER_100G key. */
const ADDON_INGREDIENT_MAP: Record<string, string> = {
  ghee: "ghee", butter: "butter", cream: "cream",
  oil: "oil", "coconut oil": "oil", "olive oil": "oil",
  "vegetable oil": "oil", "sunflower oil": "oil", "mustard oil": "oil",
};

/** Volume/count unit to grams conversion for cooking fats. */
const UNIT_TO_G: Record<string, number> = {
  tsp: 4, teaspoon: 4, teaspoons: 4,
  tbsp: 13, tablespoon: 13, tablespoons: 13,
  g: 1, gram: 1, grams: 1,
  ml: 0.9,  // oil/ghee density ≈ 0.9 g/ml
};

function parseFraction(s: string): number {
  if (s.includes("/")) {
    const [a, b] = s.split("/");
    return parseFloat(a ?? "0") / parseFloat(b ?? "1");
  }
  return parseFloat(s);
}

export interface IngredientAddon {
  ingredient: string;
  quantity_g: number;
  nutrition: MealItemNutrition;
}

/**
 * Parse preparation_notes for explicit fat/ingredient quantities and return
 * their nutritional contributions. Only ingredients with an explicit quantity
 * produce a result — no quantities are invented.
 *
 * Examples that produce results:
 *   "cooked in 1 tsp ghee"   → ghee 4 g
 *   "2 tbsp oil"             → oil 26 g
 *   "with 5g butter"         → butter 5 g
 *   "1/2 tsp ghee"           → ghee 2 g
 *
 * Examples that produce no result (no explicit quantity):
 *   "fried"
 *   "cooked in ghee"   ← ghee present but no quantity stated
 *   "grilled"
 */
export function parseIngredientAddons(prep: string | null | undefined): IngredientAddon[] {
  if (!prep) return [];
  const lower = prep.toLowerCase();
  const addons: IngredientAddon[] = [];
  const unitAlts = Object.keys(UNIT_TO_G).join("|");

  for (const [ingName, addonKey] of Object.entries(ADDON_INGREDIENT_MAP)) {
    const escaped = ingName.replace(/\s+/g, "\\s+");
    const re = new RegExp(
      `(\\d+(?:[./]\\d+)?)\\s*(${unitAlts})s?\\s+(?:of\\s+)?${escaped}`,
      "i",
    );
    const m = lower.match(re);
    if (!m) continue;

    const qty = parseFraction(m[1] ?? "0");
    const rawUnit = (m[2] ?? "g").toLowerCase();
    // Normalise "teaspoons" → "teaspoon", "tablespoons" → "tablespoon"
    const unitKey = Object.keys(UNIT_TO_G).find((k) => rawUnit.startsWith(k)) ?? "g";
    const grams = qty * (UNIT_TO_G[unitKey] ?? 1);
    if (grams <= 0) continue;

    const per100 = ADDON_NUTRITION_PER_100G[addonKey];
    if (!per100) continue;

    const ratio = grams / 100;
    addons.push({
      ingredient: ingName,
      quantity_g: Math.round(grams * 10) / 10,
      nutrition: {
        calories_kcal:   Math.round(per100.calories_kcal   * ratio * 10) / 10,
        protein_g:       Math.round(per100.protein_g       * ratio * 10) / 10,
        carbs_g:         Math.round(per100.carbs_g         * ratio * 10) / 10,
        fat_g:           Math.round(per100.fat_g           * ratio * 10) / 10,
        fiber_g:         Math.round(per100.fiber_g         * ratio * 10) / 10,
        sugar_g:         Math.round(per100.sugar_g         * ratio * 10) / 10,
        saturated_fat_g: Math.round(per100.saturated_fat_g * ratio * 10) / 10,
        sodium_mg:       Math.round(per100.sodium_mg       * ratio * 10) / 10,
      },
    });
  }
  return addons;
}

/**
 * Build the USDA search query string.
 * Appends the dominant cooking keyword from preparation notes when present, so
 * that USDA can return the correct preparation variant (e.g. "potato boiled"
 * rather than "potato raw").
 *
 * Does NOT append fat keywords (ghee, butter, oil) because USDA is unlikely to
 * have Indian-style fat preparations and a failed USDA lookup is better than a
 * wrong one — the AI estimator handles those cases.
 */
function buildUsdaQuery(foodName: string, prepNotes: string | null | undefined): string {
  const kw = extractPrepKeyword(prepNotes);
  // Only append dry-cooking method keywords that USDA is likely to have
  const usdaCookingKeywords = new Set(["boiled", "steamed", "grilled", "baked", "roasted", "raw", "poached", "fried", "stir-fried"]);
  if (kw && usdaCookingKeywords.has(kw)) {
    return `${foodName} ${kw}`;
  }
  return foodName;
}

// ─── USDA FoodData Central ────────────────────────────────────────────────────

interface UsdaFood {
  fdcId: number;
  description: string;
  brandOwner?: string;
  foodNutrients: Array<{ nutrientId: number; value: number }>;
  servingSize?: number;
  servingSizeUnit?: string;
}

const USDA_NUTRIENTS = {
  ENERGY:        1008,
  PROTEIN:       1003,
  CARBS:         1005,
  FAT:           1004,
  FIBER:         1079,
  SUGAR:         2000,
  SATURATED_FAT: 1258,
  SODIUM:        1093,
} as const;

function nutrient(list: UsdaFood["foodNutrients"], id: number): number {
  return list.find((n) => n.nutrientId === id)?.value ?? 0;
}

/**
 * Search USDA for a food name, pick the best match, cache it, return it.
 * Returns null if USDA has no key configured or no match found.
 * When prepNotes contain a recognised cooking method the query is enriched
 * (e.g. "potato boiled") to retrieve the correct preparation variant.
 */
async function fetchFromUSDA(
  supabase: SupabaseClient,
  query: string,
  prepNotes?: string | null,
): Promise<FoodItem | null> {
  const apiKey = process.env.USDA_API_KEY;
  if (!apiKey) {
    log.warn("usda_key_missing", { food_name: query });
    return null;
  }

  try {
    // Check cache first — exact alias match avoids returning a wrong cached row
    const { data: cached } = await supabase
      .from("food_items")
      .select("*")
      .eq("is_public", true)
      .contains("name_aliases", [query.toLowerCase()])
      .limit(1)
      .maybeSingle();

    if (cached) {
      log.debug("usda_cache_hit", { food_name: query, matched: cached.name });
      return cached as FoodItem;
    }

    // Live USDA fetch
    // Enrich the query with cooking method from prep notes (e.g. "potato boiled")
    // Raw produce → append "raw" to steer USDA away from processed products.
    // Everything else (grains, legumes, prepared foods, beverages) → search as-is.
    const BEVERAGE_HINTS = ["coke","cola","pepsi","juice","water","beer","wine","tea","coffee","drink","soda","sprite","fanta","energy","monster","redbull","lemonade","7up","dew"];
    const isBeverage = BEVERAGE_HINTS.some((h) => query.toLowerCase().includes(h));
    const words = query.trim().split(/\s+/);
    const enriched = buildUsdaQuery(query, prepNotes);

    // Only append "raw" for single-word whole fruits and vegetables where USDA
    // has a meaningful "raw" variant. Grains (oats, rice, quinoa, noodles),
    // legumes (dal, lentil), and prepared foods do not benefit from "raw".
    const RAW_WORDS = new Set([
      "apple","apricot","avocado","banana","beetroot","blueberry","broccoli",
      "carrot","cherry","cucumber","grape","grapes","guava","kiwi","lemon",
      "lettuce","lychee","mango","melon","mushroom","onion","orange","papaya",
      "peach","pear","pineapple","plum","pomegranate","potato","spinach",
      "strawberry","tomato","watermelon","zucchini","asparagus","celery",
      "cauliflower","cabbage","eggplant","garlic","ginger","kale","lime",
      "raspberry","sweetcorn","corn",
    ]);
    const shouldAppendRaw = !isBeverage
      && words.length === 1
      && enriched === query        // no cooking keyword was already appended
      && RAW_WORDS.has(query.trim().toLowerCase());

    const searchQuery = enriched !== query
      ? enriched
      : shouldAppendRaw ? `${query} raw` : query;

    const url = new URL("https://api.nal.usda.gov/fdc/v1/foods/search");
    url.searchParams.set("api_key", apiKey);

    // POST with a JSON array: avoids encoding "Survey (FNDDS)" in the query string
    const res = await fetch(url.toString(), {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        query: searchQuery,
        pageSize: 5,
        // Prefer Foundation and SR Legacy — most accurate per-100g values
        dataType: ["Foundation", "SR Legacy", "Survey (FNDDS)"],
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      log.warn("usda_api_error", { food_name: query, status: res.status });
      return null;
    }

    const json = await res.json() as { foods?: UsdaFood[] };
    if (!json.foods?.length) return null;

    // Pick best match using a scoring approach:
    // Score 3: description contains all query words
    // Score 2: description starts with query
    // Score 1: description contains the full query string
    // Score 0: first result (fallback)
    const queryLower = query.toLowerCase();
    const queryWords = queryLower.split(/\s+/).filter(Boolean);

    const scored = json.foods.map((f) => {
      const desc = f.description.toLowerCase();
      const allWordsMatch = queryWords.every((w) => desc.includes(w));
      const startsWith    = desc.startsWith(queryLower);
      const contains      = desc.includes(queryLower);
      const score         = allWordsMatch ? 3 : startsWith ? 2 : contains ? 1 : 0;
      return { f, score };
    });

    // Sort by score descending, pick the best
    scored.sort((a, b) => b.score - a.score);
    const best = scored[0]!.f;

    const n = best.foodNutrients;
    const calories = nutrient(n, USDA_NUTRIENTS.ENERGY);

    // Skip obviously bad data
    if (calories <= 0 && nutrient(n, USDA_NUTRIENTS.PROTEIN) <= 0) {
      log.warn("usda_zero_nutrition", { food_name: query, fdc_id: best.fdcId, description: best.description });
      return null;
    }

    const row = {
      name:                   best.description,
      name_aliases:           [query.toLowerCase()],
      brand:                  best.brandOwner ?? null,
      calories_per_100g:      calories,
      protein_per_100g:       nutrient(n, USDA_NUTRIENTS.PROTEIN),
      carbs_per_100g:         nutrient(n, USDA_NUTRIENTS.CARBS),
      fat_per_100g:           nutrient(n, USDA_NUTRIENTS.FAT),
      fiber_per_100g:         nutrient(n, USDA_NUTRIENTS.FIBER),
      sugar_per_100g:         nutrient(n, USDA_NUTRIENTS.SUGAR),
      saturated_fat_per_100g: nutrient(n, USDA_NUTRIENTS.SATURATED_FAT),
      sodium_per_100g:        nutrient(n, USDA_NUTRIENTS.SODIUM),
      serving_size_g:         best.servingSize ?? null,
      serving_description:    best.servingSize
        ? `${best.servingSize}${best.servingSizeUnit ?? "g"}`
        : null,
      source:      "usda" as const,
      source_id:   String(best.fdcId),
      is_public:   true,
      created_by:  null,
    };

    // Cache in DB — check existing first, then insert.
    // Public USDA rows cannot be inserted through the user session (RLS only
    // allows private user-created foods), so cache writes use the service-role
    // admin client. Server-side only.
    let admin: SupabaseClient | null = null;
    try {
      admin = createAdminClient();
    } catch {
      admin = null; // service key missing — skip caching, still return nutrition
    }

    if (admin) {
      const { data: existing } = await admin
        .from("food_items")
        .select("id")
        .eq("source", "usda")
        .eq("source_id", String(best.fdcId))
        .maybeSingle();

      if (existing?.id) {
        const { data: full } = await admin
          .from("food_items").select("*").eq("id", existing.id).single();
        return (full as FoodItem) ?? null;
      }

      const { data: saved, error } = await admin
        .from("food_items")
        .insert({ ...row, name_aliases: [query.toLowerCase()] })
        .select()
        .single();

      if (error) {
        log.warn("usda_cache_write_failed", { food_name: query, error: error.message });
      } else {
        log.info("usda_live_hit", { food_name: query, matched: best.description, fdc_id: best.fdcId, calories_per_100g: calories });
        return saved as FoodItem;
      }
    }

    // Not cached (admin unavailable or insert failed) — return the row with no
    // persisted ID. Nutrition values are still correct; the caller stores
    // food_item_id as null.
    return {
      ...row,
      id: "",
      name_aliases: [],
      created_at: "",
      updated_at: "",
    } as unknown as FoodItem;

  } catch (err) {
    log.error("usda_fetch_error", { food_name: query, error: err instanceof Error ? err.message : String(err) });
    return null;
  }
}

// ─── Local DB fallback (curated Indian foods + cache) ─────────────────────────

async function lookupInDB(
  supabase: SupabaseClient,
  name: string,
): Promise<FoodItem | null> {
  const q = name.trim().toLowerCase();

  // 1. Exact name
  const { data: exact } = await supabase
    .from("food_items").select("*")
    .ilike("name", q).eq("is_public", true).limit(1).maybeSingle();
  if (exact) return exact as FoodItem;

  // 2. Name starts with query
  const { data: sw } = await supabase
    .from("food_items").select("*")
    .ilike("name", `${q}%`).eq("is_public", true).limit(1).maybeSingle();
  if (sw) return sw as FoodItem;

  // 3. Alias array contains the query
  const { data: alias } = await supabase
    .from("food_items").select("*")
    .contains("name_aliases", [q]).eq("is_public", true).limit(1).maybeSingle();
  if (alias) return alias as FoodItem;

  // 4. Partial name match (longer queries only)
  if (q.length > 5) {
    const { data: partial } = await supabase
      .from("food_items").select("*")
      .ilike("name", `%${q}%`).eq("is_public", true).limit(1).maybeSingle();
    if (partial) return partial as FoodItem;
  }

  return null;
}

// ─── Main entry point ─────────────────────────────────────────────────────────

export type NutritionSource = "usda" | "database" | "ai_estimated" | "zero";

/** Where the preparation_notes string originated, used to gate ingredient-addon parsing. */
export type PreparationSource = "text" | "image" | "user";

export interface ResolvedNutrition extends MealItemNutrition {
  source: NutritionSource;
  food_item_id: string | null;
  matched_name: string | null;
}

export async function resolveNutrition(
  supabase: SupabaseClient,
  foodName: string,
  quantityG: number,
  preparationNotes?: string | null,
  /**
   * Where the preparation notes came from.
   *
   * - "text" or "user": the user typed this — explicit fat quantities
   *   (e.g. "1 tsp ghee") are treated as confirmed and trigger addon calories.
   * - "image": preparation notes were written by an AI model based on a photo.
   *   Explicit-looking quantities in this string are model inferences, not user
   *   measurements, and must NOT trigger addon calorie calculations.
   *
   * Defaults to "user" (safe: triggers addons) for backward compatibility with
   * callers that pre-date this parameter.
   */
  preparationSource: PreparationSource = "user",
): Promise<ResolvedNutrition> {
  const zero: ResolvedNutrition = {
    calories_kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0,
    fiber_g: 0, sugar_g: 0, saturated_fat_g: 0, sodium_mg: 0,
    source: "zero", food_item_id: null, matched_name: null,
  };

  // Only parse ingredient addons when the user explicitly stated the quantity.
  // Image-sourced preparation notes may contain model-inferred quantities
  // (e.g. "cooked with 1 tsp ghee") — applying them as confirmed calories
  // would double-count an unverified guess.
  const addonsAllowed = preparationSource !== "image";

  // ── 1. USDA live (always first) ───────────────────────────────────────────
  const usdaRow = await fetchFromUSDA(supabase, foodName, preparationNotes);
  if (usdaRow) {
    const baseNutrition = calculateNutrition(usdaRow, quantityG);
    const addons = addonsAllowed ? parseIngredientAddons(preparationNotes) : [];
    let nutrition = baseNutrition;
    if (addons.length > 0) {
      const rawAddon = sumNutrition(addons.map((a) => a.nutrition));
      const capped = capAddonToShare(baseNutrition.calories_kcal, rawAddon);
      if (capped.capped) {
        log.warn("addon_capped", {
          food_name: foodName, quantity_g: quantityG,
          base_kcal: baseNutrition.calories_kcal,
          requested_addon_kcal: rawAddon.calories_kcal,
          applied_addon_kcal: capped.addon.calories_kcal,
          preparation_source: preparationSource,
        });
      } else {
        log.info("nutrition_resolved_usda_addons", {
          food_name: foodName, quantity_g: quantityG,
          base_kcal: baseNutrition.calories_kcal, addon_kcal: rawAddon.calories_kcal,
          addons: addons.map((a) => `${a.quantity_g}g ${a.ingredient}`).join(", "),
        });
      }
      nutrition = sumNutrition([baseNutrition, capped.addon]);
    } else {
      log.debug("nutrition_resolved_usda", { food_name: foodName, quantity_g: quantityG, kcal: nutrition.calories_kcal });
    }
    // Only store food_item_id if it was actually persisted (non-empty id)
    const persistedId = usdaRow.id && !usdaRow.id.startsWith("usda-") && usdaRow.id !== "" 
      ? usdaRow.id 
      : null;
    return {
      ...nutrition,
      source: "usda",
      food_item_id: persistedId,
      matched_name: usdaRow.name,
    };
  }

  // ── 2. Local DB (curated Indian foods not in USDA) ────────────────────────
  const dbRow = await lookupInDB(supabase, foodName);
  if (dbRow) {
    const baseNutrition = calculateNutrition(dbRow, quantityG);
    const addons = addonsAllowed ? parseIngredientAddons(preparationNotes) : [];
    let nutrition = baseNutrition;
    if (addons.length > 0) {
      const rawAddon = sumNutrition(addons.map((a) => a.nutrition));
      const capped = capAddonToShare(baseNutrition.calories_kcal, rawAddon);
      if (capped.capped) {
        log.warn("addon_capped", {
          food_name: foodName, quantity_g: quantityG, matched: dbRow.name,
          base_kcal: baseNutrition.calories_kcal,
          requested_addon_kcal: rawAddon.calories_kcal,
          applied_addon_kcal: capped.addon.calories_kcal,
          preparation_source: preparationSource,
        });
      } else {
        log.info("nutrition_resolved_db_addons", {
          food_name: foodName, quantity_g: quantityG, matched: dbRow.name,
          base_kcal: baseNutrition.calories_kcal, addon_kcal: rawAddon.calories_kcal,
        });
      }
      nutrition = sumNutrition([baseNutrition, capped.addon]);
    } else {
      log.debug("nutrition_resolved_db", { food_name: foodName, quantity_g: quantityG, matched: dbRow.name, kcal: nutrition.calories_kcal });
    }
    return {
      ...nutrition,
      source: "database",
      food_item_id: dbRow.id,
      matched_name: dbRow.name,
    };
  }

  // ── 3. AI estimator (last resort) ────────────────────────────────────────
  const aiEst = await estimateNutritionWithAi({
    food_name:         foodName,
    quantity_g:        quantityG,
    preparation_notes: preparationNotes,
  });
  if (aiEst) {
    const { source: _s, confidence: _c, ...values } = aiEst;
    log.info("nutrition_resolved_ai", { food_name: foodName, quantity_g: quantityG, kcal: values.calories_kcal });
    return { ...values, source: "ai_estimated", food_item_id: null, matched_name: null };
  }

  log.warn("nutrition_unresolved", { food_name: foodName, quantity_g: quantityG });
  return zero;
}
