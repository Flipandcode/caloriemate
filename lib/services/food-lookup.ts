/**
 * Food lookup service — SERVER SIDE ONLY.
 *
 * Used when logging a meal item to find verified nutrition values.
 *
 * Priority chain:
 *   1. Local DB exact name match
 *   2. Local DB alias match  (e.g. "milk" → "Milk (whole, cow)")
 *   3. Local DB starts-with match
 *   4. USDA FoodData Central live search + cache result in DB
 *   5. AI estimator as last resort (clearly flagged)
 *
 * This ensures nutrition values come from verified databases, not AI guesses.
 */

import { type SupabaseClient } from "@supabase/supabase-js";
import type { FoodItem } from "@/types/database";
import { calculateNutrition, type MealItemNutrition } from "@/lib/nutrition/calculator";
import { estimateNutritionWithAi } from "@/lib/nutrition/ai-estimator";

// ─── USDA integration ─────────────────────────────────────────────────────────

interface UsdaFood {
  fdcId: number;
  description: string;
  brandOwner?: string;
  foodNutrients: Array<{ nutrientId: number; value: number }>;
  servingSize?: number;
  servingSizeUnit?: string;
}

const USDA_NUTRIENTS = {
  ENERGY: 1008, PROTEIN: 1003, CARBS: 1005, FAT: 1004,
  FIBER: 1079, SUGAR: 2000, SATURATED_FAT: 1258, SODIUM: 1093,
} as const;

function nutrient(list: UsdaFood["foodNutrients"], id: number): number {
  return list.find((n) => n.nutrientId === id)?.value ?? 0;
}

async function searchAndCacheUSDA(
  supabase: SupabaseClient,
  query: string,
): Promise<FoodItem | null> {
  const apiKey = process.env.USDA_API_KEY;
  if (!apiKey) return null;

  try {
    const url = new URL("https://api.nal.usda.gov/fdc/v1/foods/search");
    url.searchParams.set("query", query);
    url.searchParams.set("api_key", apiKey);
    url.searchParams.set("pageSize", "3");
    url.searchParams.set("dataType", "Survey (FNDDS),SR Legacy,Foundation");

    const res = await fetch(url.toString(), { signal: AbortSignal.timeout(6000) });
    if (!res.ok) return null;

    const json = await res.json() as { foods?: UsdaFood[] };
    const food  = json.foods?.[0];
    if (!food) return null;

    const n = food.foodNutrients;
    const row = {
      name:                   food.description,
      name_aliases:           [query.toLowerCase()],
      brand:                  food.brandOwner ?? null,
      calories_per_100g:      nutrient(n, USDA_NUTRIENTS.ENERGY),
      protein_per_100g:       nutrient(n, USDA_NUTRIENTS.PROTEIN),
      carbs_per_100g:         nutrient(n, USDA_NUTRIENTS.CARBS),
      fat_per_100g:           nutrient(n, USDA_NUTRIENTS.FAT),
      fiber_per_100g:         nutrient(n, USDA_NUTRIENTS.FIBER),
      sugar_per_100g:         nutrient(n, USDA_NUTRIENTS.SUGAR),
      saturated_fat_per_100g: nutrient(n, USDA_NUTRIENTS.SATURATED_FAT),
      sodium_per_100g:        nutrient(n, USDA_NUTRIENTS.SODIUM),
      serving_size_g:         food.servingSize ?? null,
      serving_description:    food.servingSize ? `${food.servingSize}${food.servingSizeUnit ?? "g"}` : null,
      source:                 "usda" as const,
      source_id:              String(food.fdcId),
      is_public:              true,
      created_by:             null,
    };

    // Skip if calories look wrong (some USDA entries have issues)
    if (row.calories_per_100g <= 0) return null;

    // Cache in DB for future lookups — use service role to bypass RLS on insert
    const { data: cached } = await supabase
      .from("food_items")
      .upsert(row, { onConflict: "source_id" })
      .select()
      .single();

    console.log(`[food-lookup] USDA: "${query}" → "${food.description}" (${row.calories_per_100g} kcal/100g)`);
    return cached as FoodItem ?? null;
  } catch (err) {
    console.warn("[food-lookup] USDA search failed:", err);
    return null;
  }
}

// ─── Local DB lookup ──────────────────────────────────────────────────────────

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

  // 2. Name starts with query (e.g. "milk" → "Milk (whole, cow)")
  const { data: sw } = await supabase
    .from("food_items").select("*")
    .ilike("name", `${q}%`).eq("is_public", true).limit(1).maybeSingle();
  if (sw) return sw as FoodItem;

  // 3. Alias array contains the query term
  const { data: alias } = await supabase
    .from("food_items").select("*")
    .contains("name_aliases", [q]).eq("is_public", true).limit(1).maybeSingle();
  if (alias) return alias as FoodItem;

  // 4. Alias array contains any single word from query (length > 3, skip ambiguous)
  const SKIP = new Set(["with","from","and","the","milk","rice","bread","curry","cooked"]);
  const words = q.split(/\s+/).filter((w) => w.length > 3 && !SKIP.has(w));
  for (const word of words) {
    const { data: wa } = await supabase
      .from("food_items").select("*")
      .contains("name_aliases", [word]).eq("is_public", true).limit(1).maybeSingle();
    if (wa) return wa as FoodItem;
  }

  // 5. Name contains the full query string (longer names only)
  if (q.length > 5) {
    const { data: partial } = await supabase
      .from("food_items").select("*")
      .ilike("name", `%${q}%`).eq("is_public", true).limit(1).maybeSingle();
    if (partial) return partial as FoodItem;
  }

  return null;
}

// ─── Main entry point ─────────────────────────────────────────────────────────

export type NutritionSource = "database" | "usda" | "ai_estimated" | "zero";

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

  // ── 1 & 2: Local DB ──────────────────────────────────────────────────────────
  const dbRow = await lookupInDB(supabase, foodName);
  if (dbRow) {
    const nutrition = calculateNutrition(dbRow, quantityG);
    console.log(`[food-lookup] DB: "${foodName}" → "${dbRow.name}" ${quantityG}g = ${nutrition.calories_kcal}kcal`);
    return { ...nutrition, source: "database", food_item_id: dbRow.id, matched_name: dbRow.name };
  }

  // ── 3: USDA live search ───────────────────────────────────────────────────────
  const usdaRow = await searchAndCacheUSDA(supabase, foodName);
  if (usdaRow) {
    const nutrition = calculateNutrition(usdaRow, quantityG);
    console.log(`[food-lookup] USDA cached: "${foodName}" ${quantityG}g = ${nutrition.calories_kcal}kcal`);
    return { ...nutrition, source: "usda", food_item_id: usdaRow.id, matched_name: usdaRow.name };
  }

  // ── 4: AI estimator ───────────────────────────────────────────────────────────
  const aiEst = await estimateNutritionWithAi({ food_name: foodName, quantity_g: quantityG, preparation_notes: preparationNotes });
  if (aiEst) {
    const { source: _s, confidence: _c, ...values } = aiEst;
    console.log(`[food-lookup] AI: "${foodName}" ${quantityG}g = ${values.calories_kcal}kcal`);
    return { ...values, source: "ai_estimated", food_item_id: null, matched_name: null };
  }

  console.warn(`[food-lookup] No nutrition found for "${foodName}" — stored as zero`);
  return zero;
}
