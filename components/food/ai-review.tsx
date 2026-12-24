"use client";

import { useState } from "react";
import { AlertTriangle, CheckCircle2, Trash2, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { FoodAnalysisResponse, AiFoodItem } from "@/lib/ai/schemas/food-analysis.schema";

interface EditableItem extends AiFoodItem {
  _key: string;
}

interface AiReviewProps {
  analysis: FoodAnalysisResponse;
  portionWarnings: Array<{ food_name: string; note: string; suggestedWeightGrams: number }>;
  mealType: string;
  onConfirm: (items: EditableItem[]) => Promise<void>;
  onBack: () => void;
  isLogging: boolean;
}

function confidenceColor(c: number): string {
  if (c >= 0.8) return "text-green-600 bg-green-50 border-green-200";
  if (c >= 0.5) return "text-amber-600 bg-amber-50 border-amber-200";
  return "text-red-600 bg-red-50 border-red-200";
}

export function AiReview({ analysis, portionWarnings, mealType, onConfirm, onBack, isLogging }: AiReviewProps) {
  const [items, setItems] = useState<EditableItem[]>(
    analysis.items.map((item, i) => ({ ...item, _key: `${i}-${item.food_name}` })),
  );

  const updateItem = (key: string, field: keyof AiFoodItem, value: string | number) => {
    setItems((prev) =>
      prev.map((item) => (item._key === key ? { ...item, [field]: value } : item)),
    );
  };

  const removeItem = (key: string) => {
    setItems((prev) => prev.filter((item) => item._key !== key));
  };

  const addItem = () => {
    const newItem: EditableItem = {
      _key: `new-${Date.now()}`,
      food_name: "",
      estimated_weight_grams: 100,
      quantity: 1,
      unit: "serving",
      confidence: 1,
      preparation_method: null,
      ingredients_note: null,
      is_homemade: null,
    };
    setItems((prev) => [...prev, newItem]);
  };

  return (
    <div className="space-y-4">
      <div>
        <h3 className="font-semibold">{analysis.meal_name}</h3>
        <p className="text-xs text-muted-foreground">
          Review and correct the items below before logging to {mealType}.
        </p>
      </div>

      {/* Missing info questions */}
      {analysis.missing_info_questions.length > 0 && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 space-y-1">
          <div className="flex items-center gap-2 text-amber-700">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span className="text-sm font-medium">To improve accuracy:</span>
          </div>
          {analysis.missing_info_questions.map((q, i) => (
            <p key={i} className="text-xs text-amber-700 ml-6">{q}</p>
          ))}
        </div>
      )}

      {/* Item list */}
      <div className="space-y-3 max-h-[40vh] overflow-y-auto pr-1">
        {items.map((item) => {
          const warning = portionWarnings.find(
            (w) => w.food_name.toLowerCase() === item.food_name.toLowerCase(),
          );
          return (
            <div key={item._key} className="rounded-lg border bg-card p-3 space-y-2">
              <div className="flex items-start gap-2">
                <div className="flex-1 space-y-1.5">
                  <Input
                    value={item.food_name}
                    onChange={(e) => updateItem(item._key, "food_name", e.target.value)}
                    className="h-8 text-sm font-medium"
                    placeholder="Food name"
                  />
                  <div className="flex gap-2">
                    <div className="flex-1">
                      <Label className="text-xs text-muted-foreground">Weight (g)</Label>
                      <Input
                        type="number"
                        value={item.estimated_weight_grams}
                        onChange={(e) => updateItem(item._key, "estimated_weight_grams", parseFloat(e.target.value) || 0)}
                        className="h-8 text-sm"
                        min={1}
                      />
                    </div>
                    <div className="flex-1">
                      <Label className="text-xs text-muted-foreground">Prep method</Label>
                      <Input
                        value={item.preparation_method ?? ""}
                        onChange={(e) => updateItem(item._key, "preparation_method", e.target.value)}
                        className="h-8 text-sm"
                        placeholder="e.g. fried"
                      />
                    </div>
                  </div>
                </div>
                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  <span className={`text-xs px-1.5 py-0.5 rounded border font-medium ${confidenceColor(item.confidence)}`}>
                    {Math.round(item.confidence * 100)}%
                  </span>
                  <button onClick={() => removeItem(item._key)} className="text-muted-foreground hover:text-destructive transition-colors">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              {warning && (
                <div className="flex items-start gap-2 rounded bg-amber-50 border border-amber-200 p-2">
                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" />
                  <div className="flex-1 text-xs text-amber-700">
                    <p>{warning.note}</p>
                    <button
                      className="underline mt-0.5"
                      onClick={() => updateItem(item._key, "estimated_weight_grams", warning.suggestedWeightGrams)}
                    >
                      Use {warning.suggestedWeightGrams}g
                    </button>
                  </div>
                </div>
              )}

              {item.ingredients_note && (
                <p className="text-xs text-muted-foreground">ℹ️ {item.ingredients_note}</p>
              )}
            </div>
          );
        })}
      </div>

      <button
        onClick={addItem}
        className="flex items-center gap-1.5 text-sm text-primary hover:underline"
      >
        <Plus className="h-3.5 w-3.5" /> Add another item
      </button>

      <div className="flex gap-2 pt-2">
        <Button variant="outline" onClick={onBack} className="flex-1" disabled={isLogging}>
          Back
        </Button>
        <Button
          className="flex-1"
          disabled={isLogging || items.length === 0 || items.some((i) => !i.food_name.trim())}
          onClick={() => onConfirm(items)}
        >
          {isLogging ? "Logging…" : (
            <span className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4" />
              Log {items.length} item{items.length !== 1 ? "s" : ""}
            </span>
          )}
        </Button>
      </div>
    </div>
  );
}
