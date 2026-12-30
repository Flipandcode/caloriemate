/**
 * POST /api/food/analyze
 *
 * Accepts a food image (base64) or a text description.
 * Returns AI-identified food items with portion estimates.
 *
 * The response is a draft for user review — nothing is saved to the database
 * until the user explicitly confirms (POST /api/meals).
 */

import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { createAiProvider, validateAiConfig } from "@/lib/ai/ai-provider.factory";
import { FoodRecognitionService } from "@/lib/ai/food-analysis/food-recognition.service";
import { checkPortions } from "@/lib/ai/food-analysis/portion-estimation.service";
import { checkRateLimit } from "@/lib/ai/rate-limiter";
import type { ApiResponse } from "@/types/api";
import type { FoodAnalysisResponse } from "@/lib/ai/schemas/food-analysis.schema";

// ─── Request schema ───────────────────────────────────────────────────────────

const imageAnalysisSchema = z.object({
  type: z.literal("image"),
  imageBase64: z.string().min(100, "Image data is required"),
  mimeType: z.enum(["image/jpeg", "image/png", "image/webp"]),
  mealType: z.string().optional(),
  userNotes: z.string().max(500).optional(),
});

const textAnalysisSchema = z.object({
  type: z.literal("text"),
  description: z
    .string()
    .min(3, "Please describe what you ate")
    .max(1000, "Description too long — max 1000 characters"),
});

const requestSchema = z.discriminatedUnion("type", [
  imageAnalysisSchema,
  textAnalysisSchema,
]);

// ─── Response type ────────────────────────────────────────────────────────────

interface AnalyzeResponse {
  analysis: FoodAnalysisResponse;
  portionWarnings: Array<{
    food_name: string;
    note: string;
    suggestedWeightGrams: number;
  }>;
  modelUsed: string;
  latencyMs: number;
}

// ─── Handler ─────────────────────────────────────────────────────────────────

export async function POST(
  request: Request,
): Promise<NextResponse<ApiResponse<AnalyzeResponse>>> {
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
  const rateLimit = checkRateLimit(userId, "food_analysis");
  if (!rateLimit.allowed) {
    return NextResponse.json(
      {
        data: null,
        error: {
          message: `Rate limit exceeded. Try again in ${Math.ceil(rateLimit.resetInMs / 60000)} minutes.`,
          code: "RATE_LIMITED",
        },
      },
      {
        status: 429,
        headers: { "Retry-After": String(Math.ceil(rateLimit.resetInMs / 1000)) },
      },
    );
  }

  // 3. Validate AI config
  const configError = validateAiConfig();
  if (configError) {
    console.error("[POST /api/food/analyze] AI config error:", configError);
    return NextResponse.json(
      { data: null, error: { message: "AI service not configured", code: "CONFIG_ERROR" } },
      { status: 503 },
    );
  }

  // 4. Parse and validate request body
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { data: null, error: { message: "Invalid JSON body", code: "BAD_REQUEST" } },
      { status: 400 },
    );
  }

  const parsed = requestSchema.safeParse(body);
  if (!parsed.success) {
    const msg = parsed.error.issues[0]?.message ?? "Invalid request";
    return NextResponse.json(
      { data: null, error: { message: msg, code: "VALIDATION_ERROR" } },
      { status: 422 },
    );
  }

  // 5. Run analysis
  try {
    const provider = createAiProvider();
    const service = new FoodRecognitionService(provider);
    const result = await service.analyze(parsed.data);

    // 6. Sanity-check portions
    const portionChecks = checkPortions(result.analysis.items);
    const portionWarnings = portionChecks
      .filter((c) => !c.withinBounds && c.note && c.suggestedWeightGrams)
      .map((c) => ({
        food_name: c.item.food_name,
        note: c.note!,
        suggestedWeightGrams: c.suggestedWeightGrams!,
      }));

    // 7. Log analysis (fire-and-forget — don't block response)
    supabase
      .from("nutrition_analysis_logs")
      .insert({
        user_id: userId,
        image_path: null,
        prompt_text: parsed.data.type === "text" ? parsed.data.description : null,
        ai_model: result.modelUsed,
        ai_response_raw: result.analysis as unknown as Record<string, unknown>,
        items_identified: result.analysis.items.length,
        confidence_avg:
          result.analysis.items.reduce((sum, i) => sum + i.confidence, 0) /
          result.analysis.items.length,
        tokens_used:
          result.inputTokens && result.outputTokens
            ? result.inputTokens + result.outputTokens
            : null,
        processing_ms: result.latencyMs,
      })
      .then(({ error }: { error: { message: string } | null }) => {
        if (error) console.error("[analyze] Failed to log analysis:", error.message);
      });

    return NextResponse.json({
      data: {
        analysis: result.analysis,
        portionWarnings,
        modelUsed: result.modelUsed,
        latencyMs: result.latencyMs,
      },
      error: null,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Analysis failed";
    console.error("[POST /api/food/analyze] Full error:", message);

    const isValidationError = message.includes("Validation failed");
    const isConfigError     = message.includes("API key") || message.includes("not configured");
    const isModelError      = message.includes("not found") || message.includes("deprecated");

    let userMessage = "Food analysis failed. Please try again.";
    if (isValidationError) userMessage = "The AI returned an unexpected response. Please try again.";
    if (isConfigError)     userMessage = "AI service is not configured correctly.";
    if (isModelError)      userMessage = "AI model unavailable. Please try again shortly.";

    return NextResponse.json(
      { data: null, error: { message: userMessage, code: "AI_ERROR", detail: message } },
      { status: 502 },
    );
  }
}
