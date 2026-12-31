/**
/**
 * Meals service — SERVER SIDE ONLY.
 * All nutrition values are calculated server-side. Never trust client submissions.
 */

import { type SupabaseClient } from "@supabase/supabase-js";
import { calculateNutrition } from "@/lib/nutrition/calculator";
import {
  resolveNutrition,
  nutritionSourceForFoodItem,
  type PreparationSource,
  type NutritionSource,
} from "@/lib/services/food-lookup";
import {
  effectiveInputType,
  combinedPreparationNotes,
  type BoundAnalysis,
} from "@/lib/services/analysis-binding";
import type { FoodItem, MealWithItems, MealType } from "@/types/database";
import type { CreateMealData, UpdateMealData } from "@/lib/validations/meals";

/**
 * Persisted provenance columns for a meal item.
 * nutrition_source   → which tier produced the stored values (usda | database |
 *                      ai_estimated | zero). 'unknown' only exists for legacy rows.
 * analysis_input_type→ origin of preparation_notes (image | text | user | null).
 *                      Bound to the stored analysis row when available so image
 *                      analyses authoritatively block addon quantities (H2).
 * analysis_log_id    → the analysis row this item was matched against.
 */
function provenanceColumns(
  nutritionSource: NutritionSource,
  inputType: string | null | undefined,
  analysisLogId: string | null = null,
) {
  return {
    nutrition_source:    nutritionSource,
    analysis_input_type: inputType ?? null,
    analysis_log_id:     analysisLogId,
  };
}

/** Prep source used for addon gating: image notes are model-authored. */
function prepSourceFor(inputType: string | null | undefined): PreparationSource {
  return inputType === "image" ? "image" : "user";
}

/**
 * Resolve one submitted item against the bound analysis (if any) and return
 * everything the insert needs: authoritative input classification, the
 * combined preparation string used for USDA enrichment + addon parsing, and
 * the analysis log id to persist.
 */
function bindItem(
  item: {
    food_name: string;
    preparation_notes?: string | null;
    ingredients_note?: string | null;
    analysis_input_type?: string | null;
  },
  bound: BoundAnalysis | null,
) {
  const { inputType, matched } = effectiveInputType(item.analysis_input_type, bound, item.food_name);
  const preparationNotes = item.preparation_notes ?? matched?.preparation_method ?? null;
  const ingredientNotes  = item.ingredients_note  ?? matched?.ingredients_note   ?? null;
  return {
    inputType,
    preparationNotes,
    ingredientNotes,
    combinedNotes: combinedPreparationNotes(preparationNotes, ingredientNotes),
    analysisLogId: matched ? bound!.analysisId : null,
  };
}

// ─── Create ───────────────────────────────────────────────────────────────────

