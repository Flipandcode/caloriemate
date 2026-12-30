import { createServerClient } from "@supabase/ssr";
import { createClient as createSupabaseClient } from "@supabase/supabase-js";
import { cookies, headers } from "next/headers";

/**
 * Especially important if using Fluid compute: Don't put this client in a
 * global variable. Always create a new client within each function when using
 * it.
 *
 * Native mobile apps send the Supabase access token as a Bearer header
 * instead of cookies. This function detects that and returns a token-based
 * client so all existing API routes work for both web and mobile with no
 * changes to route handlers.
 */
export async function createClient() {
  // Native apps send the Supabase access token instead of cookies.
  const authorization = (await headers()).get("authorization");
  if (authorization?.startsWith("Bearer ")) {
    return createTokenClient(authorization.slice("Bearer ".length));
  }

  const cookieStore = await cookies();

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options),
            );
          } catch {
            // The `setAll` method was called from a Server Component.
            // This can be ignored if you have proxy refreshing user sessions.
          }
        },
      },
    },
  );
}

/** Same publishable key and RLS as the cookie client, acting as the token's user. */
function createTokenClient(token: string): ReturnType<typeof createServerClient> {
  const client = createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      global: { headers: { Authorization: `Bearer ${token}` } },
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
    },
  );

  // Routes call getClaims() with no argument; verify this request's token there.
  const getClaims = client.auth.getClaims.bind(client.auth);
  client.auth.getClaims = (jwt, options) => getClaims(jwt ?? token, options);

  return client as unknown as ReturnType<typeof createServerClient>;
}
