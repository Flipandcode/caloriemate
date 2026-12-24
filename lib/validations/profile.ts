import { z } from "zod";

export const activityLevelSchema = z.enum([
  "sedentary",
  "lightly_active",
  "moderately_active",
  "very_active",
  "extremely_active",
]);

export const fitnessGoalSchema = z.enum([
  "lose_weight",
  "gain_muscle",
  "maintain_weight",
]);

export const biologicalSexSchema = z.enum(["male", "female"]);
export const unitSystemSchema = z.enum(["metric", "imperial"]);

/** Onboarding step 1 — basic info */
export const onboardingStep1Schema = z.object({
  first_name: z
    .string()
    .min(1, "First name is required")
    .max(50, "First name must be 50 characters or fewer")
    .trim(),
  date_of_birth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be in YYYY-MM-DD format")
    .refine((val) => {
      const date = new Date(val);
      const now = new Date();
      const age = now.getFullYear() - date.getFullYear();
      return age >= 13 && age <= 120;
    }, "You must be at least 13 years old")
    .optional(),
  biological_sex: biologicalSexSchema.optional(),
  unit_system: unitSystemSchema.default("metric"),
});

/** Onboarding step 2 — body measurements */
export const onboardingStep2Schema = z
  .object({
    height_cm: z
      .number()
      .min(50, "Height must be at least 50 cm")
      .max(272, "Height must be 272 cm or less")
      .optional(),
    weight_kg: z
      .number()
      .min(20, "Weight must be at least 20 kg")
      .max(500, "Weight must be 500 kg or less")
      .optional(),
    target_weight_kg: z
      .number()
      .min(20, "Target weight must be at least 20 kg")
      .max(500, "Target weight must be 500 kg or less")
      .optional(),
  });

/** Onboarding step 3 — goals and activity */
export const onboardingStep3Schema = z.object({
  goal_type: fitnessGoalSchema,
  activity_level: activityLevelSchema,
});

/** Onboarding step 4 — dietary preferences */
export const onboardingStep4Schema = z.object({
  dietary_preferences: z.array(z.string()).default([]),
  allergies: z.array(z.string()).default([]),
  food_preferences: z.array(z.string()).default([]),
});

/** Full onboarding payload */
export const onboardingSchema = onboardingStep1Schema
  .merge(onboardingStep2Schema)
  .merge(onboardingStep3Schema)
  .merge(onboardingStep4Schema);

export type OnboardingStep1 = z.infer<typeof onboardingStep1Schema>;
export type OnboardingStep2 = z.infer<typeof onboardingStep2Schema>;
export type OnboardingStep3 = z.infer<typeof onboardingStep3Schema>;
export type OnboardingStep4 = z.infer<typeof onboardingStep4Schema>;
export type OnboardingData = z.infer<typeof onboardingSchema>;

/** Profile update (partial — user can update subsets) */
export const updateProfileSchema = z.object({
  first_name: z.string().min(1).max(50).trim().optional(),
  date_of_birth: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional()
    .nullable(),
  biological_sex: biologicalSexSchema.optional().nullable(),
  height_cm: z.number().min(50).max(272).optional().nullable(),
  weight_kg: z.number().min(20).max(500).optional().nullable(),
  unit_system: unitSystemSchema.optional(),
  dietary_preferences: z.array(z.string()).optional(),
  allergies: z.array(z.string()).optional(),
  food_preferences: z.array(z.string()).optional(),
});

export type UpdateProfileData = z.infer<typeof updateProfileSchema>;
