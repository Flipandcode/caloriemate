/**
 * Type definitions for the CalorieMate nutrition accuracy benchmark.
 *
 * These types are used by both the benchmark runner (run-benchmark.ts) and
 * the unit-layer test suite (benchmark.test.ts).
 */

// ─── Dataset types ────────────────────────────────────────────────────────────

export type ReferenceQuality = "measured" | "recipe_calculated" | "estimated";
export type PipelineTier     = "unit" | "integration";
export type InputType        = "image" | "text";

export interface BenchmarkComponent {
  food_name:  string;
  quantity?:  number;
  unit?:      string;
  weight_g:   number;
}

export interface BenchmarkReference {
  serving_weight_g:  number | null;
  calories_kcal:     number | null;
  protein_g:         number | null;
  carbs_g:           number | null;
  fat_g:             number | null;
  source:            string;
  reference_quality: ReferenceQuality | "unavailable";
  notes:             string;
}

export interface RecognitionAssertion {
  field:            string;
  must_contain?:    string;
  must_be_above?:   number;
  must_be_at_least?: number;
  description:      string;
}

export interface BenchmarkCase {
  id:            string;
  category:      string;
  subcategory:   string;
  pipeline_tier: PipelineTier;
  description:   string;
  input: {
    type:        InputType;
    description?: string;
    image_path?:  string;
    meal_type?:   string;
    user_notes?:  string;
  };
  components:               BenchmarkComponent[];
  recognition_assertions?:  RecognitionAssertion[];
  reference:                BenchmarkReference;
}

export interface BenchmarkDataset {
  _meta: {
    version:     string;
    description: string;
    created:     string;
    notes:       string[];
    sources:     Record<string, string>;
  };
  cases: BenchmarkCase[];
}

// ─── Result types ─────────────────────────────────────────────────────────────

export type PipelineStage =
  | "food_matching"
  | "portion_estimation"
  | "nutrition_calculation"
  | "ai_recognition"
  | "usda_lookup"
  | "ai_fallback";

export type ResultStatus = "pass" | "fail" | "skipped" | "error";

export interface NutritionResult {
  calories_kcal:    number;
  protein_g:        number;
  carbs_g:          number;
  fat_g:            number;
  weight_g:         number;
  source:           string;
}

export interface NutritionError {
  calories_kcal:    number | null;
  protein_g:        number | null;
  carbs_g:          number | null;
  fat_g:            number | null;
  weight_g:         number | null;
}

export interface CaseResult {
  case_id:          string;
  status:           ResultStatus;
  pipeline_tier:    PipelineTier;
  actual?:          NutritionResult;
  reference?:       BenchmarkReference;
  error?:           NutritionError;
  absolute_error?:  NutritionError;
  pct_error?:       NutritionError;
  failure_stage?:   PipelineStage;
  failure_reason?:  string;
  notes:            string[];
}

export interface CategoryMetrics {
  category:         string;
  case_count:       number;
  evaluated_count:  number;
  skipped_count:    number;
  calorie_mae:      number | null;
  protein_mae:      number | null;
  carbs_mae:        number | null;
  fat_mae:          number | null;
  weight_mae:       number | null;
  calorie_pct_mae:  number | null;
}

export interface BenchmarkReport {
  run_at:           string;
  dataset_version:  string;
  total_cases:      number;
  unit_cases:       number;
  integration_cases: number;
  evaluated:        number;
  skipped:          number;
  errors:           number;
  overall: {
    calorie_mae:    number | null;
    protein_mae:    number | null;
    carbs_mae:      number | null;
    fat_mae:        number | null;
    weight_mae:     number | null;
    calorie_pct_mae: number | null;
  };
  by_category:      CategoryMetrics[];
  by_input_type: {
    text:  CategoryMetrics;
    image: CategoryMetrics;
  };
  case_results:     CaseResult[];
  limitations:      string[];
}
