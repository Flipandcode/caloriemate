import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getDashboardData } from "@/lib/services/dashboard";
import type { ApiResponse } from "@/types/api";
import type { DashboardData } from "@/lib/services/dashboard";

export async function GET(request: Request): Promise<NextResponse<ApiResponse<DashboardData>>> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();

  if (!claims?.claims) {
    return NextResponse.json(
      { data: null, error: { message: "Unauthorized" } },
      { status: 401 },
    );
  }

  const userId = claims.claims.sub as string;
  const { searchParams } = new URL(request.url);
  const date = searchParams.get("date") ?? new Date().toISOString().split("T")[0];

  // Basic date format validation
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json(
      { data: null, error: { message: "Invalid date format. Use YYYY-MM-DD." } },
      { status: 400 },
    );
  }

  try {
    const data = await getDashboardData(supabase, userId, date);
    return NextResponse.json({ data, error: null });
  } catch (err: unknown) {
    console.error("[GET /api/dashboard]", err);
    return NextResponse.json(
      { data: null, error: { message: "Failed to load dashboard" } },
      { status: 500 },
    );
  }
}
