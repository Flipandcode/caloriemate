"use client";

import { useState, useEffect } from "react";
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, ReferenceLine, Cell,
} from "recharts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { TrendingDown, TrendingUp, Minus, Scale, Target, Flame } from "lucide-react";
import type { ProgressData } from "@/app/api/progress/route";

type Range = "7d" | "30d" | "90d";

interface ProgressViewProps { currentWeight: number | null; }

export function ProgressView({ currentWeight }: ProgressViewProps) {
  const [range, setRange]   = useState<Range>("7d");
  const [data, setData]     = useState<ProgressData | null>(null);
  const [loading, setLoading] = useState(true);
  const [weight, setWeight] = useState(currentWeight?.toString() ?? "");
  const [logMsg, setLogMsg] = useState("");

  const fetchData = async (r: Range) => {
    setLoading(true);
    try {
      const res  = await fetch(`/api/progress?range=${r}`);
      const json = await res.json() as { data: ProgressData | null };
      if (json.data) setData(json.data);
    } finally { setLoading(false); }
  };

  useEffect(() => { fetchData(range); }, [range]);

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
    return <div className="flex items-center justify-center min-h-[60vh]"><div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" /></div>;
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
          { icon: Flame,  label: "Avg calories", value: `${data.weeklyAvg.calories}`, unit: "kcal/day" },
          { icon: Target, label: "Days on target", value: `${data.daysOnTarget}`, unit: `of ${data.dailyCalories.length}` },
          { icon: Scale,  label: "Weight change", value: weightChange > 0 ? `+${weightChange.toFixed(1)}` : weightChange.toFixed(1), unit: "kg" },
        ].map(({ icon: Icon, label, value, unit }) => (
          <div key={label} className="rounded-xl border bg-card p-4 text-center">
            <Icon className="h-4 w-4 text-primary mx-auto mb-1" />
            <p className="text-lg font-bold">{value}</p>
            <p className="text-xs text-muted-foreground">{unit}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
          </div>
        ))}
      </div>

      {/* Calorie history chart */}
      <div className="rounded-xl border bg-card p-4 space-y-3">
        <h2 className="text-sm font-semibold">Daily calories</h2>
        <ResponsiveContainer width="100%" height={180}>
          <BarChart data={data.dailyCalories} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
            <XAxis dataKey="date" tick={{ fontSize: 10 }} tickFormatter={(v: string) => v.slice(5)} />
            <YAxis tick={{ fontSize: 10 }} />
            <Tooltip formatter={(v) => [`${v} kcal`, "Calories"]} />
            <ReferenceLine y={data.targetCalories} stroke="hsl(var(--primary))" strokeDasharray="4 4" label={{ value: "Target", position: "right", fontSize: 10 }} />
            <Bar dataKey="calories" radius={[4, 4, 0, 0]}>
              {data.dailyCalories.map((entry, i) => (
                <Cell key={i} fill={entry.calories <= entry.target * 1.05 ? "hsl(var(--primary))" : "hsl(var(--destructive))"} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Weight chart */}
      {weightData.length > 1 && (
        <div className="rounded-xl border bg-card p-4 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Weight</h2>
            {weightChange !== 0 && (
              <span className={`flex items-center gap-1 text-xs font-medium ${weightChange < 0 ? "text-green-600" : "text-amber-600"}`}>
                {weightChange < 0 ? <TrendingDown className="h-3.5 w-3.5" /> : <TrendingUp className="h-3.5 w-3.5" />}
                {Math.abs(weightChange).toFixed(1)}kg {weightChange < 0 ? "lost" : "gained"}
              </span>
            )}
          </div>
          <ResponsiveContainer width="100%" height={160}>
            <LineChart data={weightData} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="date" tick={{ fontSize: 10 }} />
              <YAxis tick={{ fontSize: 10 }} domain={["auto", "auto"]} />
              <Tooltip formatter={(v) => [`${v} kg`, "Weight"]} />
              <Line type="monotone" dataKey="weight" stroke="hsl(var(--primary))" strokeWidth={2} dot={{ r: 3 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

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
