import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppSidebar } from "@/components/layout/app-sidebar";
import { MobileNav } from "@/components/layout/mobile-nav";
import { ThemeSwitcher } from "@/components/theme-switcher";

async function ShellData() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) redirect("/auth/login");

  // Single query — only what the sidebar needs
  const { data: profile } = await supabase
    .from("profiles")
    .select("first_name, onboarding_completed")
    .eq("id", claims.claims.sub)
    .single();

  if (!profile?.onboarding_completed) redirect("/onboarding");

  return <AppSidebar firstName={profile.first_name} />;
}

function SidebarSkeleton() {
  return (
    <div className="flex h-full w-64 flex-col border-r bg-card">
      <div className="flex h-16 items-center border-b px-6">
        <span className="text-lg font-bold text-primary">CalorieMate</span>
      </div>
      <div className="flex-1 p-3 space-y-1">
        {[1,2,3,4,5].map((i) => (
          <div key={i} className="h-10 rounded-lg bg-muted/40 animate-pulse" />
        ))}
      </div>
    </div>
  );
}

export default function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-screen overflow-hidden bg-background">
      <div className="hidden md:flex md:flex-shrink-0">
        <Suspense fallback={<SidebarSkeleton />}>
          <ShellData />
        </Suspense>
      </div>

      <div className="flex flex-1 flex-col overflow-hidden">
        <header className="flex h-14 shrink-0 items-center justify-between border-b px-4 md:px-6">
          <span className="text-base font-bold text-primary md:hidden">CalorieMate</span>
          <div className="hidden md:block" />
          <ThemeSwitcher />
        </header>
        <main className="flex-1 overflow-y-auto pb-20 md:pb-0">
          {children}
        </main>
      </div>

      <MobileNav />
    </div>
  );
}
