import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { onboardingSchema } from "@/lib/validations/profile";
import { completeOnboarding } from "@/lib/services/profile";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: claims } = await supabase.auth.getClaims();

    if (!claims?.claims) {
      return NextResponse.json(
        { data: null, error: { message: "Unauthorized" } },
        { status: 401 },
      );
    }

    const userId = claims.claims.sub as string;
    const body: unknown = await request.json();

    const result = onboardingSchema.safeParse(body);
    if (!result.success) {
      return NextResponse.json(
        {
          data: null,
          error: {
            message: "Validation failed",
            code: "VALIDATION_ERROR",
            issues: result.error.issues,
          },
        },
        { status: 422 },
      );
    }

    await completeOnboarding(supabase, userId, result.data);

    return NextResponse.json({ data: { success: true }, error: null });
  } catch (err: unknown) {
    console.error("[POST /api/profile/onboarding]", err);
    return NextResponse.json(
      { data: null, error: { message: "Internal server error" } },
      { status: 500 },
    );
  }
}
