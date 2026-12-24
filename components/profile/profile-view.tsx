"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ACTIVITY_LEVEL_LABELS, FITNESS_GOAL_LABELS } from "@/lib/nutrition/targets";
import type { Profile, FitnessGoal_, DailyTargets, ActivityLevel, FitnessGoal } from "@/types/database";
import { LogOut, Save, KeyRound } from "lucide-react";

interface ProfileViewProps {
  profile: Profile;
  goal: FitnessGoal_ | null;
  targets: DailyTargets | null;
}

export function ProfileView({ profile, goal, targets }: ProfileViewProps) {
  const router  = useRouter();
  const [form, setForm] = useState({
    first_name:     profile.first_name ?? "",
    weight_kg:      profile.weight_kg?.toString() ?? "",
    height_cm:      profile.height_cm?.toString() ?? "",
    unit_system:    profile.unit_system ?? "metric",
  });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved]   = useState(false);
  const [error, setError]   = useState<string | null>(null);

  const save = async () => {
    setSaving(true); setError(null);
    try {
      const res = await fetch("/api/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          first_name: form.first_name || undefined,
          weight_kg:  form.weight_kg ? parseFloat(form.weight_kg) : undefined,
          height_cm:  form.height_cm ? parseFloat(form.height_cm) : undefined,
          unit_system: form.unit_system,
        }),
      });
      const json = await res.json() as { error: { message: string } | null };
      if (!res.ok || json.error) throw new Error(json.error?.message ?? "Failed to save");
      setSaved(true); setTimeout(() => setSaved(false), 2000);
      router.refresh();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Save failed");
    } finally { setSaving(false); }
  };

  const signOut = async () => {
    await createClient().auth.signOut();
    router.push("/");
  };

  return (
    <div className="p-4 md:p-6 max-w-lg mx-auto space-y-6">
      <h1 className="text-xl font-bold">Profile</h1>

      {/* Personal info */}
      <section className="rounded-xl border bg-card p-5 space-y-4">
        <h2 className="font-semibold text-sm text-muted-foreground uppercase tracking-wide">Personal</h2>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label>First name</Label>
            <Input value={form.first_name} onChange={(e) => setForm(f => ({ ...f, first_name: e.target.value }))} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Weight ({form.unit_system === "imperial" ? "lbs" : "kg"})</Label>
              <Input type="number" value={form.weight_kg} onChange={(e) => setForm(f => ({ ...f, weight_kg: e.target.value }))} placeholder="e.g. 70" />
            </div>
            <div className="space-y-1.5">
              <Label>Height (cm)</Label>
              <Input type="number" value={form.height_cm} onChange={(e) => setForm(f => ({ ...f, height_cm: e.target.value }))} placeholder="e.g. 170" />
            </div>
          </div>
          <div className="space-y-1.5">
            <Label>Units</Label>
            <Select value={form.unit_system} onValueChange={(v) => setForm(f => ({ ...f, unit_system: v as "metric" | "imperial" }))}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="metric">Metric (kg, cm)</SelectItem>
                <SelectItem value="imperial">Imperial (lbs, ft)</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>
      </section>

      {/* Goal */}
      {goal && (
        <section className="rounded-xl border bg-card p-5 space-y-3">
          <h2 className="font-semibold text-sm text-muted-foreground uppercase tracking-wide">Current goal</h2>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-muted-foreground">Goal</p>
              <p className="font-medium">{FITNESS_GOAL_LABELS[goal.goal_type as FitnessGoal]}</p>
            </div>
            <div>
              <p className="text-muted-foreground">Activity level</p>
              <p className="font-medium text-xs">{ACTIVITY_LEVEL_LABELS[goal.activity_level as ActivityLevel].split(" (")[0]}</p>
            </div>
          </div>
          <p className="text-xs text-muted-foreground">To change your goal, re-run onboarding from Settings.</p>
        </section>
      )}

      {/* Daily targets */}
      {targets && (
        <section className="rounded-xl border bg-card p-5 space-y-3">
          <h2 className="font-semibold text-sm text-muted-foreground uppercase tracking-wide">Daily targets</h2>
          <div className="grid grid-cols-2 gap-3 text-sm">
            {[
              { label: "Calories", value: `${Math.round(Number(targets.calories_kcal))} kcal` },
              { label: "Protein",  value: `${Math.round(Number(targets.protein_g))}g` },
              { label: "Carbs",    value: `${Math.round(Number(targets.carbs_g))}g` },
              { label: "Fat",      value: `${Math.round(Number(targets.fat_g))}g` },
            ].map(({ label, value }) => (
              <div key={label}>
                <p className="text-muted-foreground">{label}</p>
                <p className="font-medium">{value}</p>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">These are estimates based on your stats. They update automatically when you change your weight.</p>
        </section>
      )}

      {/* Save */}
      {error && <p className="text-sm text-destructive">{error}</p>}
      <Button className="w-full gap-2" onClick={save} disabled={saving}>
        <Save className="h-4 w-4" />
        {saving ? "Saving…" : saved ? "Saved!" : "Save changes"}
      </Button>

      {/* Account */}
      <section className="rounded-xl border bg-card p-5 space-y-2">
        <h2 className="font-semibold text-sm text-muted-foreground uppercase tracking-wide">Account</h2>
        <Link href="/auth/update-password">
          <Button variant="outline" className="w-full gap-2 justify-start">
            <KeyRound className="h-4 w-4" /> Change password
          </Button>
        </Link>
        <Button variant="outline" className="w-full gap-2 justify-start text-destructive hover:text-destructive" onClick={signOut}>
          <LogOut className="h-4 w-4" /> Sign out
        </Button>
      </section>
    </div>
  );
}
