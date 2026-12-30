import AppShell from "@/components/layout/app-shell";

/**
 * Shared layout for all authenticated app routes.
 *
 * Putting dashboard, diary, progress, profile, and assistant under one route
 * group means Next.js keeps this layout mounted across navigations between
 * them. AppShell (and its Supabase auth+profile check) therefore runs once
 * per session rather than once per page navigation.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return <AppShell>{children}</AppShell>;
}
