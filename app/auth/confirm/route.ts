import { createClient } from "@/lib/supabase/server";
import { type EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { type NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);

  const token_hash = searchParams.get("token_hash");
  const type       = searchParams.get("type") as EmailOtpType | null;
  const code       = searchParams.get("code");
  const next       = searchParams.get("next") ?? searchParams.get("redirect_to") ?? "/dashboard";

  const supabase = await createClient();

  // ── PKCE flow (newer Supabase — sends `code`) ─────────────────────────────
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);

    if (error) {
      redirect(`/auth/error?error=${encodeURIComponent(error.message)}`);
    }

    redirect(await resolvePostAuthRedirect(supabase, next));
  }

  // ── OTP / magic-link flow (sends `token_hash` + `type`) ───────────────────
  if (token_hash && type) {
    const { error } = await supabase.auth.verifyOtp({ type, token_hash });

    if (error) {
      redirect(`/auth/error?error=${encodeURIComponent(error.message)}`);
    }

    redirect(await resolvePostAuthRedirect(supabase, next));
  }

  // ── Nothing matched ────────────────────────────────────────────────────────
  redirect(
    `/auth/error?error=${encodeURIComponent("Invalid or expired confirmation link")}`,
  );
}

/**
 * After successful auth, check whether onboarding is complete.
 * New users go to /onboarding; returning users go to `next`.
 */
async function resolvePostAuthRedirect(
  supabase: Awaited<ReturnType<typeof createClient>>,
  next: string,
): Promise<string> {
  try {
    const { data: claims } = await supabase.auth.getClaims();
    if (!claims?.claims) return next;

    const { data: profile } = await supabase
      .from("profiles")
      .select("onboarding_completed")
      .eq("id", claims.claims.sub)
      .single();

    if (!profile?.onboarding_completed) return "/onboarding";
  } catch {
    // Non-fatal — fall through to `next`
  }

  return next;
}
