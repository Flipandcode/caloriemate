import { Suspense } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getProfile, getActiveFitnessGoal, getDailyTargets } from "@/lib/services/profile";
import { ProfileView } from "@/components/profile/profile-view";

export const metadata = { title: "Profile" };

async function ProfileContent() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) redirect("/auth/login");

  const userId = claims.claims.sub as string;
  const today  = new Date().toISOString().split("T")[0];

  const [profile, goal, targets] = await Promise.all([
    getProfile(supabase, userId),
    getActiveFitnessGoal(supabase, userId),
    getDailyTargets(supabase, userId, today!),
  ]);

  if (!profile) redirect("/onboarding");

  return <ProfileView profile={profile} goal={goal} targets={targets} />;
}

export default function ProfilePage() {
  return (
    <Suspense fallback={<div className="flex flex-1 items-center justify-center min-h-[60vh]"><div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>}>
      <ProfileContent />
    </Suspense>
  );
}
