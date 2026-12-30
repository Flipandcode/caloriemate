/**
 * Dashboard service — server-side only.
 * Fetches everything needed to render one day's dashboard in parallel.
 */

import { type SupabaseClient } from "@supabase/supabase-js";
import { getDailyTargets } from "@/lib/services/profile";
import type { DailyTargets, MealWithItems, MealType } from "@/types/database";

export interface DashboardData {
  date: string;
  targets: DailyTargets;
  meals: MealWithItems[];
  totals: {
    calories_kcal: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    fiber_g: number;
  };
  water_ml: number;
}

const MEAL_ORDER: MealType[] = ["breakfast", "lunch", "dinner", "snack"];

export async function getDashboardData(
  supabase: SupabaseClient,
  userId: string,
  date: string,
): Promise<DashboardData> {
  // Run all queries in parallel
  const [targetsResult, mealsResult, waterResult] = await Promise.all([
    getDailyTargets(supabase, userId, date),

    supabase
      .from("meals")
      .select(`
        id, user_id, meal_type, meal_date, name, image_path, notes,
        total_calories_kcal, total_protein_g, total_carbs_g, total_fat_g, total_fiber_g,
        created_at, updated_at,
        items:meal_items (
          id, meal_id, user_id, food_item_id, food_name, quantity_g,
          preparation_notes, nutrition_source, analysis_input_type,
          calories_kcal, protein_g, carbs_g, fat_g,
          fiber_g, sugar_g, saturated_fat_g, sodium_mg, created_at, updated_at
        )
      `)
      .eq("user_id", userId)
      .eq("meal_date", date)
      .order("created_at", { ascending: true }),

    supabase
      .from("water_logs")
      .select("amount_ml")
      .eq("user_id", userId)
      .gte("logged_at", `${date}T00:00:00`)
      .lte("logged_at", `${date}T23:59:59`),
  ]);

  // Default targets if none exist yet (pre-onboarding edge case)
  const targets: DailyTargets = targetsResult ?? {
    id: "",
    user_id: userId,
    calories_kcal: 2000,
    protein_g: 100,
    carbs_g: 250,
    fat_g: 65,
    fiber_g: 28,
    water_ml: 2000,
    effective_date: date,
    created_at: date,
  };

  const rawMeals = mealsResult.data ?? [];

  // Sort meals by canonical meal order
  const meals = [...rawMeals].sort(
    (a, b) =>
      MEAL_ORDER.indexOf(a.meal_type as MealType) -
      MEAL_ORDER.indexOf(b.meal_type as MealType),
  ) as MealWithItems[];

  // Aggregate daily totals from meal totals (avoid re-summing items)
  const totals = meals.reduce(
    (acc, meal) => ({
      calories_kcal: acc.calories_kcal + Number(meal.total_calories_kcal),
      protein_g:     acc.protein_g     + Number(meal.total_protein_g),
      carbs_g:       acc.carbs_g       + Number(meal.total_carbs_g),
      fat_g:         acc.fat_g         + Number(meal.total_fat_g),
      fiber_g:       acc.fiber_g       + Number(meal.total_fiber_g),
    }),
    { calories_kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0 },
  );

  const water_ml = (waterResult.data ?? []).reduce(
    (sum, row) => sum + Number(row.amount_ml),
    0,
  );

  return { date, targets, meals, totals, water_ml };
}

/** Format a date string as "Today", "Yesterday", or "Mon, 12 Jun" */
export function formatDashboardDate(dateStr: string): string {
  const date  = new Date(dateStr + "T00:00:00");
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const diff  = Math.round((date.getTime() - today.getTime()) / 86_400_000);

  if (diff === 0)  return "Today";
  if (diff === -1) return "Yesterday";
  if (diff === 1)  return "Tomorrow";

  return date.toLocaleDateString("en-US", { weekday: "short", day: "numeric", month: "short" });
}
