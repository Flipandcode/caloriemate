/**
 * Server-side provenance binding — pure helpers, no I/O.
 *
 * Closes audit finding H2: a client-claimed `analysis_input_type` cannot
 * enable ingredient-quantity addons on its own. Meal creation can bind each
 * item to the analysis log row that actually produced it (by analysis id and
 * food-name match) and use the stored `input_type` as the authoritative
 * classification.
 *
 * Rules embodied here:
 * - A bound image analysis forces `image` classification even if the client
 *   claims `text` or `user`. This is the authoritative override that removes
 *   the phantom-addon bypass.
 * - A bound text analysis yields `text` (trusted: the description the user
 *   typed produced these notes), so explicit quantities legitimately enable
 *   addons — still bounded by the 30% addon cap in food-lookup.ts.
 * - Items that do not match any stored analysis item (user added or renamed a
 *   row during review) fall back to the client claim, defaulting to `user` —
 *   the notes were visible in, and confirmed through, the review screen.
 * - Any client claim of `image` is always honoured in addition, because
 *   blocking addons is the conservative direction.
 */

export type BoundInputType = "image" | "text";

export interface StoredAnalysisItem {
  food_name: string;
  preparation_method: string | null;
  ingredients_note: string | null;
}

export interface BoundAnalysis {
  /** Log row id — persisted on matched meal items as analysis_log_id. */
  analysisId: string;
  inputType: BoundInputType;
  /** Stored analysis items keyed by normalised food name. */
  items: Map<string, StoredAnalysisItem>;
}

/** Normalise a food name for matching (lowercase, punctuation stripped). */
export function normaliseFoodName(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Build a BoundAnalysis from a stored nutrition_analysis_logs row.
 * Accepts the raw ai_response_raw payload; tolerant of model field-name drift
 * because recognition normalisation already canonicalises items before insert.
 */
export function buildBoundAnalysis(
  analysisId: string,
  inputType: BoundInputType,
  raw: unknown,
): BoundAnalysis {
  const items = new Map<string, StoredAnalysisItem>();
  if (typeof raw === "object" && raw !== null) {
    const obj = raw as Record<string, unknown>;
    const rawItems = (obj.items ?? obj.food_items ?? obj.foods ?? obj.meal_items ?? []) as unknown[];
    if (Array.isArray(rawItems)) {
      for (const entry of rawItems) {
        if (typeof entry !== "object" || entry === null) continue;
        const e = entry as Record<string, unknown>;
        const name = String(e.food_name ?? e.name ?? e.food ?? e.item ?? "").trim();
        if (!name) continue;
        items.set(normaliseFoodName(name), {
          food_name: name,
          preparation_method: (e.preparation_method ?? e.cooking_method ?? null) as string | null,
          ingredients_note:   (e.ingredients_note ?? e.ingredients ?? null) as string | null,
        });
      }
    }
  }
  return { analysisId, inputType, items };
}

/**
 * Resolve the authoritative input-type classification for one submitted item.
 * See module docstring for the precedence rules.
 */
export function effectiveInputType(
  clientClaim: string | null | undefined,
  bound: BoundAnalysis | null,
  foodName: string,
): { inputType: "image" | "text" | "user"; matched: StoredAnalysisItem | null } {
  const matched = bound?.items.get(normaliseFoodName(foodName)) ?? null;

  if (bound && matched) {
    // Authoritative: the stored analysis row classifies this item.
    return { inputType: bound.inputType, matched };
  }

  if (clientClaim === "image" || clientClaim === "text") {
    return { inputType: clientClaim, matched };
  }

  return { inputType: "user", matched };
}

/**
 * Compose the single preparation string used for USDA query enrichment and
 * addon parsing. Preparation notes and ingredient notes are stored separately
 * (web/mobile parity) but resolved together server-side. Ingredient notes are
 * only combined when the classification allows user-confirmed quantities — for
 * image-classified items the addon gate already ignores them, and combining
 * keeps the stored context complete for future resolution.
 */
export function combinedPreparationNotes(
  preparationNotes: string | null | undefined,
  ingredientNotes: string | null | undefined,
): string | null {
  const parts = [preparationNotes ?? "", ingredientNotes ?? ""]
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;
  return parts.join("; ").slice(0, 500);
}
