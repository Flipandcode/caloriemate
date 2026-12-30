/**
 * POST /api/assistant/chat
 *
 * Sends a conversation to the nutrition assistant and returns a response.
 * Injects the authenticated user's real nutrition context into the system prompt.
 */

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAiProvider, validateAiConfig } from "@/lib/ai/ai-provider.factory";
import { NutritionAssistantService } from "@/lib/ai/assistant/nutrition-assistant.service";
import { assistantChatRequestSchema } from "@/lib/ai/schemas/assistant.schema";
import { getDailyTargets, getActiveFitnessGoal } from "@/lib/services/profile";
import { checkRateLimit } from "@/lib/ai/rate-limiter";
import { FITNESS_GOAL_LABELS } from "@/lib/nutrition/targets";
import type { ApiResponse } from "@/types/api";
import type { FitnessGoal } from "@/types/database";

interface ChatResponse {
  message: { role: "assistant"; content: string };
  inputTokens: number | null;
  outputTokens: number | null;
  latencyMs: number;
  modelUsed: string;
}

export async function POST(
  request: Request,
): Promise<NextResponse<ApiResponse<ChatResponse>>> {
  // 1. Auth
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();

  if (!claims?.claims) {
    return NextResponse.json(
      { data: null, error: { message: "Unauthorized", code: "UNAUTHORIZED" } },
      { status: 401 },
    );
  }

  const userId = claims.claims.sub as string;

  // 2. Rate limit
  const rateLimit = checkRateLimit(userId, "assistant");
  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        data: null,
        error: {
          message: `Rate limit exceeded. Try again in ${Math.ceil(rateLimit.resetInMs / 60000)} minutes.`,
          code: "RATE_LIMITED",
        },
      },
      { status: 429 },
    );
  }

  // 3. AI config check
  const configError = validateAiConfig();
  if (configError) {
    return NextResponse.json(
      { data: null, error: { message: "AI service not configured", code: "CONFIG_ERROR" } },
      { status: 503 },
    );
  }

  // 4. Parse request
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { data: null, error: { message: "Invalid JSON body", code: "BAD_REQUEST" } },
      { status: 400 },
    );
  }

  const parsed = assistantChatRequestSchema.safeParse(body);
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message ?? "Invalid request";
    return NextResponse.json(
      { data: null, error: { message: msg, code: "VALIDATION_ERROR" } },
      { status: 422 },
    );
  }

  // 5. Load user context — ONLY the authenticated user's data
  const today = new Date().toISOString().split("T")[0];

  const [profileResult, targetsResult, goalResult, mealsResult] =
    await Promise.all([
      supabase
        .from("profiles")
        .select("first_name, weight_kg, unit_system")
        .eq("id", userId)
        .single(),
      getDailyTargets(supabase, userId, today),
      getActiveFitnessGoal(supabase, userId),
      supabase
        .from("meals")
        .select("total_calories_kcal, total_protein_g, total_carbs_g, total_fat_g, total_fiber_g")
        .eq("user_id", userId)
        .eq("meal_date", today),
    ]);

  const profile = profileResult.data;
  if (!profile) {
    return NextResponse.json(
      { data: null, error: { message: "Profile not found", code: "NOT_FOUND" } },
      { status: 404 },
    );
  }

  // Aggregate today's consumption
  const meals = mealsResult.data ?? [];
  const todayConsumed = meals.reduce(
    (acc: { calories_kcal: number; protein_g: number; carbs_g: number; fat_g: number; fiber_g: number }, meal: { total_calories_kcal: unknown; total_protein_g: unknown; total_carbs_g: unknown; total_fat_g: unknown; total_fiber_g: unknown }) => ({
      calories_kcal: acc.calories_kcal + Number(meal.total_calories_kcal),
      protein_g:     acc.protein_g     + Number(meal.total_protein_g),
      carbs_g:       acc.carbs_g       + Number(meal.total_carbs_g),
      fat_g:         acc.fat_g         + Number(meal.total_fat_g),
      fiber_g:       acc.fiber_g       + Number(meal.total_fiber_g),
    }),
    { calories_kcal: 0, protein_g: 0, carbs_g: 0, fat_g: 0, fiber_g: 0 },
  );

  // Use stored targets or a reasonable default if onboarding isn't complete
  const targets = targetsResult ?? {
    id: "",
    user_id: userId,
    calories_kcal: 2000,
    protein_g: 100,
    carbs_g: 250,
    fat_g: 65,
    fiber_g: 28,
    water_ml: 2000,
    effective_date: today,
    created_at: today,
  };

  const goalLabel = goalResult?.goal_type
    ? FITNESS_GOAL_LABELS[goalResult.goal_type as FitnessGoal]
    : "Maintain weight";

  // 6. Chat
  try {
    const provider = createAiProvider();
    const assistant = new NutritionAssistantService(provider);

    const response = await assistant.chat(parsed.data.messages, {
      profile: {
        first_name: profile.first_name ?? "",
        weight_kg: profile.weight_kg ?? null,
        unit_system: profile.unit_system,
      },
      targets,
      todayConsumed,
      goal: goalLabel,
    });

    return NextResponse.json({
      data: {
        message: { role: "assistant", content: response.content },
        inputTokens: response.inputTokens,
        outputTokens: response.outputTokens,
        latencyMs: response.latencyMs,
        modelUsed: response.modelUsed,
      },
      error: null,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Assistant failed";
    console.error("[POST /api/assistant/chat]", message);
    return NextResponse.json(
      { data: null, error: { message: "Assistant unavailable. Please try again.", code: "AI_ERROR" } },
      { status: 502 },
    );
  }
}
