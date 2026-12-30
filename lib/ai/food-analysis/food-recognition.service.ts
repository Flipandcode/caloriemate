/**
 * Food recognition service — SERVER SIDE ONLY.
 *
 * Orchestrates AI food analysis:
 *   1. Sends image or text to the AI provider
 *   2. Validates the structured JSON response with Zod
 *   3. Retries on transient failures (up to MAX_RETRIES)
 *   4. Returns typed, validated food analysis results
 *
 * This service does NOT calculate nutrition values — it only identifies food
 * and estimates quantities. Nutrition lookup happens in the nutrition service.
 */

import type { AiProvider } from "@/lib/ai/ai-provider.interface";
import {
  foodAnalysisResponseSchema,
  type FoodAnalysisResponse,
} from "@/lib/ai/schemas/food-analysis.schema";
import {
  FOOD_ANALYSIS_SYSTEM_PROMPT,
  FOOD_ANALYSIS_TEXT_SYSTEM_PROMPT,
  buildImageAnalysisPrompt,
  buildTextAnalysisPrompt,
} from "@/lib/ai/prompts/food-analysis.prompt";
import { getTypicalWeight } from "@/lib/ai/food-analysis/portion-estimation.service";

const MAX_RETRIES = 2;
const RETRY_DELAY_MS = 1000;

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** Extract and parse a JSON object from a model response string. */
function extractJson(raw: string): unknown {
  // 1. Strip <think>...</think> blocks (Qwen3 thinking mode)
  let cleaned = raw.replace(/<think>[\s\S]*?<\/think>/gi, "").trim();

  // 2. Strip markdown code fences
  cleaned = cleaned.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/i, "").trim();

  // 3. Try direct parse first
  try {
    return JSON.parse(cleaned);
  } catch {
    // 4. Extract the last {...} block (model may add commentary before/after)
    const matches = [...cleaned.matchAll(/\{[\s\S]*?\}/g)];
    // Try from largest to smallest match
    const blocks = matches.map(m => m[0]).sort((a, b) => b.length - a.length);
    for (const block of blocks) {
      try { return JSON.parse(block); } catch { continue; }
    }
    // 5. Greedy match — everything from first { to last }
    const start = cleaned.indexOf("{");
    const end   = cleaned.lastIndexOf("}");
    if (start !== -1 && end > start) {
      try { return JSON.parse(cleaned.slice(start, end + 1)); } catch { /* fall through */ }
    }
    throw new Error(`Model response did not contain valid JSON. Raw (first 300 chars): ${raw.slice(0, 300)}`);
  }
}

export interface FoodAnalysisInput {
  type: "image";
  imageBase64: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  mealType?: string;
  userNotes?: string;
}

export interface TextAnalysisInput {
  type: "text";
  description: string;
}

export type AnalysisInput = FoodAnalysisInput | TextAnalysisInput;

export interface FoodAnalysisResult {
  analysis: FoodAnalysisResponse;
  modelUsed: string;
  inputTokens: number | null;
  outputTokens: number | null;
  latencyMs: number;
}

/**
 * Normalize model output to our schema shape.
 * Different models use different field names — this maps them all to our
 * canonical schema so the Zod validation always works.
 */
