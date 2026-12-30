"use client";

import { useState } from "react";
import { Plus, ChevronDown, ChevronUp, Trash2, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import type { MealWithItems, MealType } from "@/types/database";

const MEAL_LABELS: Record<MealType, string> = {
  breakfast: "Breakfast",
  lunch: "Lunch",
  dinner: "Dinner",
  snack: "Snacks",
};

const MEAL_ICONS: Record<MealType, string> = {
  breakfast: "🌅",
  lunch: "☀️",
  dinner: "🌙",
  snack: "🍎",
};

interface MealSectionProps {
  mealType: MealType;
  meal: MealWithItems | undefined;
  onAddFood: (mealType: MealType) => void;
}

export function MealSection({ mealType, meal, onAddFood }: MealSectionProps) {
  const [expanded, setExpanded] = useState(true);
  const calories = meal ? Math.round(Number(meal.total_calories_kcal)) : 0;
  const hasItems = (meal?.items?.length ?? 0) > 0;

  return (
    <div className="rounded-xl border bg-card overflow-hidden">
      {/* Header */}
      <div
        className="flex items-center gap-3 p-4 cursor-pointer select-none"
        onClick={() => setExpanded((v) => !v)}
      >
        <span className="text-lg">{MEAL_ICONS[mealType]}</span>
        <div className="flex-1">
          <p className="font-medium">{MEAL_LABELS[mealType]}</p>
          {calories > 0 && (
            <p className="text-xs text-muted-foreground">{calories} kcal</p>
          )}
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="h-7 w-7 p-0 mr-1"
          onClick={(e) => {
            e.stopPropagation();
            onAddFood(mealType);
          }}
        >
          <Plus className="h-4 w-4" />
        </Button>
        {hasItems && (
          <div className="text-muted-foreground">
            {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
          </div>
        )}
      </div>

      {/* Items list */}
      {expanded && hasItems && (
        <div className="border-t divide-y">
          {meal!.items.map((item) => (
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
                <p className="text-xs text-muted-foreground">
                  {Math.round(item.quantity_g)}g
                  {item.preparation_notes ? ` · ${item.preparation_notes}` : ""}
                </p>
              </div>
              <div className="text-right shrink-0">
                <p className="text-sm font-medium">{Math.round(Number(item.calories_kcal))} kcal</p>
                <p className="text-xs text-muted-foreground">
                  P {Math.round(Number(item.protein_g))}g ·
                  C {Math.round(Number(item.carbs_g))}g ·
                  F {Math.round(Number(item.fat_g))}g
                </p>
              </div>
            </div>
          ))}

          {/* Meal total row */}
          {meal!.items.length > 1 && (
            <div className="flex items-center justify-between bg-muted/40 px-4 py-2">
              <span className="text-xs font-medium text-muted-foreground">
                Total — {meal!.items.length} items
              </span>
              <span className="text-sm font-semibold">{calories} kcal</span>
            </div>
          )}
        </div>
      )}

      {/* Empty state */}
      {!hasItems && (
        <div
          className="border-t px-4 py-3 text-sm text-muted-foreground cursor-pointer hover:bg-muted/30 transition-colors flex items-center gap-2"
          onClick={() => onAddFood(mealType)}
        >
          <Plus className="h-3.5 w-3.5" />
          Add food to {MEAL_LABELS[mealType].toLowerCase()}
        </div>
      )}
    </div>
  );
}
