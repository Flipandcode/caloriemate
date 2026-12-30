// Pure helpers (no React Native imports) so they can be unit tested with plain Node.
import type { ChatMessage, MealType, NewItem } from "./types.ts";

export const MEAL_TYPES: MealType[] = ["breakfast", "lunch", "dinner", "snack"];
export const MEAL_LABELS: Record<MealType, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  snack: "Snacks",
};

const pad = (n: number) => String(n).padStart(2, "0");

/** YYYY-MM-DD in the phone's time zone (toISOString would give the UTC day). */
export function localDate(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = date.split("-").map(Number);
  return localDate(new Date(y!, m! - 1, d! + days));
}

export function dateLabel(date: string, today: string = localDate()): string {
  if (date === today) return "Today";
  if (date === addDays(today, -1)) return "Yesterday";
  const [y, m, d] = date.split("-").map(Number);
  return new Date(y!, m! - 1, d!).toDateString().slice(0, 10);
}

/** UTC instants that bound a local calendar day. */
export function dayBounds(date: string): { from: string; to: string } {
  const [y, m, d] = date.split("-").map(Number);
  return {
    from: new Date(y!, m! - 1, d!).toISOString(),
    to: new Date(y!, m! - 1, d! + 1).toISOString(),
  };
}

export function mealForNow(hour: number = new Date().getHours()): MealType {
  if (hour < 11) return "breakfast";
  if (hour < 16) return "lunch";
  if (hour >= 19) return "dinner";
  return "snack";
}

export const kgToLb = (kg: number) => Math.round(kg * 2.20462 * 10) / 10;
export const lbToKg = (lb: number) => Math.round((lb / 2.20462) * 10) / 10;

/** Parses user-typed numbers, accepting a decimal comma. */
export function toNumber(text: string): number | undefined {
  const n = Number(text.trim().replace(",", "."));
  return text.trim() && Number.isFinite(n) ? n : undefined;
}

export interface FrequentFood extends NewItem {
  count: number;
}

/** `rows` must be newest first: the newest portion of each food is kept. */
export function frequentFoods(rows: (NewItem & { food_item_id?: string | null })[], limit = 20): FrequentFood[] {
  const byName = new Map<string, FrequentFood>();
  for (const row of rows) {
    const key = row.food_name.trim().toLowerCase();
    const found = byName.get(key);
    if (found) found.count += 1;
    else
      byName.set(key, {
        food_name: row.food_name,
        food_item_id: row.food_item_id ?? undefined,
        quantity_g: Number(row.quantity_g),
        count: 1,
      });
  }
  return [...byName.values()].sort((a, b) => b.count - a.count).slice(0, limit);
}

/** The chat API accepts at most 20 messages of at most 4000 characters. */
export function chatPayload(messages: ChatMessage[]): ChatMessage[] {
  const recent = messages.slice(-19);
  while (recent[0]?.role === "assistant") recent.shift();
  return recent.map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }));
}

export interface KeyValueStore {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
}

/** Splits long values: a Supabase session is larger than one SecureStore entry should be. */
export function chunkedStore(base: KeyValueStore, size = 1800): KeyValueStore {
  const count = async (key: string) => Number((await base.getItem(`${key}.n`)) ?? 0);
  const removeItem = async (key: string) => {
    const n = await count(key);
    await base.removeItem(`${key}.n`);
    for (let i = 0; i < n; i++) await base.removeItem(`${key}.${i}`);
  };
  return {
    removeItem,
    async getItem(key) {
      const n = await count(key);
      if (!n) return null;
      let value = "";
      for (let i = 0; i < n; i++) {
        const part = await base.getItem(`${key}.${i}`);
        if (part === null) return null;
        value += part;
      }
      return value;
    },
    async setItem(key, value) {
      await removeItem(key);
      const n = Math.ceil(value.length / size);
      for (let i = 0; i < n; i++) await base.setItem(`${key}.${i}`, value.slice(i * size, (i + 1) * size));
      await base.setItem(`${key}.n`, String(n));
    },
  };
}
