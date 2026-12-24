/**
 * AI nutrition estimator — SERVER SIDE ONLY.
 *
 * Used as a fallback when a food item is not found in the database.
 * Asks the AI to estimate nutritional values per 100g based on the food name,
 * weight, and optional preparation notes.
 *
 * Important: AI estimates are clearly marked as such (source = 'ai_estimated')
 * and are stored with the meal item. They should never be treated as ground truth.
 */

import { createAiProvider } from "@/lib/ai/ai-provider.factory";
import type { MealItemNutrition } from "@/lib/nutrition/calculator";

interface EstimateInput {
  food_name: string;
  quantity_g: number;
  preparation_notes?: string | null;
}

interface AiNutritionEstimate extends MealItemNutrition {
  source: "ai_estimated";
  confidence: "low" | "medium" | "high";
}

const SYSTEM_PROMPT = `You are a precise nutrition database. Given a food name, weight in grams, and optional preparation notes, return ONLY a JSON object with nutritional values for that exact quantity.

Return this exact JSON structure with numeric values only (no units, no text):
{
  "calories_kcal": number,
  "protein_g": number,
  "carbs_g": number,
  "fat_g": number,
  "fiber_g": number,
  "sugar_g": number,
  "saturated_fat_g": number,
  "sodium_mg": number,
  "confidence": "low" | "medium" | "high"
}

Rules:
- All values must be numbers >= 0
- Base values on well-established nutritional databases (USDA, IFCT)
- For Indian foods, use IFCT 2017 values
- confidence = "high" for common well-known foods
- confidence = "medium" for foods with variable preparation
- confidence = "low" for unusual or highly variable dishes
- Return ONLY the JSON object, no explanation`;

function buildUserPrompt(input: EstimateInput): string {
  const parts = [
    `Food: ${input.food_name}`,
    `Weight: ${input.quantity_g}g`,
  ];
  if (input.preparation_notes) {
    parts.push(`Preparation: ${input.preparation_notes}`);
  }
  return parts.join("\n");
}

function parseEstimateResponse(raw: string): AiNutritionEstimate | null {
  try {
    // Strip think tags and code fences
    const cleaned = raw
      .replace(/<think>[\s\S]*?<\/think>/gi, "")
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    const start = cleaned.indexOf("{");
    const end   = cleaned.lastIndexOf("}");
    if (start === -1 || end === -1) return null;

    const parsed = JSON.parse(cleaned.slice(start, end + 1)) as Record<string, unknown>;

    return {
      calories_kcal:    Math.max(0, Number(parsed.calories_kcal   ?? 0)),
      protein_g:        Math.max(0, Number(parsed.protein_g       ?? 0)),
      carbs_g:          Math.max(0, Number(parsed.carbs_g         ?? 0)),
      fat_g:            Math.max(0, Number(parsed.fat_g           ?? 0)),
      fiber_g:          Math.max(0, Number(parsed.fiber_g         ?? 0)),
      sugar_g:          Math.max(0, Number(parsed.sugar_g         ?? 0)),
      saturated_fat_g:  Math.max(0, Number(parsed.saturated_fat_g ?? 0)),
      sodium_mg:        Math.max(0, Number(parsed.sodium_mg       ?? 0)),
      source:           "ai_estimated",
      confidence:       (["low", "medium", "high"].includes(String(parsed.confidence))
                          ? parsed.confidence
                          : "medium") as "low" | "medium" | "high",
    };
  } catch {
    return null;
  }
}

/**
 * Ask the AI to estimate nutrition for a food item.
 * Returns null if the AI call fails — the caller should handle the fallback.
 */
export async function estimateNutritionWithAi(
  input: EstimateInput,
): Promise<AiNutritionEstimate | null> {
  try {
    const provider = createAiProvider();
    const response = await provider.generateText({
      messages: [
        { role: "system", content: SYSTEM_PROMPT },
        { role: "user",   content: buildUserPrompt(input) },
      ],
      maxTokens:   512,
      temperature: 0.1,
      jsonMode:    false, // extract manually to handle think tags
    });

    return parseEstimateResponse(response.content);
  } catch (err) {
    console.warn("[ai-estimator] Failed to estimate nutrition for:", input.food_name, err);
    return null;
  }
}
