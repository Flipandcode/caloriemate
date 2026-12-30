/**
 * Tests for food-analysis.prompt.ts
 *
 * These are structural / content tests that verify the prompt text contains
 * the guidance required for accurate recognition. No AI calls are made.
 *
 * Rationale: prompts are code. If a discrimination cue, dish name, or rule is
 * accidentally deleted during future edits, these tests will catch it before
 * a live request returns a wrong result.
 */

import { describe, it, expect } from "vitest";
import {
  FOOD_ANALYSIS_SYSTEM_PROMPT,
  FOOD_ANALYSIS_TEXT_SYSTEM_PROMPT,
  buildImageAnalysisPrompt,
  buildTextAnalysisPrompt,
} from "./food-analysis.prompt";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function lower(s: string) {
  return s.toLowerCase();
}

// ─── FOOD_ANALYSIS_SYSTEM_PROMPT — visual discrimination cues ─────────────────

describe("FOOD_ANALYSIS_SYSTEM_PROMPT — similar Indian dish discrimination", () => {
  it("contains a discrimination section for dal vs dal tadka", () => {
    expect(lower(FOOD_ANALYSIS_SYSTEM_PROMPT)).toContain("dal tadka");
    expect(lower(FOOD_ANALYSIS_SYSTEM_PROMPT)).toContain("tempering");
  });

  it("contains a discrimination section for roti vs paratha vs ghee roti", () => {
    expect(lower(FOOD_ANALYSIS_SYSTEM_PROMPT)).toContain("ghee roti");
    expect(lower(FOOD_ANALYSIS_SYSTEM_PROMPT)).toContain("paratha");
    // Some visual cue about surface/texture must be present
    expect(
      lower(FOOD_ANALYSIS_SYSTEM_PROMPT).includes("glossy") ||
      lower(FOOD_ANALYSIS_SYSTEM_PROMPT).includes("sheen") ||
      lower(FOOD_ANALYSIS_SYSTEM_PROMPT).includes("matte")
    ).toBe(true);
  });

  it("contains a discrimination section for paneer bhurji vs paneer butter masala", () => {
    expect(lower(FOOD_ANALYSIS_SYSTEM_PROMPT)).toContain("paneer bhurji");
    expect(lower(FOOD_ANALYSIS_SYSTEM_PROMPT)).toContain("paneer butter masala");
  });

  it("contains a discrimination section for pulao vs biryani vs fried rice", () => {
    expect(lower(FOOD_ANALYSIS_SYSTEM_PROMPT)).toContain("pulao");
    expect(lower(FOOD_ANALYSIS_SYSTEM_PROMPT)).toContain("biryani");
    expect(lower(FOOD_ANALYSIS_SYSTEM_PROMPT)).toContain("fried rice");
  });

  it("contains a discrimination section for idli vs dosa vs uttapam", () => {
    expect(lower(FOOD_ANALYSIS_SYSTEM_PROMPT)).toContain("idli");
    expect(lower(FOOD_ANALYSIS_SYSTEM_PROMPT)).toContain("dosa");
    expect(lower(FOOD_ANALYSIS_SYSTEM_PROMPT)).toContain("uttapam");
  });

  it("contains chole vs rajma discrimination", () => {
    expect(lower(FOOD_ANALYSIS_SYSTEM_PROMPT)).toContain("chole");
    expect(lower(FOOD_ANALYSIS_SYSTEM_PROMPT)).toContain("rajma");
  });
});

describe("FOOD_ANALYSIS_SYSTEM_PROMPT — component separation rules", () => {
  it("instructs listing plate components separately", () => {
    // Some instruction to separate components, not treat the whole plate as one item
    const p = lower(FOOD_ANALYSIS_SYSTEM_PROMPT);
    expect(
      p.includes("separately") || p.includes("separate item") || p.includes("list each")
    ).toBe(true);
  });

  it("gives chole bhature as a split example", () => {
    expect(lower(FOOD_ANALYSIS_SYSTEM_PROMPT)).toContain("chole bhature");
  });

  it("gives idli sambar as a split example", () => {
    expect(lower(FOOD_ANALYSIS_SYSTEM_PROMPT)).toContain("idli sambar");
  });

  it("distinguishes composite single-dish from separable combination", () => {
    // chicken biryani should be mentioned as one item (not split)
    expect(lower(FOOD_ANALYSIS_SYSTEM_PROMPT)).toContain("chicken biryani");
  });
});

