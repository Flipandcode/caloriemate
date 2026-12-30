import { router } from "expo-router";
import { Bookmark, Pencil, Trash2 } from "lucide-react-native";
import { useState } from "react";
import { Alert } from "react-native";
import { DateNav } from "@/components";
import { useChangeItem, useDashboard, useDeleteMeal, useSavedMealActions } from "@/lib/queries";
import type { MealItem } from "@/lib/types";
import { localDate, MEAL_LABELS, mealForNow, toNumber } from "@/lib/util";
import { Button, Card, Failed, Field, Grow, IconButton, Loading, Row, Screen, T, useColors } from "@/ui";

const confirm = (title: string, action: () => void) =>
  Alert.alert(title, undefined, [{ text: "Cancel", style: "cancel" }, { text: "Delete", style: "destructive", onPress: action }]);

export default function Diary() {
  const c = useColors();
  const [date, setDate] = useState(localDate());
  const [editing, setEditing] = useState<{ item: MealItem; grams: string } | null>(null);
  const day = useDashboard(date);
  const removeMeal = useDeleteMeal();
  const change = useChangeItem();
  const { save } = useSavedMealActions();
  const grams = toNumber(editing?.grams ?? "");

  return (
    <Screen onRefresh={() => void day.refetch()} refreshing={day.isRefetching}>
      <DateNav date={date} onChange={(d) => { setDate(d); setEditing(null); }} />
      <Button title="Add food" onPress={() => router.push({ pathname: "/add", params: { date, meal: mealForNow() } })} />
      {day.isPending ? <Loading /> : null}
      {day.error && !day.data ? <Failed error={day.error} retry={() => void day.refetch()} /> : null}
      {day.data?.meals.length === 0 ? <T muted center>No meals logged for this day.</T> : null}
      {day.data?.meals.map((meal) => (
        <Card key={meal.id}>
          <Row>
            <Grow>
              <T bold>{MEAL_LABELS[meal.meal_type]}</T>
              <T muted size={12}>
                {Math.round(Number(meal.total_calories_kcal))} kcal · P {Math.round(Number(meal.total_protein_g))} · C {Math.round(Number(meal.total_carbs_g))} · F {Math.round(Number(meal.total_fat_g))}
              </T>
            </Grow>
            <IconButton label="Save as favourite" onPress={() => meal.items.length && save.mutate(meal)}><Bookmark size={20} color={c.primary} /></IconButton>
            <IconButton label="Delete meal" onPress={() => confirm("Delete this meal?", () => removeMeal.mutate(meal.id))}><Trash2 size={20} color={c.danger} /></IconButton>
          </Row>
          {meal.items.map((item) => (
            <Card key={item.id}>
              <Row>
                <Grow>
                  <T>{item.food_name}</T>
                  <T muted size={12}>{Math.round(Number(item.quantity_g))} g · {Math.round(Number(item.calories_kcal))} kcal{item.preparation_notes ? ` · ${item.preparation_notes}` : ""}{item.nutrition_source === "ai_estimated" ? " · AI estimate" : item.nutrition_source === "zero" ? " · no nutrition data" : ""}</T>
                </Grow>
                <IconButton label={`Edit ${item.food_name}`} onPress={() => setEditing({ item, grams: String(Math.round(Number(item.quantity_g))) })}><Pencil size={18} color={c.muted} /></IconButton>
                <IconButton label={`Delete ${item.food_name}`} onPress={() => confirm(`Delete ${item.food_name}?`, () => change.mutate({ item }))}><Trash2 size={18} color={c.muted} /></IconButton>
              </Row>
              {editing?.item.id === item.id ? (
                <Row>
                  <Grow><Field value={editing.grams} keyboardType="decimal-pad" placeholder="grams" onChangeText={(g) => setEditing({ item, grams: g })} /></Grow>
                  <Button title="Save" disabled={!grams || grams <= 0 || grams > 5000} loading={change.isPending}
                    onPress={() => change.mutate({ item, quantity_g: grams }, { onSuccess: () => setEditing(null) })} />
                  <Button title="Cancel" variant="ghost" onPress={() => setEditing(null)} />
                </Row>
              ) : null}
            </Card>
          ))}
        </Card>
      ))}
    </Screen>
  );
}
