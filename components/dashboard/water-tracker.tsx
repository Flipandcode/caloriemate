"use client";

import { useState, useEffect, useRef } from "react";
import { Droplets, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { createClient } from "@/lib/supabase/client";

const QUICK_AMOUNTS = [150, 250, 350, 500];

interface WaterTrackerProps {
  consumed_ml: number;
  target_ml: number;
  date: string;
  onUpdate: (newTotal: number) => void;
}

export function WaterTracker({ consumed_ml, target_ml, date, onUpdate }: WaterTrackerProps) {
  const [loading, setLoading] = useState(false);
  // Cache user ID on mount — avoids a round-trip to auth on every tap
  const userIdRef = useRef<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    supabase.auth.getSession().then(({ data }) => {
      userIdRef.current = data.session?.user.id ?? null;
    });
  }, []);

  const pct = target_ml > 0 ? Math.min((consumed_ml / target_ml) * 100, 100) : 0;
  const glasses = Math.round(consumed_ml / 250);
  const targetGlasses = Math.round(target_ml / 250);

  const addWater = async (amount_ml: number) => {
    if (!userIdRef.current) return;
    setLoading(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.from("water_logs").insert({
        user_id:   userIdRef.current,
        amount_ml,
        logged_at: new Date().toISOString(),
      });
      if (!error) onUpdate(consumed_ml + amount_ml);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="rounded-xl border bg-card p-4 space-y-3">
      <div className="flex items-center gap-2">
        <Droplets className="h-4 w-4 text-blue-500" />
        <span className="text-sm font-medium">Water</span>
        <span className="ml-auto text-sm text-muted-foreground">
          {Math.round(consumed_ml)}ml / {Math.round(target_ml)}ml
        </span>
      </div>

      <div className="flex gap-1 flex-wrap">
        {Array.from({ length: Math.max(targetGlasses, 8) }).map((_, i) => (
          <div
            key={i}
            className={`h-5 w-3 rounded-sm transition-colors ${i < glasses ? "bg-blue-500" : "bg-muted"}`}
          />
        ))}
      </div>

      <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
        <div
          className="h-1.5 rounded-full bg-blue-500 transition-all duration-500"
          style={{ width: `${pct}%` }}
        />
      </div>

      <div className="flex gap-1.5 flex-wrap">
        {QUICK_AMOUNTS.map((ml) => (
          <Button
            key={ml}
            variant="outline"
            size="sm"
            className="h-7 text-xs px-2"
            disabled={loading}
            onClick={() => addWater(ml)}
          >
            <Plus className="h-3 w-3 mr-1" />
            {ml}ml
          </Button>
        ))}
      </div>
    </div>
  );
}
