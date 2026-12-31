import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

// This check can be removed, it is just for tutorial purposes
export const hasEnvVars =
  process.env.NEXT_PUBLIC_SUPABASE_URL &&
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/**
 * Return today's date as a YYYY-MM-DD string in the user's local timezone.
 *
 * `new Date().toISOString()` always returns UTC — in UTC+5:30 (IST) it shows
 * the previous calendar day until 5:30 AM. Use this function everywhere a
 * "today" date is needed on the client side.
 *
 * Server routes should never hard-code "today" themselves; they should read
 * the date from the client-supplied query param or request body.
 */
export function localDateString(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
