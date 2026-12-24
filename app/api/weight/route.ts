import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import type { ApiResponse } from "@/types/api";
import type { WeightLog } from "@/types/database";

const bodySchema = z.object({
  weight_kg: z.number().positive().max(500),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});

export async function POST(request: Request): Promise<NextResponse<ApiResponse<WeightLog>>> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return NextResponse.json({ data: null, error: { message: "Unauthorized" } }, { status: 401 });

  const userId = claims.claims.sub as string;
  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ data: null, error: { message: "Invalid JSON" } }, { status: 400 });
  }

  const parsed = bodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ data: null, error: { message: parsed.error.issues[0]?.message ?? "Validation failed" } }, { status: 422 });
  }

  const date = parsed.data.date ?? new Date().toISOString().split("T")[0];

  try {
    const { data, error } = await supabase
      .from("weight_logs")
      .upsert({ user_id: userId, weight_kg: parsed.data.weight_kg, logged_at: date }, { onConflict: "user_id,logged_at" })
      .select()
      .single();

    if (error) throw error;

    // Also update profile weight
    await supabase.from("profiles").update({ weight_kg: parsed.data.weight_kg }).eq("id", userId);

    return NextResponse.json({ data: data as WeightLog, error: null }, { status: 201 });
  } catch (err: unknown) {
    console.error("[POST /api/weight]", err);
    return NextResponse.json({ data: null, error: { message: "Failed to log weight" } }, { status: 500 });
  }
}
