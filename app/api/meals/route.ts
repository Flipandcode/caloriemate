import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createMealSchema } from "@/lib/validations/meals";
import { createMeal, getMealsByDate } from "@/lib/services/meals";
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
    console.error("[GET /api/meals]", err);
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
    const meal = await createMeal(supabase, userId, parsed.data);
    return NextResponse.json({ data: meal, error: null }, { status: 201 });
  } catch (err: unknown) {
    console.error("[POST /api/meals]", err);
    return NextResponse.json({ data: null, error: { message: "Failed to create meal" } }, { status: 500 });
  }
}
