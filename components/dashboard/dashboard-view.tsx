"use client";

import { useState, useCallback, useRef, lazy, Suspense } from "react";
import { CalorieRing } from "@/components/dashboard/calorie-ring";
import { MacroBar } from "@/components/dashboard/macro-bar";
import { MealSection } from "@/components/dashboard/meal-section";
import { WaterTracker } from "@/components/dashboard/water-tracker";
import { DateNavigator } from "@/components/dashboard/date-navigator";
import { Camera, Keyboard } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DashboardData } from "@/lib/services/dashboard";
import type { MealType } from "@/types/database";

// Lazy load FoodLogModal — it pulls in Dialog, Tabs, AI schemas; not needed until user taps
const FoodLogModal = lazy(() =>
  import("@/components/food/food-log-modal").then((m) => ({ default: m.FoodLogModal }))
);

const MEAL_TYPES: MealType[] = ["breakfast", "lunch", "dinner", "snack"];

interface DashboardViewProps {
  initialData: DashboardData;
  initialDate: string;
}

export function DashboardView({ initialData, initialDate }: DashboardViewProps) {
  const [date, setDate]           = useState(initialDate);
  const [data, setData]           = useState<DashboardData>(initialData);
  const [loading, setLoading]     = useState(false);
  const [waterTotal, setWaterTotal] = useState(initialData.water_ml);
  const [modalOpen, setModalOpen]   = useState(false);
  const [activeMealType, setActiveMealType] = useState<MealType>("breakfast");

  // Client-side date cache — going back to a previously visited date is instant
  const cache = useRef<Map<string, DashboardData>>(new Map([[initialDate, initialData]]));

  const fetchData = useCallback(async (d: string) => {
    // Return cached data immediately
    const cached = cache.current.get(d);
    if (cached) {
      setData(cached);
      setWaterTotal(cached.water_ml);
      return;
    }
    setLoading(true);
    try {
      const res  = await fetch(`/api/dashboard?date=${d}`);
      const json = await res.json() as { data: DashboardData | null; error: unknown };
      if (json.data) {
        cache.current.set(d, json.data);
        // Keep cache small — max 7 dates
        if (cache.current.size > 7) {
          const oldest = cache.current.keys().next().value;
          if (oldest) cache.current.delete(oldest);
        }
        setData(json.data);
        setWaterTotal(json.data.water_ml);
      }
    } finally { setLoading(false); }
  }, []);

  const handleDateChange = (newDate: string) => { setDate(newDate); fetchData(newDate); };
  const handleAddFood    = (mealType: MealType) => { setActiveMealType(mealType); setModalOpen(true); };
  // Invalidate cache for current date so fresh data is fetched after logging
  const handleLogged     = () => { cache.current.delete(date); fetchData(date); };

  const { targets, meals, totals } = data;

  // Merge multiple meals of the same type (shouldn't happen after API fix, but safe)
  const mergedMeals = MEAL_TYPES.map((mealType) => {
    const ofType = meals.filter((m) => m.meal_type === mealType);
    if (ofType.length <= 1) return ofType[0];
    // Merge items from all meals of this type into the first one
    return {
      ...ofType[0]!,
      items: ofType.flatMap((m) => m.items ?? []),
      total_calories_kcal: ofType.reduce((s, m) => s + Number(m.total_calories_kcal), 0),
      total_protein_g:     ofType.reduce((s, m) => s + Number(m.total_protein_g), 0),
      total_carbs_g:       ofType.reduce((s, m) => s + Number(m.total_carbs_g), 0),
      total_fat_g:         ofType.reduce((s, m) => s + Number(m.total_fat_g), 0),
      total_fiber_g:       ofType.reduce((s, m) => s + Number(m.total_fiber_g), 0),
    };
  });

  // Calorie stats
  const caloriesConsumed  = Math.round(totals.calories_kcal);
  const caloriesTarget    = Math.round(Number(targets.calories_kcal));
  const caloriesRemaining = Math.max(0, caloriesTarget - caloriesConsumed);

  return (
    <div className={`transition-opacity duration-200 ${loading ? "opacity-60" : "opacity-100"}`}>
      {/* Page header */}
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur border-b px-4 py-3 md:px-6 flex items-center justify-between gap-4">
        <DateNavigator date={date} onDateChange={handleDateChange} />

        {/* Quick log buttons */}
        <div className="flex items-center gap-2">
          <Button size="sm" variant="outline" className="gap-1.5 h-8 text-xs" onClick={() => { setActiveMealType("snack"); setModalOpen(true); }}>
            <Keyboard className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Type food</span>
          </Button>
          <Button size="sm" className="gap-1.5 h-8 text-xs" onClick={() => { setActiveMealType("snack"); setModalOpen(true); }}>
            <Camera className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Photo</span>
          </Button>
        </div>
      </div>

      <div className="p-4 md:p-6 space-y-6 max-w-2xl mx-auto">

        {/* ── Calorie summary card ─────────────────────────── */}
        <div className="rounded-xl border bg-card p-6">
          <div className="flex flex-col sm:flex-row items-center gap-6">
            {/* Calorie ring */}
            <CalorieRing consumed={caloriesConsumed} target={caloriesTarget} />

            {/* Stats grid */}
            <div className="flex-1 w-full space-y-4">
              <div className="grid grid-cols-3 divide-x text-center">
                {[
                  { label: "Eaten",     value: caloriesConsumed,  unit: "kcal" },
                  { label: "Goal",      value: caloriesTarget,    unit: "kcal" },
                  { label: "Remaining", value: caloriesRemaining, unit: "kcal" },
                ].map(({ label, value, unit }) => (
                  <div key={label} className="px-3">
                    <p className="text-lg font-bold">{value}</p>
                    <p className="text-xs text-muted-foreground">{unit}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">{label}</p>
                  </div>
                ))}
              </div>

              {/* Macro bars */}
              <div className="space-y-3">
                <MacroBar
                  label="Protein"
                  consumed={totals.protein_g}
                  target={Number(targets.protein_g)}
                  color="bg-blue-500"
                />
                <MacroBar
                  label="Carbs"
                  consumed={totals.carbs_g}
                  target={Number(targets.carbs_g)}
                  color="bg-orange-500"
                />
                <MacroBar
                  label="Fat"
                  consumed={totals.fat_g}
                  target={Number(targets.fat_g)}
                  color="bg-purple-500"
                />
              </div>
            </div>
          </div>
        </div>

        {/* ── Estimates disclaimer ─────────────────────────── */}
        <p className="text-xs text-muted-foreground text-center -mt-2">
          Calorie targets are estimates. Adjust them in your profile if needed.
        </p>

        {/* ── Meal sections ────────────────────────────────── */}
        <div className="space-y-3">
          {MEAL_TYPES.map((mealType) => (
            <MealSection
              key={mealType}
              mealType={mealType}
              meal={mergedMeals.find((m) => m?.meal_type === mealType)}
              onAddFood={handleAddFood}
            />
          ))}
        </div>

        {/* ── Water tracker ────────────────────────────────── */}
        <WaterTracker
          consumed_ml={waterTotal}
          target_ml={Number(targets.water_ml)}
          date={date}
          onUpdate={setWaterTotal}
        />

        {/* ── Fiber progress ───────────────────────────────── */}
        <div className="rounded-xl border bg-card p-4">
          <MacroBar label="Fiber" consumed={totals.fiber_g} target={Number(targets.fiber_g)} color="bg-green-500" />
        </div>

      </div>

      <Suspense fallback={null}>
        <FoodLogModal
          open={modalOpen}
          onClose={() => setModalOpen(false)}
          mealType={activeMealType}
          date={date}
          onLogged={handleLogged}
        />
      </Suspense>
    </div>
  );
}
