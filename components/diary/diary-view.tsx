"use client";

import { useState, useCallback } from "react";
import { DateNavigator } from "@/components/dashboard/date-navigator";
import { FoodLogModal } from "@/components/food/food-log-modal";
import { MacroBar } from "@/components/dashboard/macro-bar";
import { CalorieRing } from "@/components/dashboard/calorie-ring";
import { Plus, Trash2, ChevronDown, ChevronUp } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { DashboardData } from "@/lib/services/dashboard";
import type { MealType, MealWithItems } from "@/types/database";

const MEAL_LABELS: Record<MealType, string> = { breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snacks" };
const MEAL_ICONS: Record<MealType, string>  = { breakfast: "🌅", lunch: "☀️", dinner: "🌙", snack: "🍎" };
const MEAL_ORDER: MealType[] = ["breakfast", "lunch", "dinner", "snack"];

interface DiaryViewProps { initialData: DashboardData; initialDate: string; }

function DiaryMeal({ meal, onDelete, onAddItem }: { meal: MealWithItems; onDelete: (id: string) => void; onAddItem: (mealType: MealType) => void }) {
  const [expanded, setExpanded] = useState(true);
  const calories = Math.round(Number(meal.total_calories_kcal));

  return (
    <div className="rounded-xl border bg-card overflow-hidden">
      <div className="flex items-center gap-3 p-4 cursor-pointer" onClick={() => setExpanded(v => !v)}>
        <span className="text-lg">{MEAL_ICONS[meal.meal_type as MealType]}</span>
        <div className="flex-1">
          <p className="font-medium">{MEAL_LABELS[meal.meal_type as MealType]}</p>
          <p className="text-xs text-muted-foreground">{calories} kcal · {meal.items?.length ?? 0} items</p>
        </div>
        <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={(e) => { e.stopPropagation(); onAddItem(meal.meal_type as MealType); }}>
          <Plus className="h-4 w-4" />
        </Button>
        <Button variant="ghost" size="sm" className="h-7 w-7 p-0 text-destructive hover:text-destructive" onClick={(e) => { e.stopPropagation(); onDelete(meal.id); }}>
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
        {expanded ? <ChevronUp className="h-4 w-4 text-muted-foreground" /> : <ChevronDown className="h-4 w-4 text-muted-foreground" />}
      </div>

      {expanded && (meal.items?.length ?? 0) > 0 && (
        <div className="border-t divide-y">
          {meal.items.map((item) => (
            <div key={item.id} className="flex items-center gap-3 px-4 py-2.5">
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">
                  {item.food_name}
                  {item.nutrition_source === "ai_estimated" && (
                    <span className="ml-2 rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-medium text-amber-700">
                      AI estimate
                    </span>
                  )}
                  {item.nutrition_source === "zero" && (
                    <span className="ml-2 rounded border border-muted bg-muted/50 px-1.5 py-0.5 text-[10px] font-medium text-muted-foreground">
                      No nutrition data
                    </span>
                  )}
                </p>
                <p className="text-xs text-muted-foreground">{Math.round(item.quantity_g)}g{item.preparation_notes ? ` · ${item.preparation_notes}` : ""}</p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-sm font-medium">{Math.round(Number(item.calories_kcal))} kcal</p>
                <p className="text-xs text-muted-foreground">P {Math.round(Number(item.protein_g))}g · C {Math.round(Number(item.carbs_g))}g · F {Math.round(Number(item.fat_g))}g</p>
              </div>
            </div>
          ))}
          <div className="flex justify-between bg-muted/40 px-4 py-2">
            <span className="text-xs font-medium text-muted-foreground">P {Math.round(Number(meal.total_protein_g))}g · C {Math.round(Number(meal.total_carbs_g))}g · F {Math.round(Number(meal.total_fat_g))}g</span>
            <span className="text-sm font-semibold">{calories} kcal</span>
          </div>
        </div>
      )}
    </div>
  );
}

export function DiaryView({ initialData, initialDate }: DiaryViewProps) {
  const [date, setDate]       = useState(initialDate);
  const [data, setData]       = useState(initialData);
  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen]     = useState(false);
  const [activeMeal, setActiveMeal]   = useState<MealType>("breakfast");

  const fetchData = useCallback(async (d: string) => {
    setLoading(true);
    try {
      const res  = await fetch(`/api/dashboard?date=${d}`);
      const json = await res.json() as { data: DashboardData | null };
      if (json.data) setData(json.data);
    } finally { setLoading(false); }
  }, []);

  const handleDateChange = (d: string) => { setDate(d); fetchData(d); };
  const handleLogged     = () => fetchData(date);

  const handleDeleteMeal = async (mealId: string) => {
    await fetch(`/api/meals/${mealId}`, { method: "DELETE" });
    fetchData(date);
  };

  const { targets, meals, totals } = data;
  const sortedMeals = [...meals].sort((a, b) => MEAL_ORDER.indexOf(a.meal_type as MealType) - MEAL_ORDER.indexOf(b.meal_type as MealType));

  return (
    <div className={`transition-opacity duration-200 ${loading ? "opacity-60" : ""}`}>
      <div className="sticky top-0 z-10 bg-background/95 backdrop-blur border-b px-4 py-3 md:px-6 flex items-center justify-between">
        <DateNavigator date={date} onDateChange={handleDateChange} />
        <Button size="sm" className="h-8 gap-1.5 text-xs" onClick={() => { setActiveMeal("breakfast"); setModalOpen(true); }}>
          <Plus className="h-3.5 w-3.5" /> Add food
        </Button>
      </div>

      <div className="p-4 md:p-6 max-w-2xl mx-auto space-y-6">
        {/* Summary */}
        <div className="rounded-xl border bg-card p-4 flex items-center gap-6">
          <CalorieRing consumed={Math.round(totals.calories_kcal)} target={Math.round(Number(targets.calories_kcal))} size={120} />
          <div className="flex-1 space-y-2">
            <MacroBar label="Protein" consumed={totals.protein_g} target={Number(targets.protein_g)} color="bg-blue-500" />
            <MacroBar label="Carbs"   consumed={totals.carbs_g}   target={Number(targets.carbs_g)}   color="bg-orange-500" />
            <MacroBar label="Fat"     consumed={totals.fat_g}     target={Number(targets.fat_g)}     color="bg-purple-500" />
          </div>
        </div>

        {/* Meals */}
        {sortedMeals.length === 0 ? (
          <div className="text-center py-16 text-muted-foreground">
            <p className="text-lg font-medium mb-1">No meals logged</p>
            <p className="text-sm">Tap "Add food" to log your first meal for this day.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {sortedMeals.map((meal) => (
              <DiaryMeal
                key={meal.id}
                meal={meal}
                onDelete={handleDeleteMeal}
                onAddItem={(mt) => { setActiveMeal(mt); setModalOpen(true); }}
              />
            ))}
          </div>
        )}
      </div>

      <FoodLogModal open={modalOpen} onClose={() => setModalOpen(false)} mealType={activeMeal} date={date} onLogged={handleLogged} />
    </div>
  );
}