export async function createMeal(
  supabase: SupabaseClient,
  userId: string,
  data: CreateMealData,
  bound: BoundAnalysis | null = null,
  submissionKey: string | null = null,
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
  for (let idx = 0; idx < data.items.length; idx++) {
    const item = data.items[idx]!;
    const bind = bindItem(item, bound);
    let nutrition: { calories_kcal: number; protein_g: number; carbs_g: number; fat_g: number; fiber_g: number; sugar_g: number; saturated_fat_g: number; sodium_mg: number };
    let foodItemId: string | null = item.food_item_id ?? null;
    let nutritionSource: NutritionSource;
    const prepSource = prepSourceFor(bind.inputType);

    if (item.food_item_id) {
      // Explicit ID from food search — look up directly
      const { data: food } = await supabase
        .from("food_items").select("*").eq("id", item.food_item_id).single();
      if (food) {
        nutrition = calculateNutrition(food, item.quantity_g);
        nutritionSource = nutritionSourceForFoodItem(food as FoodItem);
      } else {
        const resolved = await resolveNutrition(supabase, item.food_name, item.quantity_g, bind.combinedNotes, prepSource);
        const { source, food_item_id, matched_name: _m, ...values } = resolved;
        nutrition = values;
        nutritionSource = source;
        foodItemId = food_item_id;
      }
    } else {
      // AI analysis result — resolve via DB → USDA → AI estimator
      const resolved = await resolveNutrition(supabase, item.food_name, item.quantity_g, bind.combinedNotes, prepSource);
      const { source, food_item_id, matched_name: _m, ...values } = resolved;
      nutrition = values;
      nutritionSource = source;
      foodItemId = food_item_id;
    }

    // Each item gets its own per-item key so the (user_id, submission_key)
    // unique index does not conflict when multiple items share the same base key.
    const itemKey = submissionKey
      ? `${submissionKey}:${idx}`.slice(0, 64)
      : null;

    itemInserts.push({
      meal_id:           meal.id,
      user_id:           userId,
      food_item_id:      foodItemId,
      food_name:         item.food_name,
      quantity_g:        item.quantity_g,
      preparation_notes: bind.preparationNotes,
      ingredient_notes:  bind.ingredientNotes,
      submission_key:    itemKey,
      ...provenanceColumns(nutritionSource, bind.inputType, bind.analysisLogId),
      ...nutrition,
    });
  }

  if (itemInserts.length > 0) {
    // ON CONFLICT DO NOTHING lets a retried submission skip already-inserted
    // items rather than failing the whole request (H6).
    // Requires a non-partial unique index on (user_id, submission_key) — see
    // migration 006.
    const { error: itemsError } = await supabase
      .from("meal_items")
      .upsert(itemInserts, {
        onConflict: submissionKey ? "user_id,submission_key" : undefined,
        ignoreDuplicates: !!submissionKey,
      });

    if (itemsError) {
      // Roll back the empty meal container so we don't leave orphaned rows.
      await supabase.from("meals").delete().eq("id", meal.id);
      throw new Error(`Failed to create meal items: ${itemsError.message}`);
    }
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
  item: {
    food_item_id?: string;
    food_name: string;
    quantity_g: number;
    preparation_notes?: string | null;
    ingredients_note?: string | null;
    analysis_input_type?: string | null;
    /** Idempotency key for the diary weight-edit submission (H6). */
    submission_key?: string | null;
  },
  bound: BoundAnalysis | null = null,
): Promise<void> {
  // Verify meal belongs to user
  const meal = await getMealById(supabase, userId, mealId);
  if (!meal) throw new Error("Meal not found");

  let nutrition = { calories_kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0, sugar_g: 0, saturated_fat_g: 0, sodium_mg: 0 };
  let resolvedFoodId = item.food_item_id ?? null;
  let nutritionSource: NutritionSource = "zero";
  // Image-authored preparation notes must not be re-applied as user-confirmed
  // addon quantities when an item is re-added (e.g. diary weight edit).
  const bindResult = bindItem(item, bound);
  const prepSource = prepSourceFor(bindResult.inputType);
  const combinedNotes = bindResult.combinedNotes;

  if (item.food_item_id) {
    const { data: food } = await supabase
      .from("food_items").select("*").eq("id", item.food_item_id).single();
    if (food) {
      nutrition = calculateNutrition(food, item.quantity_g);
      nutritionSource = nutritionSourceForFoodItem(food as FoodItem);
    } else {
      const resolved = await resolveNutrition(supabase, item.food_name, item.quantity_g, combinedNotes, prepSource);
      const { source, food_item_id, matched_name: _m, ...values } = resolved;
      nutrition = values;
      nutritionSource = source;
      resolvedFoodId = food_item_id;
    }
  } else {
    const resolved = await resolveNutrition(supabase, item.food_name, item.quantity_g, combinedNotes, prepSource);
    const { source, food_item_id, matched_name: _m, ...values } = resolved;
    nutrition = values;
    nutritionSource = source;
    resolvedFoodId = food_item_id;
  }

  const { error } = await supabase.from("meal_items").insert({
    meal_id:           mealId,
    user_id:           userId,
    food_item_id:      resolvedFoodId,
    food_name:         item.food_name,
    quantity_g:        item.quantity_g,
    preparation_notes: bindResult.preparationNotes,
    ingredient_notes:  bindResult.ingredientNotes,
    // addMealItem is called one item at a time so the caller-supplied
    // submission_key is already per-item (no index suffix needed here).
    submission_key:    item.submission_key ?? null,
    ...provenanceColumns(nutritionSource, bindResult.inputType, bindResult.analysisLogId),
    ...nutrition,
  });

  if (error) {
    // A retried edit carrying the same submission_key hits the unique index —
    // treat as already applied rather than failing the request (H6).
    if (item.submission_key && error.code === "23505") return;
    throw new Error(`Failed to add meal item: ${error.message}`);
  }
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
