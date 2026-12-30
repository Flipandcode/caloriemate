import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createMealSchema } from "@/lib/validations/meals";
import { createMeal, getMealsByDate, addMealItem, getMealById } from "@/lib/services/meals";
import { buildBoundAnalysis, type BoundAnalysis } from "@/lib/services/analysis-binding";
import { log } from "@/lib/logger";
import type { ApiResponse } from "@/types/api";
import type { MealWithItems } from "@/types/database";

export async function GET(request: Request): Promise<NextResponse<ApiResponse<MealWithItems[]>>> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return NextResponse.json({ data: null, error: { message: "Unauthorized" } }, { status: 401 });

  const userId = claims.claims.sub as string;
  const { searchParams } = new URL(request.url);
  const date = searchParams.get("date") ?? new Date().toISOString().split("T")[0];

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ data: null, error: { message: "Invalid date" } }, { status: 400 });
  }

  try {
    const meals = await getMealsByDate(supabase, userId, date);
    return NextResponse.json({ data: meals, error: null });
  } catch (err: unknown) {
    log.error("meal_list_error", { error: err instanceof Error ? err.message : String(err) });
    return NextResponse.json({ data: null, error: { message: "Failed to fetch meals" } }, { status: 500 });
  }
}

export async function POST(request: Request): Promise<NextResponse<ApiResponse<MealWithItems>>> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return NextResponse.json({ data: null, error: { message: "Unauthorized" } }, { status: 401 });

  const userId = claims.claims.sub as string;

  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ data: null, error: { message: "Invalid JSON" } }, { status: 400 });
  }

  const parsed = createMealSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { data: null, error: { message: parsed.error.issues[0]?.message ?? "Validation failed", code: "VALIDATION_ERROR" } },
      { status: 422 },
    );
  }

  try {
    // ── Idempotency guard (H6): a retried submission with the same
    // idempotency_key returns the already-logged meal instead of duplicating items.
    if (parsed.data.idempotency_key) {
      const { data: prior } = await supabase
        .from("meal_items")
        .select("meal_id")
        .eq("user_id", userId)
        .eq("submission_key", parsed.data.idempotency_key)
        .limit(1)
        .maybeSingle();
      if (prior?.meal_id) {
        const meal = await getMealById(supabase, userId, prior.meal_id);
        log.info("meal_duplicate_submission_ignored", {
          user_id: userId,
          meal_id: prior.meal_id,
          items: parsed.data.items.length,
        });
        return NextResponse.json({ data: meal!, error: null });
      }
    }

    // ── Provenance binding (H2): if the client references the analysis whose
    // reviewed items it is logging, load that row (ownership-checked) and let
    // the service classify each item from the stored input_type instead of
    // trusting the client-claimed analysis_input_type.
    let bound: BoundAnalysis | null = null;
    if (parsed.data.analysis_id) {
      const { data: analysisRow } = await supabase
        .from("nutrition_analysis_logs")
        .select("id, user_id, input_type, ai_response_raw")
        .eq("id", parsed.data.analysis_id)
        .limit(1)
        .maybeSingle();

      if (!analysisRow) {
        return NextResponse.json(
          { data: null, error: { message: "Unknown analysis reference", code: "VALIDATION_ERROR" } },
          { status: 422 },
        );
      }
      if ((analysisRow as { user_id: string }).user_id !== userId) {
        // Never leak cross-user analysis existence: reject as unknown.
        return NextResponse.json(
          { data: null, error: { message: "Unknown analysis reference", code: "VALIDATION_ERROR" } },
          { status: 422 },
        );
      }
      const row = analysisRow as {
        id: string;
        input_type: "image" | "text";
        ai_response_raw: Record<string, unknown>;
      };
      bound = buildBoundAnalysis(row.id, row.input_type, row.ai_response_raw);
    }

    // Check if a meal of this same type and date already exists; if so, append
    // items to it rather than creating a duplicate meal container.
    const { data: existingMeal } = await supabase
      .from("meals")
      .select("id")
      .eq("user_id", userId)
      .eq("meal_type", parsed.data.meal_type)
      .eq("meal_date", parsed.data.meal_date)
      .order("created_at", { ascending: true })
      .limit(1)
      .maybeSingle();

    if (existingMeal) {
      // Add all items to the existing meal
      for (const item of parsed.data.items) {
        await addMealItem(supabase, userId, existingMeal.id, {
          ...item,
          submission_key: parsed.data.idempotency_key ?? null,
        });
      }
      const meal = await getMealById(supabase, userId, existingMeal.id);
      return NextResponse.json({ data: meal!, error: null });
    }

    // No existing meal — create a new one
    const meal = await createMeal(
      supabase,
      userId,
      parsed.data,
      bound,
      parsed.data.idempotency_key ?? null,
    );
    return NextResponse.json({ data: meal, error: null }, { status: 201 });
  } catch (err: unknown) {
    log.error("meal_create_error", { user_id: userId, error: err instanceof Error ? err.message : String(err) });
    return NextResponse.json({ data: null, error: { message: "Failed to create meal" } }, { status: 500 });
  }
}
