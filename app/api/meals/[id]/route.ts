import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { log } from "@/lib/logger";
import { updateMealSchema } from "@/lib/validations/meals";
import { getMealById, updateMeal, deleteMeal } from "@/lib/services/meals";
import type { ApiResponse } from "@/types/api";
import type { MealWithItems } from "@/types/database";

type Params = { params: Promise<{ id: string }> };

export async function GET(_req: Request, { params }: Params): Promise<NextResponse<ApiResponse<MealWithItems>>> {
  const { id } = await params;
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return NextResponse.json({ data: null, error: { message: "Unauthorized" } }, { status: 401 });

  try {
    const meal = await getMealById(supabase, claims.claims.sub as string, id);
    if (!meal) return NextResponse.json({ data: null, error: { message: "Not found" } }, { status: 404 });
    return NextResponse.json({ data: meal, error: null });
  } catch (err: unknown) {
    log.error("get__api_meals_[id_error", { error: err instanceof Error ? err.message : String(err) });
    return NextResponse.json({ data: null, error: { message: "Failed to fetch meal" } }, { status: 500 });
  }
}

export async function PUT(request: Request, { params }: Params): Promise<NextResponse<ApiResponse<MealWithItems>>> {
  const { id } = await params;
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return NextResponse.json({ data: null, error: { message: "Unauthorized" } }, { status: 401 });

  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ data: null, error: { message: "Invalid JSON" } }, { status: 400 });
  }

  const parsed = updateMealSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ data: null, error: { message: parsed.error.issues[0]?.message ?? "Validation failed" } }, { status: 422 });
  }

  try {
    const meal = await updateMeal(supabase, claims.claims.sub as string, id, parsed.data);
    return NextResponse.json({ data: meal, error: null });
  } catch (err: unknown) {
    log.error("put__api_meals_[id_error", { error: err instanceof Error ? err.message : String(err) });
    return NextResponse.json({ data: null, error: { message: "Failed to update meal" } }, { status: 500 });
  }
}

export async function DELETE(_req: Request, { params }: Params): Promise<NextResponse<ApiResponse<{ deleted: true }>>> {
  const { id } = await params;
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return NextResponse.json({ data: null, error: { message: "Unauthorized" } }, { status: 401 });

  try {
    await deleteMeal(supabase, claims.claims.sub as string, id);
    return NextResponse.json({ data: { deleted: true }, error: null });
  } catch (err: unknown) {
    log.error("delete__api_meals_[id_error", { error: err instanceof Error ? err.message : String(err) });
    return NextResponse.json({ data: null, error: { message: "Failed to delete meal" } }, { status: 500 });
  }
}
