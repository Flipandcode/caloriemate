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
import { log } from "@/lib/logger";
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
    /** True when the displayed weight is a typical-serving default, not a model measurement. */
    weightIsEstimatedDefault: boolean;
  }>;
  modelUsed: string;
  latencyMs: number;
  /**
   * Id of the nutrition_analysis_logs row for this analysis. Clients send it
   * as analysis_id on POST /api/meals so the server can bind each logged item
   * to the analysis that produced it (audit finding H2) instead of trusting a
   * client-claimed analysis_input_type.
   */
  analysisId: string;
  /** Authoritative classification of how this analysis was produced. */
  inputType: "image" | "text";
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
    log.warn("rate_limit_exceeded", { user_id: userId, action: "food_analysis", reset_ms: rateLimit.resetInMs });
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
    log.error("ai_config_error", { error: configError });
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

    log.info("food_analysis_start", {
      user_id: userId,
      input_type: parsed.data.type,
    });

    const result = await service.analyze(parsed.data);

    // 6. Sanity-check portions
    const portionChecks = checkPortions(result.analysis.items, parsed.data.type);
    const portionWarnings = portionChecks
      .filter((c) => (!c.withinBounds && c.note && c.suggestedWeightGrams) || (c.note !== null) || c.weightIsEstimatedDefault)
      .map((c) => ({
        food_name: c.item.food_name,
        note: c.note ?? `Weight shown as ${c.item.estimated_weight_grams} g is a typical-serving estimate — please verify.`,
        suggestedWeightGrams: c.suggestedWeightGrams ?? c.item.estimated_weight_grams,
        weightIsEstimatedDefault: c.weightIsEstimatedDefault,
      }));

    // 7. Persist analysis log and return its id for provenance binding (H2).
    //    Awaited (not fire-and-forget) so clients receive a usable analysisId.
    const avgConfidence = result.analysis.items.reduce((sum, i) => sum + i.confidence, 0) /
      result.analysis.items.length;
    const inputType: "image" | "text" = parsed.data.type;

    let analysisId = "";
    const { data: logRow, error: logError } = await supabase
      .from("nutrition_analysis_logs")
      .insert({
        user_id: userId,
        image_path: null,
        prompt_text: parsed.data.type === "text" ? parsed.data.description : null,
        ai_model: result.modelUsed,
        ai_response_raw: result.analysis as unknown as Record<string, unknown>,
        input_type: inputType,
        items_identified: result.analysis.items.length,
        confidence_avg: avgConfidence,
        tokens_used:
          result.inputTokens && result.outputTokens
            ? result.inputTokens + result.outputTokens
            : null,
        processing_ms: result.latencyMs,
      })
      .select("id")
      .single();

    if (logError) {
      log.warn("analysis_log_failed", { user_id: userId, error: logError.message });
    } else {
      analysisId = logRow.id;
    }

    log.info("food_analysis_complete", {
      user_id: userId,
      input_type: parsed.data.type,
      model: result.modelUsed,
      items_identified: result.analysis.items.length,
      confidence_avg: Math.round(avgConfidence * 100) / 100,
      latency_ms: result.latencyMs,
      tokens_in: result.inputTokens,
      tokens_out: result.outputTokens,
      portion_warnings: portionWarnings.length,
      analysis_id: analysisId,
    });

    return NextResponse.json({
      data: {
        analysis: result.analysis,
        portionWarnings,
        modelUsed: result.modelUsed,
        latencyMs: result.latencyMs,
        analysisId,
        inputType,
      },
      error: null,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Analysis failed";
    log.error("food_analysis_error", {
      user_id: userId,
      input_type: parsed.data.type,
      error: message,
    });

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
