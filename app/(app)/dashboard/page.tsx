import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getDashboardData } from "@/lib/services/dashboard";
import { DashboardView } from "@/components/dashboard/dashboard-view";
import { localDateString } from "@/lib/utils";

export const metadata = { title: "Dashboard" };

async function DashboardContent() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();

  if (!claims?.claims) redirect("/auth/login");

  const userId = claims.claims.sub as string;
  // localDateString uses the server's local clock. The DashboardView client
  // component will immediately re-fetch with the user's correct local date
  // once it mounts, so any server/client timezone mismatch is transient.
  const today  = localDateString();
  const data   = await getDashboardData(supabase, userId, today!);

  return <DashboardView initialData={data} initialDate={today!} />;
}

export default function DashboardPage() {
  return (
    <Suspense
      fallback={
        <div className="flex flex-1 items-center justify-center min-h-[60vh]">
          <div className="flex flex-col items-center gap-3 text-muted-foreground">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
            <p className="text-sm">Loading your dashboard…</p>
          </div>
        </div>
      }
    >
      <DashboardContent />
    </Suspense>
  );
}
