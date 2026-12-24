import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { searchFood } from "@/lib/services/food-search";
import type { ApiResponse } from "@/types/api";
import type { FoodSearchResult } from "@/lib/services/food-search";

const bodySchema = z.object({
  query: z.string().min(2, "Query must be at least 2 characters").max(100).trim(),
});

export async function POST(request: Request): Promise<NextResponse<ApiResponse<FoodSearchResult[]>>> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();

  if (!claims?.claims) {
    return NextResponse.json({ data: null, error: { message: "Unauthorized" } }, { status: 401 });
  }

  const userId = claims.claims.sub as string;

  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ data: null, error: { message: "Invalid JSON" } }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { data: null, error: { message: parsed.error.issues[0]?.message ?? "Invalid request" } },
      { status: 422 },
    );
  }

  try {
    const results = await searchFood(supabase, parsed.data.query, userId);
    return NextResponse.json({ data: results, error: null });
  } catch (err: unknown) {
    console.error("[POST /api/food/search]", err);
    return NextResponse.json({ data: null, error: { message: "Search failed" } }, { status: 500 });
  }
}
