/**
 * Profile service — server-side only.
 * Handles reading and writing profile and fitness goal data.
 * Always call with a server Supabase client that has an authenticated session.
 */

import { type SupabaseClient } from "@supabase/supabase-js";
import { type OnboardingData, type UpdateProfileData } from "@/lib/validations/profile";
import { type Profile, type FitnessGoal_, type DailyTargets } from "@/types/database";
import { calculateDailyTargets } from "@/lib/nutrition/targets";

/** Fetch the current user's profile. Returns null if not found. */
export async function getProfile(
  supabase: SupabaseClient,
  userId: string,
): Promise<Profile | null> {
  const { data, error } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", userId)
    .single();

  if (error) {
    if (error.code === "PGRST116") return null; // row not found
    throw new Error(`Failed to fetch profile: ${error.message}`);
  }

  return data as Profile;
}

/** Fetch the user's currently active fitness goal. */
export async function getActiveFitnessGoal(
  supabase: SupabaseClient,
  userId: string,
): Promise<FitnessGoal_ | null> {
  const { data, error } = await supabase
    .from("fitness_goals")
    .select("*")
    .eq("user_id", userId)
    .eq("is_active", true)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(`Failed to fetch fitness goal: ${error.message}`);
  return data as FitnessGoal_ | null;
}

/** Fetch the most recent daily targets for a user. */
export async function getDailyTargets(
  supabase: SupabaseClient,
  userId: string,
  date?: string,
): Promise<DailyTargets | null> {
  const targetDate = date ?? new Date().toISOString().split("T")[0];

  const { data, error } = await supabase
    .from("daily_targets")
    .select("*")
    .eq("user_id", userId)
    .lte("effective_date", targetDate)
    .order("effective_date", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (error) throw new Error(`Failed to fetch daily targets: ${error.message}`);
  return data as DailyTargets | null;
}

/**
 * Complete onboarding for a user.
 * - Updates profile
 * - Deactivates any existing goals
 * - Creates a new active fitness goal
 * - Calculates and stores daily targets
 * - Marks onboarding as complete
 */
export async function completeOnboarding(
  supabase: SupabaseClient,
  userId: string,
  data: OnboardingData,
): Promise<void> {
  // 1. Update profile
  const { error: profileError } = await supabase
    .from("profiles")
    .update({
      first_name: data.first_name,
      date_of_birth: data.date_of_birth ?? null,
      biological_sex: data.biological_sex ?? null,
      height_cm: data.height_cm ?? null,
      weight_kg: data.weight_kg ?? null,
      unit_system: data.unit_system,
      dietary_preferences: data.dietary_preferences,
      allergies: data.allergies,
      food_preferences: data.food_preferences,
      onboarding_completed: true,
      updated_at: new Date().toISOString(),
    })
    .eq("id", userId);

  if (profileError) {
    throw new Error(`Failed to update profile: ${profileError.message}`);
  }

  // 2. Deactivate existing goals
  await supabase
    .from("fitness_goals")
    .update({ is_active: false })
    .eq("user_id", userId)
    .eq("is_active", true);

  // 3. Create new goal
  const { error: goalError } = await supabase.from("fitness_goals").insert({
    user_id: userId,
    goal_type: data.goal_type,
    target_weight_kg: data.target_weight_kg ?? null,
    activity_level: data.activity_level,
    is_active: true,
  });

  if (goalError) {
    throw new Error(`Failed to create fitness goal: ${goalError.message}`);
  }

  // 4. Calculate and store daily targets
  const targets = calculateDailyTargets({
    weight_kg: data.weight_kg,
    height_cm: data.height_cm,
    date_of_birth: data.date_of_birth,
    biological_sex: data.biological_sex,
    activity_level: data.activity_level,
    goal_type: data.goal_type,
  });

  const today = new Date().toISOString().split("T")[0];
  const { error: targetError } = await supabase
    .from("daily_targets")
    .upsert(
      {
        user_id: userId,
        effective_date: today,
        ...targets,
      },
      { onConflict: "user_id,effective_date" },
    );

  if (targetError) {
    throw new Error(`Failed to store daily targets: ${targetError.message}`);
  }

  // 5. Log initial weight if provided
  if (data.weight_kg) {
    await supabase.from("weight_logs").upsert(
      {
        user_id: userId,
        weight_kg: data.weight_kg,
        logged_at: today,
      },
      { onConflict: "user_id,logged_at" },
    );
  }
}

/** Update a user's profile (partial update). */
export async function updateProfile(
  supabase: SupabaseClient,
  userId: string,
  data: UpdateProfileData,
): Promise<Profile> {
  const { data: updated, error } = await supabase
    .from("profiles")
    .update({ ...data, updated_at: new Date().toISOString() })
    .eq("id", userId)
    .select()
    .single();

  if (error) throw new Error(`Failed to update profile: ${error.message}`);
  return updated as Profile;
}
