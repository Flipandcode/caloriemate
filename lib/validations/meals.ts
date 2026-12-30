import { z } from "zod";

export const mealTypeSchema = z.enum(["breakfast", "lunch", "dinner", "snack"]);

/**
 * The source of a meal item's preparation notes.
 *
 * - "text"  — the user typed the description themselves; explicit quantities
 *             in preparation_notes (e.g. "1 tsp ghee") are treated as confirmed
 *             and will trigger ingredient-addon calorie calculations.
 * - "image" — preparation notes were written by an AI model based on a photo;
 *             explicit-looking quantities are model inferences, not user measurements,
 *             and must NOT trigger ingredient-addon calculations.
 * - "user"  — the user manually edited the field in the review screen;
 *             treated the same as "text" (user-confirmed).
 *
 * Defaults to "user" when not provided to preserve backward compatibility.
 */
export const analysisInputTypeSchema = z.enum(["image", "text", "user"]).optional();

export const createMealItemSchema = z.object({
  food_item_id: z.string().uuid().optional(),
  food_name: z.string().min(1, "Food name is required").max(200).trim(),
  quantity_g: z
    .number()
    .positive("Quantity must be greater than 0")
    .max(5000, "Quantity seems too large — please check"),
  preparation_notes: z.string().max(500).optional().nullable(),
  /**
   * Ingredients field from the review screen. Stored separately from
   * preparation_notes so web and mobile submit identical shapes (audit H3);
   * combined server-side for addon parsing and USDA enrichment.
   */
  ingredients_note: z.string().max(500).optional().nullable(),
  /**
   * Signals where preparation_notes originated.
   * When "image", ingredient-quantity addons in preparation_notes are ignored
   * because they come from model inference, not user measurement.
   * Advisory only: when analysis_id is present the server binds each item to
   * the stored analysis row's input_type instead (audit H2).
   */
  analysis_input_type: analysisInputTypeSchema,
});

export const createMealSchema = z.object({
  meal_type: mealTypeSchema,
  meal_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format"),
  name: z.string().max(100).optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
  items: z
    .array(createMealItemSchema)
    .min(1, "A meal must have at least one food item"),
  /**
   * nutrition_analysis_logs row id of the analysis whose reviewed items are
   * being logged. Server-side provenance binding (H2): matched items inherit
   * the stored input_type (image|text); an image binding authoritatively
   * blocks ingredient-quantity addons regardless of client claims.
   */
  analysis_id: z.string().uuid().optional(),
  /**
   * Client-generated idempotency key (8–64 chars). A retried POST /api/meals
   * with the same key is recognised as a duplicate and returns the existing
   * meal instead of appending the items again (audit H6).
   */
  idempotency_key: z.string().min(8).max(64).optional(),
});

export const updateMealSchema = z.object({
  meal_type: mealTypeSchema.optional(),
  name: z.string().max(100).optional().nullable(),
  notes: z.string().max(500).optional().nullable(),
});

export const updateMealItemSchema = z.object({
  quantity_g: z
    .number()
    .positive("Quantity must be greater than 0")
    .max(5000)
    .optional(),
  preparation_notes: z.string().max(500).optional().nullable(),
});

export type MealType = z.infer<typeof mealTypeSchema>;
export type AnalysisInputType = z.infer<typeof analysisInputTypeSchema>;
export type CreateMealData = z.infer<typeof createMealSchema>;
export type CreateMealItemData = z.infer<typeof createMealItemSchema>;
export type UpdateMealData = z.infer<typeof updateMealSchema>;
export type UpdateMealItemData = z.infer<typeof updateMealItemSchema>;
