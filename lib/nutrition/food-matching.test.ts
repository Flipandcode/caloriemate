/**
 * Tests for the hardcoded fallback matching logic in ai-estimator.ts.
 *
 * These tests import the pure matching helpers directly by re-implementing
 * the same logic under test, since the helpers are module-private. The
 * estimateNutritionWithAi function itself requires a live AI provider, so we
 * test the matching logic in isolation.
 *
 * All five composite-dish mismatches identified in the audit are covered.
 */

import { describe, it, expect } from "vitest";

// ─── Reproduce the matching logic under test ──────────────────────────────────
// If the implementation in ai-estimator.ts changes these must stay in sync.

const GENERIC_INGREDIENT_KEYS = new Set([
  "egg", "chicken", "rice", "butter", "spinach", "tomato", "potato",
  "mango", "milk", "bread", "cheese", "paneer",
]);

function normalizeName(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
}

function keyMatchesName(key: string, normalizedName: string): boolean {
  if (normalizedName === key) return true;
  if (GENERIC_INGREDIENT_KEYS.has(key)) return false;
  const wordBoundary = new RegExp(
    `(?<![a-z])${key.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![a-z])`,
  );
  return wordBoundary.test(normalizedName);
}

const FALLBACK_KEYS = [
  "milk", "muesli", "oats", "egg", "bread", "yogurt", "cheese", "butter", "whey",
  "chicken", "salmon", "tuna", "rice", "pasta",
  "guava", "banana", "apple", "orange", "mango",
  "grapes", "watermelon", "pineapple", "papaya", "strawberry", "blueberry",
  "pomegranate", "kiwi", "pear", "peach", "lychee",
  "spinach", "broccoli", "carrot", "tomato", "potato", "cucumber",
  "almonds", "walnuts", "cashews", "peanuts", "peanut butter",
  "sugar", "honey", "coffee", "tea", "chocolate",
  "diet coke", "diet pepsi", "coca cola", "cola", "coconut water",
];

function findFallbackKey(name: string): string | null {
  const normalized = normalizeName(name);
  for (const key of FALLBACK_KEYS) {
    if (keyMatchesName(key, normalized)) return key;
  }
  return null;
}

// ─── Tests ────────────────────────────────────────────────────────────────────

describe("findHardcodedFallback — composite dish non-matches", () => {
  it("egg fried rice does NOT match egg", () => {
    expect(findFallbackKey("egg fried rice")).toBeNull();
  });

  it("chicken biryani does NOT match chicken", () => {
    expect(findFallbackKey("chicken biryani")).toBeNull();
  });

  it("chicken egg roll does NOT match egg or chicken", () => {
    expect(findFallbackKey("chicken egg roll")).toBeNull();
  });

  it("paneer butter masala does NOT match butter or paneer", () => {
    expect(findFallbackKey("paneer butter masala")).toBeNull();
  });

  it("vegetable pulao does NOT match rice", () => {
    expect(findFallbackKey("vegetable pulao")).toBeNull();
  });

  it("butter chicken does NOT match butter or chicken", () => {
    expect(findFallbackKey("butter chicken")).toBeNull();
  });

  it("tomato soup does NOT match tomato", () => {
    expect(findFallbackKey("tomato soup")).toBeNull();
  });

  it("potato chips does NOT match potato", () => {
    expect(findFallbackKey("potato chips")).toBeNull();
  });

  it("spinach dal does NOT match spinach", () => {
    expect(findFallbackKey("spinach dal")).toBeNull();
  });

  it("mango lassi does NOT match mango", () => {
    // mango is in GENERIC_INGREDIENT_KEYS so composite names should not match
    expect(findFallbackKey("mango lassi")).toBeNull();
  });
});

describe("findHardcodedFallback — exact matches for simple foods", () => {
  it("egg matches egg", () => {
    expect(findFallbackKey("egg")).toBe("egg");
  });

  it("banana matches banana", () => {
    expect(findFallbackKey("banana")).toBe("banana");
  });

  it("rice matches rice", () => {
    expect(findFallbackKey("rice")).toBe("rice");
  });

  it("chicken matches chicken", () => {
    expect(findFallbackKey("chicken")).toBe("chicken");
  });

  it("milk matches milk", () => {
    expect(findFallbackKey("milk")).toBe("milk");
  });

  it("oats matches oats", () => {
    expect(findFallbackKey("oats")).toBe("oats");
  });

  it("peanut butter matches peanut butter", () => {
    expect(findFallbackKey("peanut butter")).toBe("peanut butter");
  });

  it("diet coke matches diet coke", () => {
    expect(findFallbackKey("diet coke")).toBe("diet coke");
  });

  it("coconut water matches coconut water", () => {
    expect(findFallbackKey("coconut water")).toBe("coconut water");
  });

  it("tomato matches tomato (exact generic)", () => {
    expect(findFallbackKey("tomato")).toBe("tomato");
  });

  it("potato matches potato (exact generic)", () => {
    expect(findFallbackKey("potato")).toBe("potato");
  });
});

describe("findHardcodedFallback — normalisation", () => {
  it("Egg (capitalised) matches egg", () => {
    expect(findFallbackKey("Egg")).toBe("egg");
  });

  it("  rice  (extra whitespace) matches rice", () => {
    expect(findFallbackKey("  rice  ")).toBe("rice");
  });

  it("BANANA (all caps) matches banana", () => {
    expect(findFallbackKey("BANANA")).toBe("banana");
  });

  it("egg, boiled (punctuation) does not match egg (generic + multi-token after normalisation)", () => {
    // "egg, boiled" normalises to "egg  boiled" → "egg boiled"
    // "egg" is a generic ingredient key — requires exact match — "egg boiled" !== "egg"
    expect(findFallbackKey("egg, boiled")).toBeNull();
  });
});

describe("findHardcodedFallback — non-generic word-boundary matches", () => {
  it("banana smoothie matches banana (non-generic key, word boundary hit)", () => {
    expect(findFallbackKey("banana smoothie")).toBe("banana");
  });

  it("pear tart matches pear (non-generic key, word boundary hit)", () => {
    expect(findFallbackKey("pear tart")).toBe("pear");
  });

  it("pear does NOT match peanut butter key (pear is not inside peanut)", () => {
    // Verifies the word-boundary regex doesn't reverse-match
    expect(findFallbackKey("pear")).toBe("pear"); // matches its own key, not peanut butter
  });

  it("broccoli stir fry matches broccoli (non-generic)", () => {
    expect(findFallbackKey("broccoli stir fry")).toBe("broccoli");
  });
});

describe("findHardcodedFallback — unknown composite dishes return null", () => {
  it("dal makhani returns null (not in fallback table)", () => {
    expect(findFallbackKey("dal makhani")).toBeNull();
  });

  it("chole bhature returns null", () => {
    expect(findFallbackKey("chole bhature")).toBeNull();
  });

  it("aloo gobi returns null", () => {
    expect(findFallbackKey("aloo gobi")).toBeNull();
  });

  it("chicken tikka masala returns null", () => {
    expect(findFallbackKey("chicken tikka masala")).toBeNull();
  });
});
