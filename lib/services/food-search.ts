/**
 * Food search service — SERVER SIDE ONLY.
 *
 * Search order:
 *   1. Local database (full-text search on food_items)
 *   2. USDA FoodData Central API (if local results < 5)
 *
 * USDA results are cached in food_items on first fetch so repeat searches
 * are free. source = 'usda', source_id = fdcId.
 */

import { type SupabaseClient } from "@supabase/supabase-js";
import type { FoodItem } from "@/types/database";

export interface FoodSearchResult {
  id: string;
  name: string;
  brand: string | null;
  calories_per_100g: number;
  protein_per_100g: number;
  carbs_per_100g: number;
  fat_per_100g: number;
  fiber_per_100g: number;
  serving_size_g: number | null;
  serving_description: string | null;
  source: string;
}

// ─── Local database search ────────────────────────────────────────────────────

export async function searchLocalDatabase(
  supabase: SupabaseClient,
  query: string,
  userId: string,
  limit = 10,
): Promise<FoodSearchResult[]> {
  const trimmed = query.trim();
  if (!trimmed) return [];

  // Use Postgres full-text search + ilike fallback for short queries
  const { data, error } = await supabase
    .from("food_items")
    .select(
      "id,name,brand,calories_per_100g,protein_per_100g,carbs_per_100g,fat_per_100g,fiber_per_100g,serving_size_g,serving_description,source",
    )
    .or(`is_public.eq.true,created_by.eq.${userId}`)
    .ilike("name", `%${trimmed}%`)
    .order("is_public", { ascending: false })
    .limit(limit);

  if (error) throw new Error(`Food search failed: ${error.message}`);

  return (data ?? []) as FoodSearchResult[];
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

// USDA nutrient IDs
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

function getNutrient(nutrients: UsdaFood["foodNutrients"], id: number): number {
  return nutrients.find((n) => n.nutrientId === id)?.value ?? 0;
}

function mapUsdaToFoodItem(food: UsdaFood): Omit<FoodItem, "id" | "created_at" | "updated_at" | "name_aliases"> {
  const n = food.foodNutrients;
  return {
    name:                    food.description,
    brand:                   food.brandOwner ?? null,
    calories_per_100g:       getNutrient(n, USDA_NUTRIENTS.ENERGY),
    protein_per_100g:        getNutrient(n, USDA_NUTRIENTS.PROTEIN),
    carbs_per_100g:          getNutrient(n, USDA_NUTRIENTS.CARBS),
    fat_per_100g:            getNutrient(n, USDA_NUTRIENTS.FAT),
    fiber_per_100g:          getNutrient(n, USDA_NUTRIENTS.FIBER),
    sugar_per_100g:          getNutrient(n, USDA_NUTRIENTS.SUGAR),
    saturated_fat_per_100g:  getNutrient(n, USDA_NUTRIENTS.SATURATED_FAT),
    sodium_per_100g:         getNutrient(n, USDA_NUTRIENTS.SODIUM),
    serving_size_g:          food.servingSize ?? null,
    serving_description:     food.servingSize ? `${food.servingSize}${food.servingSizeUnit ?? "g"}` : null,
    source:                  "usda" as const,
    source_id:               String(food.fdcId),
    is_public:               true,
    created_by:              null,
  };
}

export async function searchUSDA(query: string, limit = 10): Promise<FoodSearchResult[]> {
  const apiKey = process.env.USDA_API_KEY;
  if (!apiKey) return []; // gracefully skip if key not configured

  const url = new URL("https://api.nal.usda.gov/fdc/v1/foods/search");
  url.searchParams.set("query", query);
  url.searchParams.set("api_key", apiKey);
  url.searchParams.set("pageSize", String(limit));
  url.searchParams.set("dataType", "Survey (FNDDS),SR Legacy,Foundation");

  try {
    const res = await fetch(url.toString(), { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return [];

    const json = await res.json() as { foods?: UsdaFood[] };
    return (json.foods ?? []).map((food) => {
      const mapped = mapUsdaToFoodItem(food);
      return {
        id:                  `usda-${food.fdcId}`, // temp ID until cached
        name:                mapped.name,
        brand:               mapped.brand,
        calories_per_100g:   mapped.calories_per_100g,
        protein_per_100g:    mapped.protein_per_100g,
        carbs_per_100g:      mapped.carbs_per_100g,
        fat_per_100g:        mapped.fat_per_100g,
        fiber_per_100g:      mapped.fiber_per_100g,
        serving_size_g:      mapped.serving_size_g,
        serving_description: mapped.serving_description,
        source:              "usda",
      } satisfies FoodSearchResult;
    });
  } catch {
    return [];
  }
}

/** Cache a USDA food result into our local database and return its real ID. */
export async function cacheUsdaFood(
  supabase: SupabaseClient,
  food: UsdaFood,
): Promise<string | null> {
  const mapped = mapUsdaToFoodItem(food);

  // Check if already cached
  const { data: existing } = await supabase
    .from("food_items")
    .select("id")
    .eq("source", "usda")
    .eq("source_id", String(food.fdcId))
    .single();

  if (existing?.id) return existing.id;

  const { data, error } = await supabase
    .from("food_items")
    .insert({ ...mapped, name_aliases: [] })
    .select("id")
    .single();

  if (error) {
    console.warn("[cacheUsdaFood] Failed to cache:", error.message);
    return null;
  }
  return data.id;
}

// ─── Combined search ──────────────────────────────────────────────────────────

export async function searchFood(
  supabase: SupabaseClient,
  query: string,
  userId: string,
): Promise<FoodSearchResult[]> {
  const trimmed = query.trim();
  if (trimmed.length < 2) return [];

  const local = await searchLocalDatabase(supabase, trimmed, userId, 10);

  // If we have enough local results, skip the USDA call
  if (local.length >= 5) return local.slice(0, 15);

  const usda = await searchUSDA(trimmed, 10);

  // Merge, deduplicate by name (case-insensitive), local results first
  const seen = new Set(local.map((f) => f.name.toLowerCase()));
  const merged = [...local];
  for (const item of usda) {
    if (!seen.has(item.name.toLowerCase())) {
      merged.push(item);
      seen.add(item.name.toLowerCase());
    }
    if (merged.length >= 15) break;
  }

  return merged;
}
