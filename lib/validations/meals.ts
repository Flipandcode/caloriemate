import { z } from "zod";

export const mealTypeSchema = z.enum(["breakfast", "lunch", "dinner", "snack"]);

export const createMealItemSchema = z.object({
  food_item_id: z.string().uuid().optional(),
  food_name: z.string().min(1, "Food name is required").max(200).trim(),
  quantity_g: z
    .number()
    .positive("Quantity must be greater than 0")
    .max(5000, "Quantity seems too large — please check"),
  preparation_notes: z.string().max(500).optional().nullable(),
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
export type CreateMealData = z.infer<typeof createMealSchema>;
export type CreateMealItemData = z.infer<typeof createMealItemSchema>;
export type UpdateMealData = z.infer<typeof updateMealSchema>;
export type UpdateMealItemData = z.infer<typeof updateMealItemSchema>;
