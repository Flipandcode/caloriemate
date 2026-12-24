/**
 * API request / response types used by route handlers and client fetchers.
 */

// ─── Generic wrapper ──────────────────────────────────────────────────────────

export interface ApiSuccess<T> {
  data: T;
  error: null;
}

export interface ApiError {
  data: null;
  error: {
    message: string;
    code?: string;
  };
}

export type ApiResponse<T> = ApiSuccess<T> | ApiError;

// ─── AI food analysis ─────────────────────────────────────────────────────────

export interface AiFoodItem {
  food_name: string;
  estimated_weight_grams: number;
  quantity: number;
  unit: string;
  confidence: number;             // 0–1
  preparation_method: string | null;
  ingredients_note: string | null;
}

export interface AiFoodAnalysisResult {
  meal_name: string;
  items: AiFoodItem[];
  analysis_notes: string | null;  // AI uncertainty or missing info notes
  raw_description: string | null; // text prompt if no image
}

// ─── Nutrition lookup result ──────────────────────────────────────────────────

export interface NutritionLookupItem {
  ai_item: AiFoodItem;
  food_item_id: string | null;    // null if no match found
  food_name_matched: string | null;
  calories_kcal: number;
  protein_g: number;
  carbs_g: number;
  fat_g: number;
  fiber_g: number;
  source: string;
}

// ─── Assistant chat ───────────────────────────────────────────────────────────

export interface AssistantMessage {
  role: "user" | "assistant";
  content: string;
}

export interface AssistantChatRequest {
  messages: AssistantMessage[];
}

export interface AssistantChatResponse {
  message: AssistantMessage;
  tokens_used: number;
}