function normalizeModelOutput(raw: unknown): unknown {
  if (typeof raw !== "object" || raw === null) return raw;

  const obj = raw as Record<string, unknown>;

  // Normalize items array — could be food_items, foods, meal_items, etc.
  const rawItems =
    (obj.items ?? obj.food_items ?? obj.foods ?? obj.meal_items ?? []) as unknown[];

  const items = rawItems.map((item) => {
    if (typeof item !== "object" || item === null) return item;
    const i = item as Record<string, unknown>;
    return {
      food_name:                String(i.food_name ?? i.name ?? i.food ?? i.item ?? ""),
      // Use the model's weight when present. When missing or zero, use the
      // typical serving weight for the food rather than a flat 100 g default.
      estimated_weight_grams:   (() => {
        const v = Number(i.estimated_weight_grams ?? i.weight_grams ?? i.weight ?? i.grams ?? 0);
        if (v > 0) return v;
        const name = String(i.food_name ?? i.name ?? i.food ?? i.item ?? "");
        return getTypicalWeight(name);
      })(),
      quantity:                 Math.max(1, Number(i.quantity ?? i.qty ?? i.amount ?? 1) || 1),
      unit:                     String(i.unit ?? i.serving_unit ?? "serving"),
      confidence:               Math.min(1, Math.max(0, Number(i.confidence ?? i.confidence_score ?? 0.7) || 0.7)),
      preparation_method:       (() => {
        const v = i.preparation_method ?? i.cooking_method ?? i.preparation ?? i.notes ?? null;
        if (Array.isArray(v)) return v.join(", ");
        return v as string | null;
      })(),
      ingredients_note:         (() => {
        const v = i.ingredients_note ?? i.ingredients ?? null;
        if (Array.isArray(v)) return v.join(", ");
        return v as string | null;
      })(),
      is_homemade:              (i.is_homemade ?? null) as boolean | null,
    };
  });

  return {
    meal_name:               String(obj.meal_name ?? obj.name ?? obj.meal ?? "Meal"),
    items,
    analysis_notes:          (obj.analysis_notes ?? obj.notes ?? obj.note ?? null) as string | null,
    missing_info_questions:  (() => {
      const v = obj.missing_info_questions ?? obj.questions ?? obj.clarifications ?? [];
      return Array.isArray(v) ? v.map(String) : [];
    })(),
  };
}

export class FoodRecognitionService {
  constructor(private readonly provider: AiProvider) {}

  async analyze(input: AnalysisInput): Promise<FoodAnalysisResult> {
    let lastError: Error | null = null;

    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      if (attempt > 0) {
        await delay(RETRY_DELAY_MS * attempt);
      }

      try {
        const result = await this.attemptAnalysis(input);
        return result;
      } catch (err) {
        lastError = err instanceof Error ? err : new Error(String(err));

        // Don't retry validation errors — the model gave bad output
        if (lastError.message.includes("Validation failed")) {
          throw lastError;
        }

        console.warn(
          `[FoodRecognitionService] Attempt ${attempt + 1} failed:`,
          lastError.message,
        );
      }
    }

    throw lastError ?? new Error("Food analysis failed after retries");
  }

  private async attemptAnalysis(input: AnalysisInput): Promise<FoodAnalysisResult> {
    let response;

    if (input.type === "image") {
      response = await this.provider.analyzeImage({
        systemPrompt: FOOD_ANALYSIS_SYSTEM_PROMPT,
        userMessage: {
          role: "user",
          content: [
            {
              type: "image",
              data: input.imageBase64,
              mimeType: input.mimeType,
            },
            {
              type: "text",
              text: buildImageAnalysisPrompt({
                mealType: input.mealType,
                userNotes: input.userNotes,
              }),
            },
          ],
        },
        maxTokens: 2048,
        temperature: 0.1,
        jsonMode: true,
      });
    } else {
      response = await this.provider.generateText({
        messages: [
          { role: "system", content: FOOD_ANALYSIS_TEXT_SYSTEM_PROMPT },
          { role: "user", content: buildTextAnalysisPrompt(input.description) },
        ],
        maxTokens: 2048,
        temperature: 0.1,
        jsonMode: true,
      });
    }

    // Parse and validate
    let parsed: unknown;
    try {
      parsed = extractJson(response.content);
    } catch (err) {
      throw new Error(
        `Model returned non-JSON response. Raw: ${response.content.slice(0, 200)}`,
      );
    }

    // Normalize — different models use different field names
    const normalized = normalizeModelOutput(parsed);

    const validation = foodAnalysisResponseSchema.safeParse(normalized);
    if (!validation.success) {
      const issues = validation.error.issues
        .slice(0, 3)
        .map((i) => `${i.path.join(".")}: ${i.message}`)
        .join("; ");
      console.error("[FoodRecognitionService] Schema validation failed. Parsed object:", JSON.stringify(normalized).slice(0, 500));
      throw new Error(`Validation failed — model output did not match schema: ${issues}`);
    }

    return {
      analysis: validation.data,
      modelUsed: response.modelUsed,
      inputTokens: response.inputTokens,
      outputTokens: response.outputTokens,
      latencyMs: response.latencyMs,
    };
  }
}
