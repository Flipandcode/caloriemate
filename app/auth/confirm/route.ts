import { createClient } from "@/lib/supabase/server";
import { type EmailOtpType } from "@supabase/supabase-js";
import { redirect } from "next/navigation";
import { type NextRequest } from "next/server";

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const token_hash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  // `next` is set by Supabase email flows; our Google OAuth sets `next` directly
  const next = searchParams.get("next") ?? searchParams.get("redirect_to") ?? "/dashboard";

  if (token_hash && type) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash });

    if (error) {
      redirect(`/auth/error?error=${encodeURIComponent(error.message)}`);
    }

    // Check whether the user has completed onboarding
    const { data: claims } = await supabase.auth.getClaims();
    if (claims?.claims) {
      const { data: profile } = await supabase
        .from("profiles")
        .select("onboarding_completed")
        .eq("id", claims.claims.sub)
        .single();

      if (!profile?.onboarding_completed) {
        redirect("/onboarding");
      }
    }

    redirect(next);
  }

  redirect(`/auth/error?error=${encodeURIComponent("Invalid or expired confirmation link")}`);
}
