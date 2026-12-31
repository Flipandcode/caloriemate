import { StyleSheet, View } from "react-native";
import type { FitnessGoal, Profile } from "@/lib/types";
import { ageFromDob, computeStepTarget, whyThisTarget } from "@/lib/step-target";
import type { UseStepsResult } from "@/lib/steps";
import { Bar, Button, Card, Notice, T, useColors } from "@/ui";

const GOAL_LABEL: Record<string, string> = {
  lose_weight: "Weight loss",
  maintain_weight: "Maintenance",
  gain_muscle: "Muscle gain",
};

interface StepCardProps {
  steps: UseStepsResult;
  profile: Profile | undefined;
  goal: FitnessGoal | null | undefined;
}

export function StepCard({ steps, profile, goal }: StepCardProps) {
  const c = useColors();

  // ── Not yet enabled ───────────────────────────────────────────────────────
  if (steps.status === "idle") {
    return (
      <Card>
        <T bold>Steps</T>
        <T muted size={13}>Track your daily steps to see how active you are.</T>
        <Button title="Enable step tracking" variant="outline" onPress={steps.enable} />
      </Card>
    );
  }

  // ── Loading ───────────────────────────────────────────────────────────────
  if (steps.status === "loading") {
    return (
      <Card>
        <T bold>Steps</T>
        <T muted size={13}>Loading…</T>
      </Card>
    );
  }

  // ── Permission denied ─────────────────────────────────────────────────────
  if (steps.status === "permission_denied") {
    return (
      <Card>
        <T bold>Steps</T>
        <Notice>{steps.errorMessage ?? "Permission denied. Enable it in your device settings."}</Notice>
      </Card>
    );
  }

  // ── Needs install / unavailable ───────────────────────────────────────────
  if (steps.status === "needs_install" || steps.status === "unavailable") {
    return (
      <Card>
        <T bold>Steps</T>
        <Notice>{steps.errorMessage ?? "Step tracking is not available on this device."}</Notice>
      </Card>
    );
  }

  // ── Error ─────────────────────────────────────────────────────────────────
  if (steps.status === "error") {
    return (
      <Card>
        <T bold>Steps</T>
        <Notice>{steps.errorMessage ?? "Could not load step data."}</Notice>
        <Button title="Retry" variant="outline" onPress={steps.refresh} />
      </Card>
    );
  }

  // ── Ready ─────────────────────────────────────────────────────────────────
  const dob = profile?.date_of_birth ?? null;
  const goalType = goal?.goal_type ?? null;
  const age = ageFromDob(dob);

  // Compute target only when we have a goal.
  const targetResult = goalType ? computeStepTarget(goalType, dob, steps.history) : null;
  const noTarget = !goalType || (targetResult?.kind === "no_target");

  const targetSteps =
    targetResult?.kind === "ramp" ? targetResult.steps :
    targetResult?.kind === "final" ? targetResult.steps :
    null;

  const provisional = targetResult?.kind === "final" && targetResult.provisional;
  const whyLine = goalType && targetResult ? whyThisTarget(goalType, targetResult, age) : null;

  const todaySteps = steps.today; // null = no data

  return (
    <Card>
      {/* Header */}
      <View style={styles.row}>
        <T bold size={16}>Steps today</T>
        {goalType ? (
          <T muted size={12}>{GOAL_LABEL[goalType] ?? goalType}</T>
        ) : null}
      </View>

      {/* Main count */}
      <View style={styles.countRow}>
        <T bold size={32} color={c.primary}>
          {todaySteps !== null ? todaySteps.toLocaleString() : "—"}
        </T>
        {!noTarget && targetSteps !== null ? (
          <T muted size={14}>/ {targetSteps.toLocaleString()} goal</T>
        ) : null}
      </View>

      {/* No data notice */}
      {todaySteps === null ? (
        <T muted size={13}>No step data yet for today.</T>
      ) : null}

      {/* Progress bar — only when we have both steps and a target */}
      {!noTarget && targetSteps !== null && todaySteps !== null ? (
        <Bar
          label=""
          value={todaySteps}
          target={targetSteps}
          color={c.primary}
          unit="steps"
        />
      ) : null}

      {/* Under 13: no target notice */}
      {noTarget && goalType ? (
        <T muted size={12}>Step targets are not shown for users under 13.</T>
      ) : null}

      {/* No goal set */}
      {!goalType ? (
        <T muted size={12}>Complete your profile to see a personalised step target.</T>
      ) : null}

      {/* Provisional badge */}
      {provisional ? (
        <T muted size={11}>Provisional — fewer than 4 days of step history.</T>
      ) : null}

      {/* Why this target */}
      {whyLine ? (
        <T muted size={11} color={c.muted}>{whyLine}</T>
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  countRow: { flexDirection: "row", alignItems: "baseline", gap: 8 },
});
