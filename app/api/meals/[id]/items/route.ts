import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { addMealItem } from "@/lib/services/meals";
import type { ApiResponse } from "@/types/api";

const bodySchema = z.object({
  food_item_id:      z.string().uuid().optional(),
  food_name:         z.string().min(1).max(200).trim(),
  quantity_g:        z.number().positive().max(5000),
  preparation_notes: z.string().max(500).optional().nullable(),
});

type Params = { params: Promise<{ id: string }> };

export async function POST(request: Request, { params }: Params): Promise<NextResponse<ApiResponse<{ added: true }>>> {
  const { id } = await params;
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return NextResponse.json({ data: null, error: { message: "Unauthorized" } }, { status: 401 });

  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ data: null, error: { message: "Invalid JSON" } }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ data: null, error: { message: parsed.error.issues[0]?.message ?? "Validation failed" } }, { status: 422 });
  }

  try {
    await addMealItem(supabase, claims.claims.sub as string, id, parsed.data);
    return NextResponse.json({ data: { added: true }, error: null }, { status: 201 });
  } catch (err: unknown) {
    console.error("[POST /api/meals/[id]/items]", err);
    return NextResponse.json({ data: null, error: { message: "Failed to add item" } }, { status: 500 });
  }
}
