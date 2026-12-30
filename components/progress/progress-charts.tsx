"use client";

// This component is lazy-loaded — Recharts only downloads when the user visits /progress
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, ReferenceLine, Cell,
} from "recharts";
import { TrendingDown, TrendingUp } from "lucide-react";
import type { ProgressData } from "@/app/api/progress/route";

interface Props {
  data: ProgressData;
  weightData: Array<{ date: string; weight: number }>;
  weightChange: number;
}

export default function ProgressCharts({ data, weightData, weightChange }: Props) {
  return (
    <>
      {/* Calorie history */}
      <div className="rounded-xl border bg-card p-4 space-y-3">
        <h2 className="text-sm font-semibold">Daily calories</h2>
        <ResponsiveContainer width="100%" height={180}>
          <BarChart data={data.dailyCalories} margin={{ top: 4, right: 4, left: -20, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
            <XAxis dataKey="date" tick={{ fontSize: 10 }} tickFormatter={(v: string) => v.slice(5)} />
            <YAxis tick={{ fontSize: 10 }} />
            <Tooltip formatter={(v) => [`${v} kcal`, "Calories"]} />
            <ReferenceLine
              y={data.targetCalories}
              stroke="hsl(var(--primary))"
              strokeDasharray="4 4"
              label={{ value: "Target", position: "right", fontSize: 10 }}
            />
            <Bar dataKey="calories" radius={[4, 4, 0, 0]}>
              {data.dailyCalories.map((entry, i) => (
                <Cell
                  key={i}
                  fill={entry.calories <= entry.target * 1.05
                    ? "hsl(var(--primary))"
                    : "hsl(var(--destructive))"}
                />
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
                {weightChange < 0
                  ? <TrendingDown className="h-3.5 w-3.5" />
                  : <TrendingUp className="h-3.5 w-3.5" />}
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
              <Line
                type="monotone"
                dataKey="weight"
                stroke="hsl(var(--primary))"
                strokeWidth={2}
                dot={{ r: 3 }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}
    </>
  );
}
