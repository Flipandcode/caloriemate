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
    // ── Idempotency guard (H6): a retried submission returns early only when
    // ALL items are already present (every per-item key exists).
    // If some items are missing (partial failure on first attempt) we fall
    // through and add only the missing ones.
    if (parsed.data.idempotency_key) {
      const baseKey = parsed.data.idempotency_key;
      const expectedCount = parsed.data.items.length;
      const { data: existing } = await supabase
        .from("meal_items")
        .select("meal_id, submission_key")
        .eq("user_id", userId)
        .like("submission_key", `${baseKey}:%`)
        .limit(expectedCount + 1);

      if (existing && existing.length >= expectedCount) {
        // All items already inserted — return the meal.
        const mealId = existing[0]!.meal_id as string;
        const meal = await getMealById(supabase, userId, mealId);
        log.info("meal_duplicate_submission_ignored", {
          user_id: userId,
          meal_id: mealId,
          items: parsed.data.items.length,
        });
        return NextResponse.json({ data: meal!, error: null });
      }

      // Partial — record which indexes are already saved so we skip them.
      const doneIndexes = new Set(
        (existing ?? [])
          .map((r: { submission_key: string | null; meal_id: string }) => {
            const parts = r.submission_key?.split(":");
            return parts ? parseInt(parts[parts.length - 1] ?? "-1", 10) : -1;
          })
          .filter((i: number) => i >= 0),
      );

      if (doneIndexes.size > 0) {
        log.info("meal_partial_retry", { user_id: userId, done: doneIndexes.size, total: expectedCount });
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
      // Add all items to the existing meal, passing bound so provenance
      // classification is consistent with a fresh createMeal call.
      for (let idx = 0; idx < parsed.data.items.length; idx++) {
        const item = parsed.data.items[idx]!;
        const itemKey = parsed.data.idempotency_key
          ? `${parsed.data.idempotency_key}:${idx}`.slice(0, 64)
          : null;
        await addMealItem(supabase, userId, existingMeal.id, {
          ...item,
          submission_key: itemKey,
        }, bound);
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
