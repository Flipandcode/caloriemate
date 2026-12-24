/**
 * Supabase admin client using the service role key.
 *
 * SERVER SIDE ONLY — never import this in client components or expose to
 * the browser. The service role key bypasses RLS; use it only where
 * explicitly required (e.g. creating a profile after sign-up when the
 * trigger is insufficient).
 *
 * Always create a new client per request — do not cache in a module-level
 * variable (Fluid compute / Vercel edge requirement).
 */

import { createClient as createSupabaseClient } from "@supabase/supabase-js";

export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    throw new Error(
      "Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY. " +
        "These must be set in .env.local for server-side admin operations.",
    );
  }

  return createSupabaseClient(url, serviceKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
