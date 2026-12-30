import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { addMealItem } from "@/lib/services/meals";
import { log } from "@/lib/logger";
import type { ApiResponse } from "@/types/api";

/**
 * analysis_input_type mirrors the createMealItemSchema field; ingredients_note
 * is submitted separately so web and mobile payloads are identical (H3);
 * submission_key is the diary weight-edit idempotency key (H6).
 */
const bodySchema = z.object({
  food_item_id:        z.string().uuid().optional(),
  food_name:           z.string().min(1).max(200).trim(),
  quantity_g:          z.number().positive().max(5000),
  preparation_notes:   z.string().max(500).optional().nullable(),
  ingredients_note:    z.string().max(500).optional().nullable(),
  analysis_input_type: z.enum(["image", "text", "user"]).optional(),
  submission_key:      z.string().min(8).max(64).optional(),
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
    log.error("meal_item_add_error", { error: err instanceof Error ? err.message : String(err) });
    return NextResponse.json({ data: null, error: { message: "Failed to add item" } }, { status: 500 });
  }
}
