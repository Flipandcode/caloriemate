import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const BUCKET = "food-images";

/** Permanently deletes the signed-in user's account and all their data. */
export async function DELETE() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) {
    return NextResponse.json(
      { data: null, error: { message: "Unauthorized" } },
      { status: 401 },
    );
  }
  const userId = claims.claims.sub as string;

  try {
    const admin = createAdminClient();

    // Delete storage files — not covered by DB cascades
    const bucket = admin.storage.from(BUCKET);
    for (;;) {
      const { data: folders, error } = await bucket.list(userId, { limit: 100 });
      if (error) throw error;
      if (!folders?.length) break;
      const paths: string[] = [];
      for (const folder of folders) {
        const { data: files, error: listError } = await bucket.list(
          `${userId}/${folder.name}`,
          { limit: 1000 },
        );
        if (listError) throw listError;
        if (files?.length) {
          paths.push(...files.map((f) => `${userId}/${folder.name}/${f.name}`));
        } else {
          paths.push(`${userId}/${folder.name}`);
        }
      }
      const { data: removed, error: removeError } = await bucket.remove(paths);
      if (removeError) throw removeError;
      if (!removed?.length) break;
    }

    // Delete private user-created foods
    const { error: foodError } = await admin
      .from("food_items")
      .delete()
      .eq("created_by", userId)
      .eq("is_public", false);
    if (foodError) throw foodError;

    // Delete the auth user — profile, meals, logs, targets cascade
    const { error } = await admin.auth.admin.deleteUser(userId);
    if (error) throw error;

    return NextResponse.json({ data: { deleted: true }, error: null });
  } catch (error) {
    console.error("[DELETE /api/account]", error);
    return NextResponse.json(
      { data: null, error: { message: "Could not delete the account" } },
      { status: 500 },
    );
  }
}