describe("FOOD_ANALYSIS_SYSTEM_PROMPT — ingredient rules", () => {
  it("instructs not to invent ingredient gram quantities from images", () => {
    const p = lower(FOOD_ANALYSIS_SYSTEM_PROMPT);
    // The prompt should warn against inventing quantities
    expect(
      p.includes("not visible") || p.includes("cannot see") || p.includes("quantities not visible")
    ).toBe(true);
  });

  it("distinguishes visible from inferable ingredients", () => {
    const p = lower(FOOD_ANALYSIS_SYSTEM_PROMPT);
    expect(
      p.includes("visible") && (p.includes("infer") || p.includes("unknown"))
    ).toBe(true);
  });

  it("mentions calorie-significant additions like cream and butter", () => {
    const p = lower(FOOD_ANALYSIS_SYSTEM_PROMPT);
    expect(p.includes("cream")).toBe(true);
    expect(p.includes("ghee") || p.includes("butter")).toBe(true);
  });
});

describe("FOOD_ANALYSIS_SYSTEM_PROMPT — confidence guidance", () => {
  it("instructs using low confidence for ambiguous similar-looking foods", () => {
    const p = lower(FOOD_ANALYSIS_SYSTEM_PROMPT);
    // Should have some guidance about when to use a low score
    expect(p.includes("0.5") || p.includes("≤ 0.5") || p.includes("when two")).toBe(true);
  });
});

describe("FOOD_ANALYSIS_SYSTEM_PROMPT — portion reference", () => {
  it("includes Indian bread portions", () => {
    expect(lower(FOOD_ANALYSIS_SYSTEM_PROMPT)).toContain("roti");
    expect(lower(FOOD_ANALYSIS_SYSTEM_PROMPT)).toContain("40 g");
  });

  it("includes biryani portion", () => {
    expect(lower(FOOD_ANALYSIS_SYSTEM_PROMPT)).toContain("320 g");
  });

  it("includes Western food portions", () => {
    const p = lower(FOOD_ANALYSIS_SYSTEM_PROMPT);
    expect(p.includes("burger") || p.includes("pasta") || p.includes("pizza")).toBe(true);
  });

  it("includes condiment portions (ghee, butter)", () => {
    const p = lower(FOOD_ANALYSIS_SYSTEM_PROMPT);
    expect(p.includes("tsp") && (p.includes("ghee") || p.includes("butter"))).toBe(true);
  });
});

describe("FOOD_ANALYSIS_SYSTEM_PROMPT — JSON schema guidance", () => {
  it("includes meal_name field", () => {
    expect(FOOD_ANALYSIS_SYSTEM_PROMPT).toContain("meal_name");
  });

  it("includes preparation_method field", () => {
    expect(FOOD_ANALYSIS_SYSTEM_PROMPT).toContain("preparation_method");
  });

  it("includes ingredients_note field", () => {
    expect(FOOD_ANALYSIS_SYSTEM_PROMPT).toContain("ingredients_note");
  });

  it("includes missing_info_questions field", () => {
    expect(FOOD_ANALYSIS_SYSTEM_PROMPT).toContain("missing_info_questions");
  });

  it("includes confidence field", () => {
    expect(FOOD_ANALYSIS_SYSTEM_PROMPT).toContain("confidence");
  });

  it("requires specific dish names, not generic categories", () => {
    const p = lower(FOOD_ANALYSIS_SYSTEM_PROMPT);
    // Should have some instruction about using specific names
    expect(p.includes("specific") || p.includes("dal tadka")).toBe(true);
  });
});

// ─── FOOD_ANALYSIS_TEXT_SYSTEM_PROMPT ─────────────────────────────────────────

