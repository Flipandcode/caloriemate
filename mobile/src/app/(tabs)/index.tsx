import { router, useFocusEffect } from "expo-router";
import { Camera, Plus, Search } from "lucide-react-native";
import { useCallback, useState } from "react";
import { Summary } from "@/components";
import { StepCard } from "@/components/step-card";
import { useAccount, useDashboard, useProfile, useWater } from "@/lib/queries";
import { useSteps } from "@/lib/steps";
import type { MealType } from "@/lib/types";
import { localDate, MEAL_LABELS, MEAL_TYPES, mealForNow } from "@/lib/util";
import { Bar, Button, Card, Failed, Grow, IconButton, Loading, Row, Screen, T, useColors } from "@/ui";

export default function Home() {
  const c = useColors();
  const [date, setDate] = useState(localDate());
  // Roll over to the new day if the app stayed open past midnight.
  useFocusEffect(useCallback(() => setDate(localDate()), []));
  const profile = useProfile();
  const account = useAccount();
  const day = useDashboard(date);
  const water = useWater(date);
  const steps = useSteps();
  const add = (meal: MealType, tab = "search", locked = false) => router.push({ pathname: "/add", params: { meal, date, tab, locked: locked ? "1" : "0" } });

  return (
    <Screen onRefresh={() => void day.refetch()} refreshing={day.isRefetching}>
      <T size={24} bold>Hi {profile.data?.first_name || "there"}</T>
      {day.error && !day.data ? <Failed error={day.error} retry={() => void day.refetch()} /> : null}
      {day.isPending ? <Loading /> : null}
      {day.data ? (
        <>
          <Summary totals={day.data.totals} targets={day.data.targets} />
          <Row>
            <Grow><Button title="Scan food" icon={<Camera size={18} color={c.onPrimary} />} onPress={() => add(mealForNow(), "photo")} /></Grow>
            <Grow><Button title="Search" variant="outline" icon={<Search size={18} color={c.primary} />} onPress={() => add(mealForNow())} /></Grow>
          </Row>
          {MEAL_TYPES.map((type) => {
            const meals = day.data.meals.filter((m) => m.meal_type === type);
            const items = meals.flatMap((m) => m.items);
            const calories = meals.reduce((s, m) => s + Number(m.total_calories_kcal), 0);
            return (
              <Card key={type}>
                <Row>
                  <Grow>
                    <T bold>{MEAL_LABELS[type]}</T>
                    <T muted size={13}>{items.length ? `${Math.round(calories)} kcal` : "Nothing logged"}</T>
                  </Grow>
                  <IconButton label={`Add to ${MEAL_LABELS[type]}`} onPress={() => add(type, "describe", true)}><Plus color={c.primary} /></IconButton>
                </Row>
                {items.map((item) => (
                  <Row key={item.id}>
                    <Grow><T size={14}>{item.food_name}</T><T muted size={12}>{Math.round(Number(item.quantity_g))} g</T></Grow>
                    <T size={14}>{Math.round(Number(item.calories_kcal))} kcal</T>
                  </Row>
                ))}
              </Card>
            );
          })}
          <Card>
            <Bar label="Water" value={water.total} target={Number(day.data.targets.water_ml)} color={c.protein} unit="ml" />
            {date === localDate() ? (
              <Row wrap>
                {[150, 250, 350, 500].map((ml) => (
                  <Button key={ml} title={`+${ml}`} variant="outline" disabled={water.add.isPending} onPress={() => water.add.mutate(ml)} />
                ))}
              </Row>
            ) : null}
          </Card>
          <StepCard steps={steps} profile={profile.data} goal={account.data?.goal ?? null} />
          <T muted size={12} center>Calorie and nutrition values are estimates, not medical advice.</T>
        </>
      ) : null}
    </Screen>
  );
}
