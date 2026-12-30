// Same choices as the web onboarding wizard.
import type { ActivityLevel, Goal } from "./types";

export const DIETS = ["Vegetarian", "Vegan", "Jain", "Eggetarian", "Non-vegetarian", "Gluten-free", "Dairy-free", "Keto", "Low-carb"];
export const ALLERGIES = ["Nuts", "Dairy", "Gluten", "Shellfish", "Eggs", "Soy", "Fish", "Sesame"];
export const CUISINES = ["Indian", "South Indian", "North Indian", "Mediterranean", "Chinese", "Continental", "Street food", "Home-cooked"];

export const GOALS: { value: Goal; label: string }[] = [
  { value: "lose_weight", label: "Lose weight" },
  { value: "gain_muscle", label: "Gain muscle" },
  { value: "maintain_weight", label: "Maintain weight" },
];
export const ACTIVITY: { value: ActivityLevel; label: string }[] = [
  { value: "sedentary", label: "Sedentary" },
  { value: "lightly_active", label: "Light (1–3 days/week)" },
  { value: "moderately_active", label: "Moderate (3–5 days/week)" },
  { value: "very_active", label: "Very active (6–7 days/week)" },
  { value: "extremely_active", label: "Extremely active" },
];

export const asOptions = (values: string[]) => values.map((v) => ({ value: v, label: v }));
export const toggle = (list: string[], value: string) =>
  list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