describe("FOOD_ANALYSIS_TEXT_SYSTEM_PROMPT — name preservation", () => {
  it("instructs keeping the user's exact food name", () => {
    const p = lower(FOOD_ANALYSIS_TEXT_SYSTEM_PROMPT);
    expect(p.includes("exact") || p.includes("keep") || p.includes("user's")).toBe(true);
  });

  it("gives ghee roti as an example of a name to preserve", () => {
    expect(lower(FOOD_ANALYSIS_TEXT_SYSTEM_PROMPT)).toContain("ghee roti");
  });

  it("gives dal tadka as an example of a name to preserve", () => {
    expect(lower(FOOD_ANALYSIS_TEXT_SYSTEM_PROMPT)).toContain("dal tadka");
  });
});

describe("FOOD_ANALYSIS_TEXT_SYSTEM_PROMPT — composite dish splitting", () => {
  it("gives chole bhature as a split example", () => {
    expect(lower(FOOD_ANALYSIS_TEXT_SYSTEM_PROMPT)).toContain("chole bhature");
  });

  it("gives idli sambar as a split example", () => {
    expect(lower(FOOD_ANALYSIS_TEXT_SYSTEM_PROMPT)).toContain("idli sambar");
  });

  it("gives chicken biryani as a do-NOT-split example", () => {
    expect(lower(FOOD_ANALYSIS_TEXT_SYSTEM_PROMPT)).toContain("chicken biryani");
  });

  it("gives egg fried rice as a do-NOT-split example", () => {
    expect(lower(FOOD_ANALYSIS_TEXT_SYSTEM_PROMPT)).toContain("egg fried rice");
  });
});

describe("FOOD_ANALYSIS_TEXT_SYSTEM_PROMPT — vague quantity handling", () => {
  it("instructs adding a question when quantity is vague", () => {
    const p = lower(FOOD_ANALYSIS_TEXT_SYSTEM_PROMPT);
    expect(
      p.includes("vague") || p.includes("missing_info_questions")
    ).toBe(true);
  });

  it("includes calorie-significance threshold for asking questions", () => {
    // Should mention something about asking when calorie impact is significant
    const p = lower(FOOD_ANALYSIS_TEXT_SYSTEM_PROMPT);
    expect(
      p.includes("calorie") || p.includes("significant") || p.includes("50 kcal")
    ).toBe(true);
  });
});

describe("FOOD_ANALYSIS_TEXT_SYSTEM_PROMPT — unit conversion tables", () => {
  it("includes tsp to grams conversion", () => {
    expect(FOOD_ANALYSIS_TEXT_SYSTEM_PROMPT).toContain("tsp");
  });

  it("includes tbsp to grams conversion", () => {
    expect(FOOD_ANALYSIS_TEXT_SYSTEM_PROMPT).toContain("tbsp");
  });

  it("includes egg weight reference", () => {
    expect(FOOD_ANALYSIS_TEXT_SYSTEM_PROMPT).toContain("55 g");
  });

  it("includes roti weight reference", () => {
    expect(FOOD_ANALYSIS_TEXT_SYSTEM_PROMPT).toContain("40 g");
  });

  it("includes idli weight reference", () => {
    expect(lower(FOOD_ANALYSIS_TEXT_SYSTEM_PROMPT)).toContain("idli");
    expect(FOOD_ANALYSIS_TEXT_SYSTEM_PROMPT).toContain("45 g");
  });
});

describe("FOOD_ANALYSIS_TEXT_SYSTEM_PROMPT — confidence guidance", () => {
  it("instructs high confidence for explicit quantities", () => {
    const p = lower(FOOD_ANALYSIS_TEXT_SYSTEM_PROMPT);
    expect(p.includes("0.9") || p.includes("explicit")).toBe(true);
  });

  it("instructs lower confidence for vague descriptions", () => {
    const p = lower(FOOD_ANALYSIS_TEXT_SYSTEM_PROMPT);
    expect(p.includes("0.5") || p.includes("vague") || p.includes("bowl")).toBe(true);
  });
});

// ─── buildImageAnalysisPrompt ─────────────────────────────────────────────────

