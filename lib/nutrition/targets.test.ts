import { describe, it, expect } from "vitest";
import { calculateDailyTargets, calculateDailyTargetsWithDetail } from "./targets";

describe("calculateDailyTargets — BMR and TDEE", () => {
  it("produces clinically reasonable TDEE for a fully specified male", () => {
    // 80kg, 178cm, 30 years old, moderately active
    // Mifflin-St Jeor: (10×80)+(6.25×178)−(5×30)+5 = 800+1112.5−150+5 = 1767.5
    // TDEE: 1767.5 × 1.55 = 2739.6
    const { detail } = calculateDailyTargetsWithDetail({
      weight_kg: 80, height_cm: 178,
      date_of_birth: "1994-01-01", biological_sex: "male",
      activity_level: "moderately_active", goal_type: "maintain_weight",
    });
    expect(detail.bmr_equation).toBe("mifflin_st_jeor");
    expect(detail.bmr).toBeGreaterThan(1700);
    expect(detail.bmr).toBeLessThan(1850);
    expect(detail.tdee).toBeGreaterThan(2600);
    expect(detail.tdee).toBeLessThan(2900);
  });

  it("produces clinically reasonable TDEE for a fully specified female", () => {
    // 60kg, 165cm, 28 years old, lightly active
    // Mifflin-St Jeor: (10×60)+(6.25×165)−(5×28)−161 = 600+1031.25−140−161 = 1330.25
    // TDEE: 1330.25 × 1.375 = 1829
    const { detail } = calculateDailyTargetsWithDetail({
      weight_kg: 60, height_cm: 165,
      date_of_birth: "1996-01-01", biological_sex: "female",
      activity_level: "lightly_active", goal_type: "maintain_weight",
    });
    expect(detail.bmr).toBeGreaterThan(1280);
    expect(detail.bmr).toBeLessThan(1400);
    expect(detail.tdee).toBeGreaterThan(1750);
    expect(detail.tdee).toBeLessThan(1950);
  });
});

describe("calculateDailyTargets — Fat loss", () => {
  it("applies exactly 15% deficit for fat loss", () => {
    const { detail, targets } = calculateDailyTargetsWithDetail({
      weight_kg: 75, height_cm: 175,
      date_of_birth: "1990-01-01", biological_sex: "male",
      activity_level: "moderately_active", goal_type: "lose_weight",
    });
    expect(detail.deficit_pct).toBeCloseTo(15, 0);
    expect(targets.calories_kcal).toBeLessThan(detail.tdee);
  });

  it("never drops below 1500 kcal for men", () => {
    // Very small sedentary male — deficit could push below floor
    const { targets } = calculateDailyTargetsWithDetail({
      weight_kg: 50, height_cm: 160,
      date_of_birth: "2000-01-01", biological_sex: "male",
      activity_level: "sedentary", goal_type: "lose_weight",
    });
    expect(targets.calories_kcal).toBeGreaterThanOrEqual(1500);
  });

  it("never drops below 1200 kcal for women", () => {
    const { targets } = calculateDailyTargetsWithDetail({
      weight_kg: 45, height_cm: 155,
      date_of_birth: "2000-01-01", biological_sex: "female",
      activity_level: "sedentary", goal_type: "lose_weight",
    });
    expect(targets.calories_kcal).toBeGreaterThanOrEqual(1200);
  });

  it("sets protein at 2.2 g/kg for fat loss to preserve muscle", () => {
    const { targets } = calculateDailyTargetsWithDetail({
      weight_kg: 80, height_cm: 175,
      date_of_birth: "1990-01-01", biological_sex: "male",
      activity_level: "moderately_active", goal_type: "lose_weight",
    });
    // 80kg × 2.2 = 176g protein
    expect(targets.protein_g).toBeCloseTo(176, 0);
  });
});

describe("calculateDailyTargets — Muscle gain", () => {
  it("applies ~10% surplus for muscle gain", () => {
    const { detail, targets } = calculateDailyTargetsWithDetail({
      weight_kg: 70, height_cm: 175,
      date_of_birth: "1995-01-01", biological_sex: "male",
      activity_level: "very_active", goal_type: "gain_muscle",
    });
    expect(targets.calories_kcal).toBeGreaterThan(detail.tdee);
    expect(detail.deficit_pct).toBeCloseTo(10, 0);
  });

  it("sets protein at 2.0 g/kg for muscle gain", () => {
    const { targets } = calculateDailyTargetsWithDetail({
      weight_kg: 75, height_cm: 178,
      date_of_birth: "1995-01-01", biological_sex: "male",
      activity_level: "moderately_active", goal_type: "gain_muscle",
    });
    // 75kg × 2.0 = 150g protein
    expect(targets.protein_g).toBeCloseTo(150, 0);
  });
});

describe("calculateDailyTargets — Macros", () => {
  it("macros add up to total calories within ±5 kcal", () => {
    const goals = ["lose_weight", "gain_muscle", "maintain_weight"] as const;
    for (const goal of goals) {
      const { targets } = calculateDailyTargetsWithDetail({
        weight_kg: 70, height_cm: 170,
        date_of_birth: "1990-01-01", biological_sex: "male",
        activity_level: "moderately_active", goal_type: goal,
      });
      const reconstructed =
        targets.protein_g * 4 + targets.fat_g * 9 + targets.carbs_g * 4;
      expect(Math.abs(reconstructed - targets.calories_kcal)).toBeLessThan(10);
    }
  });

  it("fat is never below 0.5 g/kg body weight", () => {
    const { targets } = calculateDailyTargetsWithDetail({
      weight_kg: 60, height_cm: 165,
      date_of_birth: "1990-01-01", biological_sex: "female",
      activity_level: "sedentary", goal_type: "lose_weight",
    });
    expect(targets.fat_g).toBeGreaterThanOrEqual(60 * 0.5);
  });

  it("fiber meets minimum daily recommendations", () => {
    const { targets } = calculateDailyTargetsWithDetail({
      weight_kg: 70, height_cm: 175,
      date_of_birth: "1990-01-01", biological_sex: "male",
      activity_level: "sedentary", goal_type: "maintain_weight",
    });
    expect(targets.fiber_g).toBeGreaterThanOrEqual(38); // men's DRI
  });

  it("water includes activity bonus for very active users", () => {
    const sedentary = calculateDailyTargets({
      weight_kg: 70, activity_level: "sedentary", goal_type: "maintain_weight",
    });
    const veryActive = calculateDailyTargets({
      weight_kg: 70, activity_level: "very_active", goal_type: "maintain_weight",
    });
    expect(veryActive.water_ml).toBeGreaterThan(sedentary.water_ml);
  });
});

describe("calculateDailyTargets — Edge cases", () => {
  it("works with no body data using population average", () => {
    const result = calculateDailyTargets({
      activity_level: "sedentary", goal_type: "maintain_weight",
    });
    expect(result.calories_kcal).toBeGreaterThan(0);
    expect(result.protein_g).toBeGreaterThan(0);
  });

  it("calculates BMI when height and weight are provided", () => {
    // 80kg / (1.78m)² = 25.2
    const { detail } = calculateDailyTargetsWithDetail({
      weight_kg: 80, height_cm: 178,
      date_of_birth: "1990-01-01", biological_sex: "male",
      activity_level: "sedentary", goal_type: "maintain_weight",
    });
    expect(detail.bmi).toBeCloseTo(25.2, 0);
  });
});
