import { describe, it, expect } from "vitest";
import { calculateDailyTargets } from "./targets";

describe("calculateDailyTargets", () => {
  it("produces reasonable targets for a fully specified male", () => {
    const result = calculateDailyTargets({
      weight_kg:      80,
      height_cm:      178,
      date_of_birth:  "1990-01-01",
      biological_sex: "male",
      activity_level: "moderately_active",
      goal_type:      "maintain_weight",
    });
    expect(result.calories_kcal).toBeGreaterThan(2000);
    expect(result.calories_kcal).toBeLessThan(3200);
    expect(result.protein_g).toBeGreaterThan(100);
    expect(result.carbs_g).toBeGreaterThan(100);
    expect(result.fat_g).toBeGreaterThan(40);
  });

  it("applies 500 kcal deficit for weight loss", () => {
    const maintain = calculateDailyTargets({ weight_kg: 70, activity_level: "sedentary", goal_type: "maintain_weight" });
    const lose     = calculateDailyTargets({ weight_kg: 70, activity_level: "sedentary", goal_type: "lose_weight" });
    expect(maintain.calories_kcal - lose.calories_kcal).toBeCloseTo(500, 0);
  });

  it("applies 300 kcal surplus for muscle gain", () => {
    const maintain = calculateDailyTargets({ weight_kg: 70, activity_level: "sedentary", goal_type: "maintain_weight" });
    const gain     = calculateDailyTargets({ weight_kg: 70, activity_level: "sedentary", goal_type: "gain_muscle" });
    expect(gain.calories_kcal - maintain.calories_kcal).toBeCloseTo(300, 0);
  });

  it("never goes below 1200 kcal safety floor", () => {
    const result = calculateDailyTargets({ weight_kg: 30, activity_level: "sedentary", goal_type: "lose_weight" });
    expect(result.calories_kcal).toBeGreaterThanOrEqual(1200);
  });

  it("works with no body data (uses population average)", () => {
    const result = calculateDailyTargets({ activity_level: "sedentary", goal_type: "maintain_weight" });
    expect(result.calories_kcal).toBeGreaterThan(0);
    expect(result.protein_g).toBeGreaterThan(0);
  });

  it("sets higher protein for muscle gain goal", () => {
    const maintain = calculateDailyTargets({ weight_kg: 75, activity_level: "moderately_active", goal_type: "maintain_weight" });
    const gain     = calculateDailyTargets({ weight_kg: 75, activity_level: "moderately_active", goal_type: "gain_muscle" });
    expect(gain.protein_g).toBeGreaterThan(maintain.protein_g);
  });

  it("includes fiber and water targets", () => {
    const result = calculateDailyTargets({ weight_kg: 70, activity_level: "moderately_active", goal_type: "maintain_weight" });
    expect(result.fiber_g).toBeGreaterThan(0);
    expect(result.water_ml).toBeGreaterThanOrEqual(1500);
  });
});
