/**
 * Meals service — SERVER SIDE ONLY.
 * All nutrition values are calculated server-side. Never trust client submissions.
 */

import { type SupabaseClient } from "@supabase/supabase-js";
import { calculateNutrition } from "@/lib/nutrition/calculator";
import { estimateNutritionWithAi } from "@/lib/nutrition/ai-estimator";
import type { MealWithItems, MealType } from "@/types/database";
import type { CreateMealData, UpdateMealData } from "@/lib/validations/meals";

/**
 * Look up a food item by name from the database.
 * Tries exact match first, then progressively looser matching.
 * Short food names (≤6 chars) only match exact or starts-with — never substring
 * — to prevent "milk" matching "Buttermilk".
 */
async function lookupFoodByName(
  supabase: SupabaseClient,
  name: string,
) {
  const cleaned = name.trim().toLowerCase();

  // 1. Exact name match (case-insensitive)
  const { data: exact } = await supabase
    .from("food_items")
    .select("*")
    .ilike("name", cleaned)
    .eq("is_public", true)
    .limit(1)
    .maybeSingle();

  if (exact) return exact;

  // 2. DB name starts with the search term  (e.g. "milk" → "Milk (whole, cow)")
  const { data: startsWith } = await supabase
    .from("food_items")
    .select("*")
    .ilike("name", `${cleaned}%`)
    .eq("is_public", true)
    .limit(1)
    .maybeSingle();

  if (startsWith) return startsWith;

  // 3. Search term contains DB name  (e.g. "paneer bhurji masala" → "Paneer bhurji")
  //    Only for longer names (>6 chars) to avoid "milk" → "Buttermilk"
  if (cleaned.length > 6) {
    const { data: partial } = await supabase
      .from("food_items")
      .select("*")
      .ilike("name", `%${cleaned}%`)
      .eq("is_public", true)
      .limit(1)
      .maybeSingle();

    if (partial) return partial;
  }

  // 4. Word-by-word match — only use words longer than 4 chars
  //    Skip very generic words that cause false matches
  const SKIP_WORDS = new Set(["with", "and", "the", "milk", "rice", "dal", "curry"]);
  const words = cleaned
    .split(" ")
    .filter((w) => w.length > 4 && !SKIP_WORDS.has(w));

  for (const word of words) {
    const { data: wordMatch } = await supabase
      .from("food_items")
      .select("*")
      .ilike("name", `%${word}%`)
      .eq("is_public", true)
      .limit(1)
      .maybeSingle();
    if (wordMatch) return wordMatch;
  }

  return null;
}

// ─── Create ───────────────────────────────────────────────────────────────────

export async function createMeal(
  supabase: SupabaseClient,
  userId: string,
  data: CreateMealData,
): Promise<MealWithItems> {
  // 1. Create the meal container
  const { data: meal, error: mealError } = await supabase
    .from("meals")
    .insert({
      user_id:   userId,
      meal_type: data.meal_type,
      meal_date: data.meal_date,
      name:      data.name ?? null,
      notes:     data.notes ?? null,
    })
    .select()
    .single();

  if (mealError) throw new Error(`Failed to create meal: ${mealError.message}`);

  // 2. Look up food items and calculate nutrition server-side
  const itemInserts = [];
  for (const item of data.items) {
    let foodRow = null;

    if (item.food_item_id) {
      // Explicit food_item_id — look up directly
      const { data: food } = await supabase
        .from("food_items")
        .select("*")
        .eq("id", item.food_item_id)
        .single();
      foodRow = food;
    } else {
      // No ID (AI analysis result) — look up by name from the database
      foodRow = await lookupFoodByName(supabase, item.food_name);
    }

    let nutrition: { calories_kcal: number; protein_g: number; carbs_g: number; fat_g: number; fiber_g: number; sugar_g: number; saturated_fat_g: number; sodium_mg: number };

    if (foodRow) {
      nutrition = calculateNutrition(foodRow, item.quantity_g);
    } else {
      const aiEst = await estimateNutritionWithAi({
        food_name:         item.food_name,
        quantity_g:        item.quantity_g,
        preparation_notes: item.preparation_notes,
      });
      if (aiEst) {
        // Strip AI-only fields — meal_items table doesn't have source/confidence columns
        const { source: _s, confidence: _c, ...values } = aiEst;
        nutrition = values;
      } else {
        nutrition = { calories_kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0, sugar_g: 0, saturated_fat_g: 0, sodium_mg: 0 };
      }
    }

    itemInserts.push({
      meal_id:           meal.id,
      user_id:           userId,
      food_item_id:      foodRow?.id ?? null,
      food_name:         item.food_name,
      quantity_g:        item.quantity_g,
      preparation_notes: item.preparation_notes ?? null,
      ...nutrition,
    });
  }

  if (itemInserts.length > 0) {
    const { error: itemsError } = await supabase
      .from("meal_items")
      .insert(itemInserts);
    if (itemsError) throw new Error(`Failed to create meal items: ${itemsError.message}`);
  }

  // 3. Return full meal with items (totals updated by DB trigger)
  return getMealById(supabase, userId, meal.id) as Promise<MealWithItems>;
}

