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
 */

import { type SupabaseClient } from "@supabase/supabase-js";
import type { FoodItem } from "@/types/database";
import { calculateNutrition, type MealItemNutrition } from "@/lib/nutrition/calculator";
import { estimateNutritionWithAi } from "@/lib/nutrition/ai-estimator";
import { createAdminClient } from "@/lib/supabase/admin";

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
 */
async function fetchFromUSDA(
  supabase: SupabaseClient,
  query: string,
): Promise<FoodItem | null> {
  const apiKey = process.env.USDA_API_KEY;
  if (!apiKey) {
    console.warn("[food-lookup] USDA_API_KEY not set — skipping live fetch");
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
      console.log(`[food-lookup] USDA cache hit: "${query}" → "${cached.name}"`);
      return cached as FoodItem;
    }

    // Live USDA fetch
    // Single-word whole foods (fruits, veg) → append "raw" to avoid processed products
    // Beverages and branded drinks → search as-is
    const BEVERAGE_HINTS = ["coke","cola","pepsi","juice","water","beer","wine","tea","coffee","drink","soda","sprite","fanta","energy","monster","redbull","lemonade","7up","dew"];
    const isBeverage = BEVERAGE_HINTS.some((h) => query.toLowerCase().includes(h));
    const words = query.trim().split(/\s+/);
    const searchQuery = (!isBeverage && words.length === 1) ? `${query} raw` : query;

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
      console.warn(`[food-lookup] USDA API error ${res.status} for "${query}":`, (await res.text()).slice(0, 300));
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
      console.warn(`[food-lookup] USDA returned zero-nutrition entry for "${query}" — skipping`);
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
        console.warn(`[food-lookup] Failed to cache USDA result for "${query}":`, error.message);
      } else {
        console.log(`[food-lookup] USDA live: "${query}" → "${best.description}" (${calories} kcal/100g)`);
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
    console.warn(`[food-lookup] USDA fetch failed for "${query}":`, err);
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
): Promise<ResolvedNutrition> {
  const zero: ResolvedNutrition = {
    calories_kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0,
    fiber_g: 0, sugar_g: 0, saturated_fat_g: 0, sodium_mg: 0,
    source: "zero", food_item_id: null, matched_name: null,
  };

  // ── 1. USDA live (always first) ───────────────────────────────────────────
  const usdaRow = await fetchFromUSDA(supabase, foodName);
  if (usdaRow) {
    const nutrition = calculateNutrition(usdaRow, quantityG);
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
    const nutrition = calculateNutrition(dbRow, quantityG);
    console.log(`[food-lookup] DB fallback: "${foodName}" → "${dbRow.name}" ${quantityG}g = ${nutrition.calories_kcal}kcal`);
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
    console.log(`[food-lookup] AI estimate: "${foodName}" ${quantityG}g = ${values.calories_kcal}kcal`);
    return { ...values, source: "ai_estimated", food_item_id: null, matched_name: null };
  }

  console.warn(`[food-lookup] No nutrition found for "${foodName}" ${quantityG}g — stored as zero`);
  return zero;
}
