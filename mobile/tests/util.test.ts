import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays, chatPayload, chunkedStore, dateLabel, dayBounds, frequentFoods, kgToLb, lbToKg, localDate, mealForNow, toNumber } from "../src/lib/util.ts";

test("local date uses the device time zone, not UTC", () => {
  assert.equal(localDate(new Date(2026, 11, 29, 0, 30)), "2026-12-29");
});
test("date arithmetic crosses months and years", () => {
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
  assert.equal(addDays("2027-03-01", -1), "2027-02-28");
  assert.equal(dateLabel("2026-12-27", "2026-12-28"), "Yesterday");
});
test("day bounds span one local day", () => {
  const { from, to } = dayBounds("2026-12-28");
  assert.equal(Date.parse(to) - Date.parse(from), 86_400_000);
  assert.equal(localDate(new Date(from)), "2026-12-28");
});
test("meal type follows the hour", () => {
  assert.deepEqual([8, 13, 17, 21].map(mealForNow), ["breakfast", "lunch", "snack", "dinner"]);
});
test("number input and units", () => {
  assert.equal(toNumber("72,5"), 72.5);
  assert.equal(toNumber(""), undefined);
  assert.equal(toNumber("abc"), undefined);
  assert.equal(lbToKg(kgToLb(70)), 70);
});
test("frequent foods are grouped and keep the newest portion", () => {
  const out = frequentFoods([
    { food_name: "Roti", quantity_g: 80, food_item_id: null },
    { food_name: "Dal", quantity_g: 200 },
    { food_name: "roti ", quantity_g: 40 },
  ]);
  assert.deepEqual(out.map((f) => [f.food_name, f.quantity_g, f.count]), [["Roti", 80, 2], ["Dal", 200, 1]]);
  assert.equal(out[0]!.food_item_id, undefined);
});
test("chat history respects the API limits", () => {
  const long = Array.from({ length: 41 }, (_, i) => ({ role: i % 2 ? "assistant" as const : "user" as const, content: "x".repeat(5000) }));
  const out = chatPayload(long);
  assert.ok(out.length <= 20);
  assert.equal(out[0]!.role, "user");
  assert.equal(out.at(-1)!.role, "user");
  assert.equal(out[0]!.content.length, 4000);
});
test("chunked storage round-trips, overwrites and removes", async () => {
  const map = new Map<string, string>();
  const store = chunkedStore({
    getItem: async (k) => map.get(k) ?? null,
    setItem: async (k, v) => { assert.ok(v.length <= 10); map.set(k, v); },
    removeItem: async (k) => { map.delete(k); },
  }, 10);
  await store.setItem("s", "a".repeat(35));
  assert.equal(await store.getItem("s"), "a".repeat(35));
  await store.setItem("s", "short");
  assert.equal(await store.getItem("s"), "short");
  assert.equal(map.size, 2);
  await store.removeItem("s");
  assert.equal(map.size, 0);
});