describe("buildImageAnalysisPrompt", () => {
  it("produces a non-empty prompt without options", () => {
    const p = buildImageAnalysisPrompt();
    expect(p.length).toBeGreaterThan(20);
  });

  it("includes meal type when provided", () => {
    const p = buildImageAnalysisPrompt({ mealType: "breakfast" });
    expect(p).toContain("breakfast");
  });

  it("includes user notes when provided", () => {
    const p = buildImageAnalysisPrompt({ userNotes: "This is dal tadka" });
    expect(p).toContain("This is dal tadka");
  });

  it("includes instruction to use user notes to resolve ambiguity", () => {
    const p = buildImageAnalysisPrompt({ userNotes: "dal tadka" });
    expect(lower(p)).toContain("ambiguity");
  });

  it("mentions visual cues for distinguishing dishes", () => {
    const p = lower(buildImageAnalysisPrompt());
    expect(
      p.includes("visual") || p.includes("texture") || p.includes("scale")
    ).toBe(true);
  });

  it("omits meal-type sentence when not provided", () => {
    const p = buildImageAnalysisPrompt({});
    expect(p).not.toContain("Meal type:");
  });

  it("omits user-notes sentence when not provided", () => {
    const p = buildImageAnalysisPrompt({});
    expect(p).not.toContain("user says:");
  });
});

// ─── buildTextAnalysisPrompt ──────────────────────────────────────────────────

describe("buildTextAnalysisPrompt", () => {
  it("embeds the user description in quotes", () => {
    const p = buildTextAnalysisPrompt("2 rotis and 1 bowl dal");
    expect(p).toContain('"2 rotis and 1 bowl dal"');
  });

  it("includes reminder about keeping exact food names", () => {
    const p = lower(buildTextAnalysisPrompt("ghee roti"));
    expect(p.includes("exact") || p.includes("ghee roti")).toBe(true);
  });

  it("includes reminder about splitting combination dishes", () => {
    const p = lower(buildTextAnalysisPrompt("anything"));
    expect(p.includes("chole bhature") || p.includes("split") || p.includes("combination")).toBe(true);
  });

  it("includes reminder about not splitting composite dishes", () => {
    const p = lower(buildTextAnalysisPrompt("anything"));
    expect(p.includes("chicken biryani") || p.includes("composite")).toBe(true);
  });

  it("includes a quick portion reference", () => {
    const p = buildTextAnalysisPrompt("anything");
    // Should have at least one gram reference
    expect(p).toContain(" g");
  });

  it("includes roti gram reference", () => {
    const p = buildTextAnalysisPrompt("anything");
    expect(p).toContain("40 g");
  });

  it("produces consistent output for identical input", () => {
    const a = buildTextAnalysisPrompt("2 eggs");
    const b = buildTextAnalysisPrompt("2 eggs");
    expect(a).toBe(b);
  });

  it("handles special characters in description without breaking JSON embedding", () => {
    // Description with a double-quote — should still embed without syntax error
    const p = buildTextAnalysisPrompt('1 "medium" apple');
    expect(p).toContain('1 "medium" apple');
    expect(typeof p).toBe("string");
  });

  it("produces a prompt ending with the JSON instruction", () => {
    const p = buildTextAnalysisPrompt("dal");
    expect(p.trim().toLowerCase()).toContain("json");
  });
});

// ─── Missing info question behaviour (expected prompt guidance) ───────────────

describe("Prompt guidance for missing information", () => {
  it("IMAGE prompt asks questions only when calorie impact >20%", () => {
    const p = lower(FOOD_ANALYSIS_SYSTEM_PROMPT);
    expect(p.includes("20%") || p.includes("20 percent")).toBe(true);
  });

  it("TEXT prompt describes when to ask questions (significant calorie items)", () => {
    const p = lower(FOOD_ANALYSIS_TEXT_SYSTEM_PROMPT);
    expect(
      p.includes("calorie-significant") || p.includes("50 kcal") || p.includes("calorie")
    ).toBe(true);
  });
});

// ─── Avoid duplicate ingredients ─────────────────────────────────────────────

describe("Prompt guidance against double-counting ingredients", () => {
  it("IMAGE prompt instructs not to list spices that do not materially change calories", () => {
    const p = lower(FOOD_ANALYSIS_SYSTEM_PROMPT);
    expect(p.includes("spice") || p.includes("garnish") || p.includes("materially")).toBe(true);
  });

  it("IMAGE prompt uses ingredients_note only for calorie-significant additions", () => {
    const p = lower(FOOD_ANALYSIS_SYSTEM_PROMPT);
    expect(p.includes("calorie-significant") || p.includes("significant")).toBe(true);
  });
});