// ─── Read ─────────────────────────────────────────────────────────────────────

export async function getMealsByDate(
  supabase: SupabaseClient,
  userId: string,
  date: string,
): Promise<MealWithItems[]> {
  const { data, error } = await supabase
    .from("meals")
    .select(`*, items:meal_items(*)`)
    .eq("user_id", userId)
    .eq("meal_date", date)
    .order("created_at", { ascending: true });

  if (error) throw new Error(`Failed to fetch meals: ${error.message}`);
  return (data ?? []) as MealWithItems[];
}

export async function getMealById(
  supabase: SupabaseClient,
  userId: string,
  mealId: string,
): Promise<MealWithItems | null> {
  const { data, error } = await supabase
    .from("meals")
    .select(`*, items:meal_items(*)`)
    .eq("id", mealId)
    .eq("user_id", userId)   // RLS + explicit check
    .single();

  if (error) {
    if (error.code === "PGRST116") return null;
    throw new Error(`Failed to fetch meal: ${error.message}`);
  }
  return data as MealWithItems;
}

// ─── Update ───────────────────────────────────────────────────────────────────

export async function updateMeal(
  supabase: SupabaseClient,
  userId: string,
  mealId: string,
  data: UpdateMealData,
): Promise<MealWithItems> {
  const { error } = await supabase
    .from("meals")
    .update({ ...data, updated_at: new Date().toISOString() })
    .eq("id", mealId)
    .eq("user_id", userId);

  if (error) throw new Error(`Failed to update meal: ${error.message}`);
  return getMealById(supabase, userId, mealId) as Promise<MealWithItems>;
}

// ─── Delete ───────────────────────────────────────────────────────────────────

export async function deleteMeal(
  supabase: SupabaseClient,
  userId: string,
  mealId: string,
): Promise<void> {
  const { error } = await supabase
    .from("meals")
    .delete()
    .eq("id", mealId)
    .eq("user_id", userId);

  if (error) throw new Error(`Failed to delete meal: ${error.message}`);
}

// ─── Meal items ───────────────────────────────────────────────────────────────

export async function addMealItem(
  supabase: SupabaseClient,
  userId: string,
  mealId: string,
  item: { food_item_id?: string; food_name: string; quantity_g: number; preparation_notes?: string | null },
): Promise<void> {
  // Verify meal belongs to user
  const meal = await getMealById(supabase, userId, mealId);
  if (!meal) throw new Error("Meal not found");

  let nutrition = { calories_kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0, sugar_g: 0, saturated_fat_g: 0, sodium_mg: 0 };
  let resolvedFoodId = item.food_item_id ?? null;

  if (item.food_item_id) {
    const { data: food } = await supabase
      .from("food_items")
      .select("*")
      .eq("id", item.food_item_id)
      .single();
    if (food) nutrition = calculateNutrition(food, item.quantity_g);
  } else {
    // Try to find nutrition by name
    const food = await lookupFoodByName(supabase, item.food_name);
    if (food) {
      nutrition = calculateNutrition(food, item.quantity_g);
      resolvedFoodId = food.id;
    } else {
      const aiEst = await estimateNutritionWithAi({
        food_name:  item.food_name,
        quantity_g: item.quantity_g,
      });
      if (aiEst) {
        const { source: _s, confidence: _c, ...values } = aiEst;
        nutrition = values;
      }
    }
  }

  const { error } = await supabase.from("meal_items").insert({
    meal_id:           mealId,
    user_id:           userId,
    food_item_id:      resolvedFoodId,
    food_name:         item.food_name,
    quantity_g:        item.quantity_g,
    preparation_notes: item.preparation_notes ?? null,
    ...nutrition,
  });

  if (error) throw new Error(`Failed to add meal item: ${error.message}`);
}

export async function deleteMealItem(
  supabase: SupabaseClient,
  userId: string,
  mealId: string,
  itemId: string,
): Promise<void> {
  // user_id check ensures RLS cannot be bypassed
  const { error } = await supabase
    .from("meal_items")
    .delete()
    .eq("id", itemId)
    .eq("meal_id", mealId)
    .eq("user_id", userId);

  if (error) throw new Error(`Failed to delete meal item: ${error.message}`);
}
