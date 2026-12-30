import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { log } from "@/lib/logger";
import { deleteMealItem } from "@/lib/services/meals";
import type { ApiResponse } from "@/types/api";

type Params = { params: Promise<{ id: string; itemId: string }> };

export async function DELETE(_req: Request, { params }: Params): Promise<NextResponse<ApiResponse<{ deleted: true }>>> {
  const { id, itemId } = await params;
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) return NextResponse.json({ data: null, error: { message: "Unauthorized" } }, { status: 401 });

  try {
    await deleteMealItem(supabase, claims.claims.sub as string, id, itemId);
    return NextResponse.json({ data: { deleted: true }, error: null });
  } catch (err: unknown) {
    log.error("delete__api_meals_[id]_items_[itemid_error", { error: err instanceof Error ? err.message : String(err) });
    return NextResponse.json({ data: null, error: { message: "Failed to delete item" } }, { status: 500 });
  }
}
