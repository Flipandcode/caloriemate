// Mirrors types/database.ts and the API response shapes of the web app.
export type UnitSystem = "metric" | "imperial";
export type Sex = "male" | "female";
export type ActivityLevel = "sedentary" | "lightly_active" | "moderately_active" | "very_active" | "extremely_active";
export type Goal = "lose_weight" | "gain_muscle" | "maintain_weight";
export type MealType = "breakfast" | "lunch" | "dinner" | "snack";

export interface Profile {
  id: string;
  first_name: string;
  date_of_birth: string | null;
  biological_sex: Sex | null;
  height_cm: number | null;
  weight_kg: number | null;
  unit_system: UnitSystem;
  dietary_preferences: string[];
  allergies: string[];
  food_preferences: string[];
  onboarding_completed: boolean;
}
export interface FitnessGoal {
  goal_type: Goal;
  activity_level: ActivityLevel;
  target_weight_kg: number | null;
}
export interface Targets {
  calories_kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  water_ml: number;
}
export interface Totals {
  calories_kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
}
export interface MealItem {
  id: string;
  meal_id: string;
  food_item_id: string | null;
  food_name: string;
  quantity_g: number;
  preparation_notes: string | null;
  /** Which tier produced the stored values: usda | database | ai_estimated | zero | unknown. */
  nutrition_source: string;
  /** Origin of preparation_notes: image | text | user | null. Forward on re-add/edit. */
  analysis_input_type: string | null;
  /** Review-screen ingredients field, separate from preparation_notes (H3). */
  ingredient_notes: string | null;
  calories_kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
}
export interface Meal {
  id: string;
  meal_type: MealType;
  meal_date: string;
  total_calories_kcal: number;
  total_protein_g: number;
  total_carbs_g: number;
  total_fat_g: number;
  items: MealItem[];
}
export interface Dashboard {
  date: string;
  targets: Targets;
  meals: Meal[];
  totals: Totals;
}
export interface FoodResult {
  id: string;
  name: string;
  brand: string | null;
  calories_per_100g: number;
  protein_per_100g: number;
  carbs_per_100g: number;
  fat_per_100g: number;
  serving_size_g: number | null;
  source: string;
}
export interface NewItem {
  food_item_id?: string;
  food_name: string;
  quantity_g: number;
  preparation_notes?: string | null;
  /** Review-screen ingredients field, sent separately (payload parity with web). */
  ingredients_note?: string | null;
  /** "image" suppresses model-inferred ingredient-quantity addon calories on the server. */
  analysis_input_type?: "image" | "text" | "user";
}
export interface DetectedItem {
  food_name: string;
  estimated_weight_grams: number;
  confidence: number;
  preparation_method: string | null;
  ingredients_note: string | null;
}
export interface Analysis {
  analysisId?: string;
  inputType?: "image" | "text";
  analysis: {
    meal_name: string;
    items: DetectedItem[];
    analysis_notes: string | null;
    missing_info_questions: string[];
  };
  portionWarnings: {
    food_name: string;
    note: string;
    suggestedWeightGrams: number;
    /** True when the displayed weight is a typical-serving default, not a model measurement. */
    weightIsEstimatedDefault: boolean;
  }[];
}
export interface Progress {
  weightLogs: { logged_at: string; weight_kg: number }[];
  dailyCalories: { date: string; calories: number; target: number }[];
  weeklyAvg: { calories: number; protein: number; carbs: number; fat: number };
  daysOnTarget: number;
  targetCalories: number;
}
export interface SavedMeal {
  id: string;
  name: string;
  meal_items: NewItem[];
  total_calories_kcal: number;
}
export interface ChatMessage {
  role: "user" | "assistant";
  content: string;
}
