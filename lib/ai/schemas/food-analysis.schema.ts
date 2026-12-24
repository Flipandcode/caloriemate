/**
 * Zod schemas for AI food analysis responses.
 *
 * The AI model is instructed to return JSON matching these schemas.
 * We validate every response before it touches application logic —
 * never trust raw model output.
 */

import { z } from "zod";

/** A single food item identified by the vision model. */
export const aiFoodItemSchema = z.object({
  food_name: z
    .string()
    .min(1)
    .max(200)
    .describe("Common name of the food item"),

  estimated_weight_grams: z
    .number()
    .positive()
    .max(5000)
    .describe("Estimated weight of this item in grams"),

  quantity: z
    .number()
    .positive()
    .describe("Number of pieces, servings, or units"),

  unit: z
    .string()
    .max(50)
    .describe("Unit of quantity (e.g. 'piece', 'cup', 'bowl', 'tablespoon')"),

  confidence: z
    .number()
    .min(0)
    .max(1)
    .describe("Confidence score 0–1. Use 0.5 when genuinely uncertain."),

  preparation_method: z
    .string()
    .max(200)
    .nullable()
    .describe(
      "How it was prepared, e.g. 'fried', 'boiled', 'homemade', 'restaurant'. " +
      "Null if unknown.",
    ),

  ingredients_note: z
    .string()
    .max(500)
    .nullable()
    .describe(
      "Any visible or inferable ingredients that affect calorie count significantly, " +
      "e.g. 'cooked in ghee', 'with butter'. Null if none notable.",
    ),

  is_homemade: z
    .boolean()
    .nullable()
    .describe("True if visually identifiable as home-cooked. Null if uncertain."),
});

/** The complete food analysis response from the vision model. */
export const foodAnalysisResponseSchema = z.object({
  meal_name: z
    .string()
    .max(100)
    .describe("A concise descriptive name for this meal, e.g. 'Indian lunch', 'Breakfast'"),

  items: z
    .array(aiFoodItemSchema)
    .min(1)
    .max(20)
    .describe("All distinct food items identified"),

  analysis_notes: z
    .string()
    .max(1000)
    .nullable()
    .describe(
      "Important caveats: missing information, low-confidence items, or questions " +
      "the user should answer to improve accuracy. Null if none.",
    ),

  missing_info_questions: z
    .array(z.string().max(300))
    .max(5)
    .describe(
      "Specific questions to ask the user that would materially improve accuracy, " +
      "e.g. 'How much oil was used?', 'Is this restaurant or homemade?' " +
      "Empty array if no questions needed.",
    ),
});

/** What the user can correct after reviewing the AI result. */
export const userCorrectionSchema = z.object({
  items: z.array(
    z.object({
      original_food_name: z.string(),
      corrected_food_name: z.string().optional(),
      corrected_weight_grams: z.number().positive().max(5000).optional(),
      corrected_quantity: z.number().positive().optional(),
      corrected_preparation_method: z.string().max(200).optional(),
      remove: z.boolean().optional(),
    }),
  ),
  add_items: z
    .array(
      z.object({
        food_name: z.string().min(1).max(200),
        weight_grams: z.number().positive().max(5000),
        quantity: z.number().positive(),
        unit: z.string().max(50),
        preparation_method: z.string().max(200).nullable(),
      }),
    )
    .optional(),
});

export type AiFoodItem = z.infer<typeof aiFoodItemSchema>;
export type FoodAnalysisResponse = z.infer<typeof foodAnalysisResponseSchema>;
export type UserCorrection = z.infer<typeof userCorrectionSchema>;
