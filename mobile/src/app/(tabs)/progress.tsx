import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Chart } from "@/components";
import { api } from "@/lib/api";
import { useAccount, useProfile, useProgress, useRefresh } from "@/lib/queries";
import { kgToLb, lbToKg, localDate, toNumber } from "@/lib/util";
import { Button, Card, Chips, Failed, Field, Grow, Loading, Row, Screen, T } from "@/ui";

export default function ProgressScreen() {
  const [range, setRange] = useState<"7d" | "30d" | "90d">("7d");
  const [weight, setWeight] = useState("");
  const progress = useProgress(range);
  const targets = useAccount().data?.targets;
  const imperial = useProfile().data?.unit_system === "imperial";
  const refresh = useRefresh();
  const unit = imperial ? "lb" : "kg";
  const show = (kg: number) => (imperial ? kgToLb(kg) : kg);

  const value = toNumber(weight);
  const kg = value === undefined ? undefined : imperial ? lbToKg(value) : value;
  const log = useMutation({
    mutationFn: () => api("/api/weight", { method: "POST", body: { weight_kg: kg, date: localDate() } }),
    onSuccess: async () => {
      setWeight("");
      await refresh();
    },
  });

  const data = progress.data;
  const weights = data?.weightLogs.map((w) => show(Number(w.weight_kg))) ?? [];
  const change = weights.length > 1 ? weights.at(-1)! - weights[0]! : 0;
  const logged = data?.dailyCalories.length ?? 0;

  return (
    <Screen onRefresh={() => void progress.refetch()} refreshing={progress.isRefetching}>
      <T size={24} bold>Progress</T>
      <Chips options={[{ value: "7d", label: "7 days" }, { value: "30d", label: "30 days" }, { value: "90d", label: "90 days" }]} selected={[range]} onPress={setRange} />
      <Card>
        <T bold>Log today's weight</T>
        <Row>
          <Grow><Field value={weight} onChangeText={setWeight} keyboardType="decimal-pad" placeholder={unit} /></Grow>
          <Button title="Log" loading={log.isPending} disabled={!kg || kg < 20 || kg > 500} onPress={() => log.mutate()} />
        </Row>
      </Card>
      {progress.isPending ? <Loading /> : null}
      {progress.error && !data ? <Failed error={progress.error} retry={() => void progress.refetch()} /> : null}
      {data ? (
        <>
          <Card>
            <T bold>Insights</T>
            {logged === 0 ? <T muted>Log a few meals to see insights.</T> : (
              <>
                <T>Average {data.weeklyAvg.calories} kcal on the {logged} day{logged === 1 ? "" : "s"} you logged, against a target of {Math.round(data.targetCalories)}.</T>
                <T>{data.daysOnTarget} of {logged} logged days were within your calorie target (5% leeway).</T>
                <T>Average protein {data.weeklyAvg.protein} g{targets ? ` of ${Math.round(Number(targets.protein_g))} g` : ""} · carbs {data.weeklyAvg.carbs} g · fat {data.weeklyAvg.fat} g.</T>
              </>
            )}
          </Card>
          {logged > 0 ? (
            <Card>
              <T bold>Daily calories</T>
              <Chart values={data.dailyCalories.map((d) => d.calories)} labels={data.dailyCalories.map((d) => d.date.slice(5))} target={data.targetCalories} />
            </Card>
          ) : null}
          <Card>
            <T bold>Weight ({unit})</T>
            {weights.length > 1 ? (
              <>
                <T muted>{change > 0 ? "+" : ""}{change.toFixed(1)} {unit} over this period</T>
                <Chart line values={weights} labels={data.weightLogs.map((w) => w.logged_at.slice(5))} />
              </>
            ) : (
              <T muted>{weights.length === 1 ? `Latest: ${weights[0]} ${unit}. Log again to see a trend.` : "No weight entries in this period."}</T>
            )}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}
