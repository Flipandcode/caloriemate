import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getDashboardData } from "@/lib/services/dashboard";
import { DiaryView } from "@/components/diary/diary-view";
import { localDateString } from "@/lib/utils";

export const metadata = { title: "Food Diary" };

async function DiaryContent() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) redirect("/auth/login");

  const userId = claims.claims.sub as string;
  const today  = localDateString();
  const data   = await getDashboardData(supabase, userId, today!);

  return <DiaryView initialData={data} initialDate={today!} />;
}

export default function DiaryPage() {
  return (
    <Suspense fallback={<div className="flex flex-1 items-center justify-center min-h-[60vh]"><div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>}>
      <DiaryContent />
    </Suspense>
  );
}
