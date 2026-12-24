import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { ApiResponse } from "@/types/api";

export interface ProgressData {
  weightLogs: Array<{ logged_at: string; weight_kg: number }>;
  dailyCalories: Array<{ date: string; calories: number; target: number }>;
  weeklyAvg: { calories: number; protein: number; carbs: number; fat: number };
  daysOnTarget: number;
  targetCalories: number;
}

export async function GET(request: Request): Promise<NextResponse<ApiResponse<ProgressData>>> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return NextResponse.json({ data: null, error: { message: "Unauthorized" } }, { status: 401 });

  const userId = claims.claims.sub as string;
  const { searchParams } = new URL(request.url);
  const range = searchParams.get("range") ?? "7d";

  const days = range === "90d" ? 90 : range === "30d" ? 30 : 7;
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);
  const startStr = startDate.toISOString().split("T")[0];
  const today    = new Date().toISOString().split("T")[0];

  const [weightResult, mealsResult, targetsResult] = await Promise.all([
    supabase.from("weight_logs").select("logged_at,weight_kg").eq("user_id", userId).gte("logged_at", startStr).order("logged_at"),
    supabase.from("meals").select("meal_date,total_calories_kcal,total_protein_g,total_carbs_g,total_fat_g").eq("user_id", userId).gte("meal_date", startStr).lte("meal_date", today).order("meal_date"),
    supabase.from("daily_targets").select("calories_kcal,protein_g,carbs_g,fat_g").eq("user_id", userId).lte("effective_date", today).order("effective_date", { ascending: false }).limit(1).single(),
  ]);

  const targetCalories = Number(targetsResult.data?.calories_kcal ?? 2000);

  // Aggregate meals by date
  const byDate = new Map<string, { calories: number; protein: number; carbs: number; fat: number }>();
  for (const meal of mealsResult.data ?? []) {
    const existing = byDate.get(meal.meal_date) ?? { calories: 0, protein: 0, carbs: 0, fat: 0 };
    byDate.set(meal.meal_date, {
      calories: existing.calories + Number(meal.total_calories_kcal),
      protein:  existing.protein  + Number(meal.total_protein_g),
      carbs:    existing.carbs    + Number(meal.total_carbs_g),
      fat:      existing.fat      + Number(meal.total_fat_g),
    });
  }

  const dailyCalories = Array.from(byDate.entries()).map(([date, v]) => ({
    date, calories: Math.round(v.calories), target: targetCalories,
  }));

  const vals = Array.from(byDate.values());
  const n = vals.length || 1;
  const weeklyAvg = {
    calories: Math.round(vals.reduce((s, v) => s + v.calories, 0) / n),
    protein:  Math.round(vals.reduce((s, v) => s + v.protein,  0) / n),
    carbs:    Math.round(vals.reduce((s, v) => s + v.carbs,    0) / n),
    fat:      Math.round(vals.reduce((s, v) => s + v.fat,      0) / n),
  };

  const daysOnTarget = dailyCalories.filter((d) => d.calories <= targetCalories * 1.05).length;

  return NextResponse.json({
    data: {
      weightLogs: (weightResult.data ?? []) as Array<{ logged_at: string; weight_kg: number }>,
      dailyCalories,
      weeklyAvg,
      daysOnTarget,
      targetCalories,
    },
    error: null,
  });
}
