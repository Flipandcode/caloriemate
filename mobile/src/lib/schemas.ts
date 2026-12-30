// Mirrors lib/validations/* in the web app. The server still validates everything.
import { z } from "zod";

const email = z.string().trim().toLowerCase().pipe(z.email("Please enter a valid email address"));
const password = z.string().min(8, "Password must be at least 8 characters").max(72, "Password must be 72 characters or fewer");

export const loginSchema = z.object({ email, password: z.string().min(1, "Password is required") });
export const emailSchema = z.object({ email });
const match = [
  (d: { password: string; confirm_password: string }) => d.password === d.confirm_password,
  { message: "Passwords do not match", path: ["confirm_password"] as string[] },
] as const;
export const signUpSchema = z.object({ email, password, confirm_password: z.string() }).refine(...match);
export const newPasswordSchema = z.object({ password, confirm_password: z.string() }).refine(...match);

const optionalNumber = (min: number, max: number, label: string) =>
  z
    .string()
    .refine((v) => {
      if (!v.trim()) return true;
      const n = Number(v.replace(",", "."));
      return n >= min && n <= max;
    }, `${label} must be between ${min} and ${max}`);

/** Form values are strings in the user's units; convert to metric before sending. */
export const onboardingSchema = (imperial: boolean) =>
  z.object({
    first_name: z.string().trim().min(1, "First name is required").max(50),
    date_of_birth: z.string().refine((v) => {
      if (!v) return true;
      const d = new Date(v);
      const age = new Date().getFullYear() - d.getFullYear();
      return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(d.getTime()) && age >= 13 && age <= 120;
    }, "Use YYYY-MM-DD; you must be at least 13"),
    height: optionalNumber(imperial ? 20 : 50, imperial ? 107 : 272, imperial ? "Height (inches)" : "Height (cm)"),
    weight: optionalNumber(imperial ? 45 : 20, imperial ? 1100 : 500, imperial ? "Weight (lb)" : "Weight (kg)"),
    target_weight: optionalNumber(imperial ? 45 : 20, imperial ? 1100 : 500, imperial ? "Target (lb)" : "Target (kg)"),
  });
