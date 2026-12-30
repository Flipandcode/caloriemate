/**
 * Database row types — mirrors the Supabase schema.
 * These are plain types, not Zod schemas. Zod schemas live in lib/validations/.
 */

export type UnitSystem = "metric" | "imperial";
export type BiologicalSex = "male" | "female";
export type ActivityLevel =
  | "sedentary"
  | "lightly_active"
  | "moderately_active"
  | "very_active"
  | "extremely_active";
export type FitnessGoal = "lose_weight" | "gain_muscle" | "maintain_weight";
export type MealType = "breakfast" | "lunch" | "dinner" | "snack";
export type NutritionSource = "usda" | "curated_indian" | "user_created" | "ai_estimated";

// ─── profiles ─────────────────────────────────────────────────────────────────

export interface Profile {
  id: string;                    // matches auth.users.id
  first_name: string;
  date_of_birth: string | null;  // ISO date string
  biological_sex: BiologicalSex | null;
  height_cm: number | null;
  weight_kg: number | null;
  unit_system: UnitSystem;
  dietary_preferences: string[];
  allergies: string[];
  food_preferences: string[];
  onboarding_completed: boolean;
  created_at: string;
  updated_at: string;
}

// ─── fitness_goals ────────────────────────────────────────────────────────────

export interface FitnessGoal_ {
  id: string;
  user_id: string;
  goal_type: FitnessGoal;
  target_weight_kg: number | null;
  activity_level: ActivityLevel;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

// ─── daily_targets ────────────────────────────────────────────────────────────

export interface DailyTargets {
  id: string;
  user_id: string;
  calories_kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  water_ml: number;
  effective_date: string;        // ISO date — targets can be revised over time
  created_at: string;
}

// ─── food_items ───────────────────────────────────────────────────────────────

export interface FoodItem {
  id: string;
  name: string;
  name_aliases: string[];        // alternate names, regional names
  brand: string | null;
  calories_per_100g: number;
  protein_per_100g: number;
  carbs_per_100g: number;
  fat_per_100g: number;
  fiber_per_100g: number;
  sugar_per_100g: number;
  saturated_fat_per_100g: number;
  sodium_per_100g: number;       // mg
  serving_size_g: number | null; // typical serving in grams
  serving_description: string | null;
  source: NutritionSource;
  source_id: string | null;      // e.g. USDA FDC ID
  is_public: boolean;            // false = user-created private food
  created_by: string | null;     // user_id for user-created foods
  created_at: string;
  updated_at: string;
}

// ─── meals ────────────────────────────────────────────────────────────────────

export interface Meal {
  id: string;
  user_id: string;
  meal_type: MealType;
  meal_date: string;             // ISO date string
  name: string | null;           // e.g. "Home lunch", "Post-workout snack"
  image_path: string | null;     // Supabase Storage path
  image_url: string | null;      // signed URL (not stored, generated on demand)
  notes: string | null;
  // Denormalised totals (computed from meal_items, stored for query performance)
  total_calories_kcal: number;
  total_protein_g: number;
  total_carbs_g: number;
  total_fat_g: number;
  total_fiber_g: number;
  created_at: string;
  updated_at: string;
}

// ─── meal_items ───────────────────────────────────────────────────────────────

export interface MealItem {
  id: string;
  meal_id: string;
  user_id: string;
  food_item_id: string;
  food_name: string;             // snapshot — food name at time of logging
  quantity_g: number;
  preparation_notes: string | null;
  // Which lookup tier produced the stored nutrition values.
  // 'usda' | 'database' | 'ai_estimated' | 'zero' | 'unknown' (legacy rows).
  nutrition_source: string;
  // Origin of preparation_notes: 'image' (model-authored), 'text' (user
  // description), 'user' (manually edited), null (search-selected, no notes).
  // Re-add/edit flows MUST forward this so image-inferred ingredient
  // quantities are never re-applied as user-confirmed addons.
  analysis_input_type: string | null;
  // Ingredients field from the review screen, kept separate from
  // preparation_notes so web and mobile submit identical shapes.
  ingredient_notes: string | null;
  // Analysis log row that produced this item — server-side provenance binding.
  analysis_log_id: string | null;
  // Idempotency key of the submission that inserted this item; unique per user
  // so retried submissions cannot duplicate logged items.
  submission_key: string | null;
  // Calculated nutrition for this item (quantity_g / 100 × per_100g values)
  calories_kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  sugar_g: number;
  saturated_fat_g: number;
  sodium_mg: number;
  created_at: string;
  updated_at: string;
}

// ─── weight_logs ──────────────────────────────────────────────────────────────

export interface WeightLog {
  id: string;
  user_id: string;
  weight_kg: number;
  logged_at: string;             // ISO date string
  notes: string | null;
  created_at: string;
}

// ─── activity_logs ────────────────────────────────────────────────────────────

export interface ActivityLog {
  id: string;
  user_id: string;
  activity_name: string;
  duration_minutes: number;
  calories_burned: number | null;
  logged_at: string;
  notes: string | null;
  created_at: string;
}

// ─── saved_meals ──────────────────────────────────────────────────────────────

export interface SavedMeal {
  id: string;
  user_id: string;
  name: string;
  meal_items: SavedMealItem[];   // JSON snapshot of meal items
  total_calories_kcal: number;
  total_protein_g: number;
  total_carbs_g: number;
  total_fat_g: number;
  created_at: string;
  updated_at: string;
}

export interface SavedMealItem {
  food_item_id: string;
  food_name: string;
  quantity_g: number;
  calories_kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}

// ─── water_logs ───────────────────────────────────────────────────────────────

export interface WaterLog {
  id: string;
  user_id: string;
  amount_ml: number;
  logged_at: string;
  created_at: string;
}

// ─── nutrition_analysis_logs ──────────────────────────────────────────────────

export interface NutritionAnalysisLog {
  id: string;
  user_id: string;
  image_path: string | null;
  prompt_text: string | null;
  ai_model: string;
  ai_response_raw: Record<string, unknown>;
  input_type: "image" | "text";
  items_identified: number;
  confidence_avg: number | null;
  tokens_used: number | null;
  processing_ms: number | null;
  meal_id: string | null;        // null until user confirms
  created_at: string;
}

// ─── Composite / view types ───────────────────────────────────────────────────

/** Meal with its items — used by the diary and dashboard */
export interface MealWithItems extends Meal {
  items: MealItem[];
}

/** Dashboard summary for a single day */
export interface DailySummary {
  date: string;
  targets: DailyTargets;
  meals: MealWithItems[];
  total_calories_kcal: number;
  total_protein_g: number;
  total_carbs_g: number;
  total_fat_g: number;
  total_fiber_g: number;
  water_ml: number;
}
