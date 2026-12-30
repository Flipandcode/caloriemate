"use client";

import { useState, useEffect, useRef, useCallback, lazy, Suspense } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TrendingDown, TrendingUp, Scale, Target, Flame } from "lucide-react";
import type { ProgressData } from "@/app/api/progress/route";

// Lazy load Recharts — it's large and only needed on this page
const Charts = lazy(() => import("@/components/progress/progress-charts"));

type Range = "7d" | "30d" | "90d";

interface ProgressViewProps { currentWeight: number | null; }

export function ProgressView({ currentWeight }: ProgressViewProps) {
  const [range, setRange]   = useState<Range>("7d");
  const [data, setData]     = useState<ProgressData | null>(null);
  const [loading, setLoading] = useState(true);
  const [weight, setWeight] = useState(currentWeight?.toString() ?? "");
  const [logMsg, setLogMsg] = useState("");

  // Cache responses per range so switching back is instant
  const cache = useRef<Map<Range, ProgressData>>(new Map());

  const fetchData = useCallback(async (r: Range) => {
    const cached = cache.current.get(r);
    if (cached) { setData(cached); setLoading(false); return; }
    setLoading(true);
    try {
      const res  = await fetch(`/api/progress?range=${r}`);
      const json = await res.json() as { data: ProgressData | null };
      if (json.data) { cache.current.set(r, json.data); setData(json.data); }
    } finally { setLoading(false); }
  }, []);

  useEffect(() => { void fetchData(range); }, [range, fetchData]);

  const logWeight = async () => {
    const kg = parseFloat(weight);
    if (isNaN(kg) || kg <= 0) return;
    const res = await fetch("/api/weight", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ weight_kg: kg }),
    });
    if (res.ok) { setLogMsg("Weight logged!"); fetchData(range); setTimeout(() => setLogMsg(""), 3000); }
  };

  if (loading || !data) {
    return (
      <div className="flex items-center justify-center min-h-[60vh]">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  const weightData = data.weightLogs.map((w) => ({ date: w.logged_at.slice(5), weight: Number(w.weight_kg) }));
  const firstWeight = weightData[0]?.weight;
  const lastWeight  = weightData[weightData.length - 1]?.weight;
  const weightChange = firstWeight && lastWeight ? lastWeight - firstWeight : 0;

  return (
    <div className="p-4 md:p-6 max-w-2xl mx-auto space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-bold">Progress</h1>
        <div className="flex gap-1">
          {(["7d", "30d", "90d"] as Range[]).map((r) => (
            <Button key={r} size="sm" variant={range === r ? "default" : "outline"} className="h-7 text-xs px-2.5" onClick={() => setRange(r)}>
              {r}
            </Button>
          ))}
        </div>
      </div>

      {/* Stats row */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { icon: Flame,  label: "Avg calories",   value: `${data.weeklyAvg.calories}`, unit: "kcal/day" },
          { icon: Target, label: "Days on target",  value: `${data.daysOnTarget}`,       unit: `of ${data.dailyCalories.length}` },
          { icon: Scale,  label: "Weight change",   value: weightChange > 0 ? `+${weightChange.toFixed(1)}` : weightChange.toFixed(1), unit: "kg" },
        ].map(({ icon: Icon, label, value, unit }) => (
          <div key={label} className="rounded-xl border bg-card p-4 text-center">
            <Icon className="h-4 w-4 text-primary mx-auto mb-1" />
            <p className="text-lg font-bold">{value}</p>
            <p className="text-xs text-muted-foreground">{unit}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
          </div>
        ))}
      </div>

      {/* Charts — lazy loaded */}
      <Suspense fallback={
        <div className="space-y-4">
          {[180, 160].map((h) => (
            <div key={h} className="rounded-xl border bg-card p-4">
              <div className="h-4 w-32 bg-muted animate-pulse rounded mb-3" />
              <div className={`bg-muted animate-pulse rounded`} style={{ height: h }} />
            </div>
          ))}
        </div>
      }>
        <Charts data={data} weightData={weightData} weightChange={weightChange} />
      </Suspense>

      {/* Log weight */}
      <div className="rounded-xl border bg-card p-4 space-y-3">
        <h2 className="text-sm font-semibold">Log today&apos;s weight</h2>
        <div className="flex gap-2">
          <Input type="number" placeholder="e.g. 72.5" value={weight} onChange={(e) => setWeight(e.target.value)} className="flex-1" />
          <Button onClick={logWeight}>Log</Button>
        </div>
        {logMsg && <p className="text-sm text-green-600">{logMsg}</p>}
      </div>

      {/* Macro averages */}
      <div className="rounded-xl border bg-card p-4 space-y-3">
        <h2 className="text-sm font-semibold">Average macros ({range})</h2>
        <div className="grid grid-cols-3 gap-3 text-center">
          {[
            { label: "Protein", value: data.weeklyAvg.protein, color: "text-blue-600" },
            { label: "Carbs",   value: data.weeklyAvg.carbs,   color: "text-orange-600" },
            { label: "Fat",     value: data.weeklyAvg.fat,     color: "text-purple-600" },
          ].map(({ label, value, color }) => (
            <div key={label} className="rounded-lg bg-muted/40 p-3">
              <p className={`text-lg font-bold ${color}`}>{value}g</p>
              <p className="text-xs text-muted-foreground">{label}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
