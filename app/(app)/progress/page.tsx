import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ProgressView } from "@/components/progress/progress-view";

export const metadata = { title: "Progress" };

async function ProgressContent() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) redirect("/auth/login");

  const userId = claims.claims.sub as string;
  const { data: profile } = await supabase
    .from("profiles").select("weight_kg").eq("id", userId).single();

  return <ProgressView currentWeight={profile?.weight_kg ?? null} />;
}

export default function ProgressPage() {
  return (
    <Suspense fallback={<div className="flex flex-1 items-center justify-center min-h-[60vh]"><div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>}>
      <ProgressContent />
    </Suspense>
  );
}
