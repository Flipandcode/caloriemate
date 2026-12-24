import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { updateProfileSchema } from "@/lib/validations/profile";
import { getProfile, getActiveFitnessGoal, getDailyTargets, updateProfile } from "@/lib/services/profile";
import { calculateDailyTargets } from "@/lib/nutrition/targets";
import type { ApiResponse } from "@/types/api";

export async function GET(): Promise<NextResponse> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return NextResponse.json({ data: null, error: { message: "Unauthorized" } }, { status: 401 });

  const userId = claims.claims.sub as string;
  const today  = new Date().toISOString().split("T")[0];

  const [profile, goal, targets] = await Promise.all([
    getProfile(supabase, userId),
    getActiveFitnessGoal(supabase, userId),
    getDailyTargets(supabase, userId, today),
  ]);

  return NextResponse.json({ data: { profile, goal, targets }, error: null });
}

export async function PUT(request: Request): Promise<NextResponse> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return NextResponse.json({ data: null, error: { message: "Unauthorized" } }, { status: 401 });

  const userId = claims.claims.sub as string;
  let body: unknown;
  try { body = await request.json(); } catch {
    return NextResponse.json({ data: null, error: { message: "Invalid JSON" } }, { status: 400 });
  }

  const parsed = updateProfileSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ data: null, error: { message: parsed.error.issues[0]?.message ?? "Validation failed" } }, { status: 422 });
  }

  try {
    const updated = await updateProfile(supabase, userId, parsed.data);

    // If weight changed, recalculate targets
    if (parsed.data.weight_kg !== undefined) {
      const goal = await getActiveFitnessGoal(supabase, userId);
      if (goal) {
        const newTargets = calculateDailyTargets({
          weight_kg:      updated.weight_kg,
          height_cm:      updated.height_cm,
          date_of_birth:  updated.date_of_birth,
          biological_sex: updated.biological_sex ?? undefined,
          activity_level: goal.activity_level,
          goal_type:      goal.goal_type,
        });
        const today = new Date().toISOString().split("T")[0];
        await supabase.from("daily_targets").upsert({ user_id: userId, effective_date: today, ...newTargets }, { onConflict: "user_id,effective_date" });
      }
    }

    return NextResponse.json({ data: updated, error: null });
  } catch (err: unknown) {
    console.error("[PUT /api/profile]", err);
    return NextResponse.json({ data: null, error: { message: "Failed to update profile" } }, { status: 500 });
  }
}
