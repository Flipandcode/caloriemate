import { useMutation } from "@tanstack/react-query";
import { router } from "expo-router";
import { Alert } from "react-native";
import { api } from "@/lib/api";
import { signOut } from "@/lib/auth";
import { ACTIVITY, GOALS } from "@/lib/options";
import { useAccount } from "@/lib/queries";
import { kgToLb } from "@/lib/util";
import { Button, Card, Failed, Grow, Loading, Row, Screen, T } from "@/ui";

const Line = ({ label, value }: { label: string; value: string }) => (
  <Row>
    <Grow><T muted>{label}</T></Grow>
    <T>{value}</T>
  </Row>
);

export default function ProfileScreen() {
  const account = useAccount();
  const remove = useMutation({
    mutationFn: () => api("/api/account", { method: "DELETE", timeoutMs: 60_000 }),
    onSuccess: async () => {
      await signOut();
      Alert.alert("Account deleted");
    },
  });
  const confirmDelete = () =>
    Alert.alert("Delete your account?", "This permanently removes your account, meals, weight history and photos, on the web too.", [
      { text: "Cancel", style: "cancel" },
      { text: "Delete account", style: "destructive", onPress: () => remove.mutate() },
    ]);

  const { profile, goal, targets } = account.data ?? {};
  const imperial = profile?.unit_system === "imperial";
  const weight = (kg?: number | null) => (kg ? `${imperial ? kgToLb(Number(kg)) : Number(kg)} ${imperial ? "lb" : "kg"}` : "—");

  return (
    <Screen onRefresh={() => void account.refetch()} refreshing={account.isRefetching}>
      <T size={24} bold>Profile</T>
      {account.isPending ? <Loading /> : null}
      {account.error && !account.data ? <Failed error={account.error} retry={() => void account.refetch()} /> : null}
      {profile ? (
        <Card>
          <T bold>{profile.first_name}</T>
          <Line label="Weight" value={weight(profile.weight_kg)} />
          <Line label="Height" value={profile.height_cm ? (imperial ? `${Math.round(Number(profile.height_cm) / 2.54)} in` : `${Number(profile.height_cm)} cm`) : "—"} />
          <Line label="Goal" value={GOALS.find((g) => g.value === goal?.goal_type)?.label ?? "—"} />
          <Line label="Activity" value={ACTIVITY.find((a) => a.value === goal?.activity_level)?.label ?? "—"} />
          <Line label="Target weight" value={weight(goal?.target_weight_kg)} />
          <Line label="Diet" value={profile.dietary_preferences.join(", ") || "—"} />
          <Line label="Allergies" value={profile.allergies.join(", ") || "—"} />
        </Card>
      ) : null}
      {targets ? (
        <Card>
          <T bold>Daily targets (estimates)</T>
          <Line label="Calories" value={`${Math.round(Number(targets.calories_kcal))} kcal`} />
          <Line label="Protein" value={`${Math.round(Number(targets.protein_g))} g`} />
          <Line label="Carbs" value={`${Math.round(Number(targets.carbs_g))} g`} />
          <Line label="Fat" value={`${Math.round(Number(targets.fat_g))} g`} />
          <Line label="Water" value={`${targets.water_ml} ml`} />
        </Card>
      ) : null}
      <Button title="Edit profile and goals" onPress={() => router.push("/onboarding")} />
      <Button title="Change password" variant="outline" onPress={() => router.push("/update-password")} />
      <Button title="Sign out" variant="outline" onPress={() => void signOut().catch((e: Error) => Alert.alert("Couldn't sign out", e.message))} />
      <Button title="Delete account" variant="danger" loading={remove.isPending} onPress={confirmDelete} />
    </Screen>
  );
}
