import { zodResolver } from "@hookform/resolvers/zod";
import DateTimePicker, { type DateTimePickerEvent } from "@react-native-community/datetimepicker";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { useForm, useWatch } from "react-hook-form";
import { Platform, Pressable, View } from "react-native";
import { Input } from "@/forms";
import { api } from "@/lib/api";
import { signOut } from "@/lib/auth";
import { ACTIVITY, ALLERGIES, CUISINES, DIETS, GOALS, asOptions, toggle } from "@/lib/options";
import { useAccount, useProfile } from "@/lib/queries";
import { onboardingSchema } from "@/lib/schemas";
import type { ActivityLevel, FitnessGoal, Goal, Profile, Sex, UnitSystem } from "@/lib/types";
import { kgToLb, lbToKg, toNumber } from "@/lib/util";
import { Button, Chips, Failed, Grow, Loading, Row, Screen, T, useColors } from "@/ui";

// ── DOB picker ────────────────────────────────────────────────────────────────

function DobField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const c = useColors();
  const [show, setShow] = useState(false);

  // Parse the stored YYYY-MM-DD string to a Date (or today as default).
  const parsed = value ? new Date(value) : null;
  const displayDate = parsed && !isNaN(parsed.getTime()) ? parsed : null;

  const handleChange = (_: DateTimePickerEvent, selected?: Date) => {
    // On Android the picker dismisses itself; on iOS we dismiss via a button.
    if (Platform.OS === "android") setShow(false);
    if (!selected) return;
    // Store as YYYY-MM-DD local date (not UTC).
    const y = selected.getFullYear();
    const m = String(selected.getMonth() + 1).padStart(2, "0");
    const d = String(selected.getDate()).padStart(2, "0");
    onChange(`${y}-${m}-${d}`);
  };

  const label = displayDate
    ? displayDate.toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" })
    : "Tap to select";

  const maxDate = new Date();
  maxDate.setFullYear(maxDate.getFullYear() - 5);
  const minDate = new Date();
  minDate.setFullYear(minDate.getFullYear() - 120);

  return (
    <View style={{ gap: 4 }}>
      <T size={13} bold>Date of birth (optional)</T>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="Select date of birth"
        onPress={() => setShow(true)}
        style={{
          borderWidth: 1,
          borderRadius: 10,
          borderColor: c.border,
          backgroundColor: c.card,
          minHeight: 46,
          paddingHorizontal: 12,
          justifyContent: "center",
        }}
      >
        <T color={displayDate ? c.text : c.muted}>{label}</T>
      </Pressable>

      {show && (
        <DateTimePicker
          mode="date"
          display={Platform.OS === "ios" ? "spinner" : "spinner"}
          value={displayDate ?? new Date(2000, 0, 1)}
          maximumDate={maxDate}
          minimumDate={minDate}
          onChange={handleChange}
        />
      )}
      {/* iOS: show a Done button to dismiss the inline spinner */}
      {show && Platform.OS === "ios" && (
        <Button title="Done" variant="outline" onPress={() => setShow(false)} />
      )}
    </View>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function Wizard({ profile, goal }: { profile: Profile; goal: FitnessGoal | null }) {
  const client = useQueryClient();
  const editing = profile.onboarding_completed;
  const [step, setStep] = useState(1);
  const [units, setUnits] = useState<UnitSystem>(profile.unit_system);
  const [sex, setSex] = useState<Sex | "skip">(profile.biological_sex ?? "skip");
  const [goalType, setGoal] = useState<Goal | undefined>(goal?.goal_type);
  const [activity, setActivity] = useState<ActivityLevel | undefined>(goal?.activity_level);
  const [diet, setDiet] = useState<string[]>(profile.dietary_preferences);
  const [allergies, setAllergies] = useState<string[]>(profile.allergies);
  const [cuisines, setCuisines] = useState<string[]>(profile.food_preferences);
  const [done, setDone] = useState(false);
  const imperial = units === "imperial";

  const show = (kg?: number | null) => (kg ? String(imperial ? kgToLb(Number(kg)) : Number(kg)) : "");
  const { control, trigger, getValues, setValue } = useForm({
    resolver: zodResolver(onboardingSchema(imperial)),
    defaultValues: {
      first_name: profile.first_name,
      date_of_birth: profile.date_of_birth ?? "",
      height: profile.height_cm ? String(imperial ? Math.round(Number(profile.height_cm) / 2.54) : Number(profile.height_cm)) : "",
      weight: show(profile.weight_kg),
      target_weight: show(goal?.target_weight_kg),
    },
  });
  const name = useWatch({ control, name: "first_name" });

  const changeUnits = (next: UnitSystem) => {
    if (next === units) return;
    const toImperial = next === "imperial";
    const h = toNumber(getValues("height"));
    if (h) setValue("height", String(Math.round(toImperial ? h / 2.54 : h * 2.54)));
    for (const key of ["weight", "target_weight"] as const) {
      const w = toNumber(getValues(key));
      if (w) setValue(key, String(toImperial ? kgToLb(w) : lbToKg(w)));
    }
    setUnits(next);
  };

  const save = useMutation({
    mutationFn: () => {
      const v = getValues();
      const kg = (text: string) => {
        const n = toNumber(text);
        return n === undefined ? undefined : imperial ? lbToKg(n) : n;
      };
      const h = toNumber(v.height);
      return api("/api/profile/onboarding", {
        method: "POST",
        body: {
          first_name: v.first_name.trim(),
          date_of_birth: v.date_of_birth || undefined,
          biological_sex: sex === "skip" ? undefined : sex,
          unit_system: units,
          height_cm: h === undefined ? undefined : imperial ? Math.round(h * 25.4) / 10 : h,
          weight_kg: kg(v.weight),
          target_weight_kg: kg(v.target_weight),
          goal_type: goalType,
          activity_level: activity,
          dietary_preferences: diet,
          allergies,
          food_preferences: cuisines,
        },
      });
    },
    onSuccess: async () => {
      await client.invalidateQueries();
      setDone(true);
    },
  });

  useEffect(() => {
    if (done) router.replace("/");
  }, [done]);

  const next = async () => {
    const fields = step === 1 ? (["first_name", "date_of_birth"] as const) : step === 2 ? (["height", "weight", "target_weight"] as const) : [];
    if (fields.length && !(await trigger(fields))) return;
    if (step < 4) setStep(step + 1);
    else save.mutate();
  };

  return (
    <Screen>
      <T muted>Step {step} of 4</T>
      {step === 1 && (
        <>
          <T size={24} bold>Let's get to know you</T>
          <Input control={control} name="first_name" label="First name" />
          <DobField value={getValues("date_of_birth")} onChange={(v) => setValue("date_of_birth", v)} />
          <T bold>Biological sex (optional, for calorie estimates)</T>
          <Chips options={[{ value: "male", label: "Male" }, { value: "female", label: "Female" }, { value: "skip", label: "Prefer not to say" }]} selected={[sex]} onPress={setSex} />
          <T bold>Units</T>
          <Chips options={[{ value: "metric", label: "kg, cm" }, { value: "imperial", label: "lb, inches" }]} selected={[units]} onPress={changeUnits} />
        </>
      )}
      {step === 2 && (
        <>
          <T size={24} bold>Your measurements</T>
          <T muted>All optional. They make your targets more accurate.</T>
          <Input control={control} name="height" label={imperial ? "Height (inches)" : "Height (cm)"} keyboardType="decimal-pad" />
          <Input control={control} name="weight" label={imperial ? "Current weight (lb)" : "Current weight (kg)"} keyboardType="decimal-pad" />
          <Input control={control} name="target_weight" label={imperial ? "Target weight (lb)" : "Target weight (kg)"} keyboardType="decimal-pad" />
        </>
      )}
      {step === 3 && (
        <>
          <T size={24} bold>Your goal</T>
          <Chips options={GOALS} selected={goalType ? [goalType] : []} onPress={setGoal} />
          <T bold>Activity level</T>
          <Chips options={ACTIVITY} selected={activity ? [activity] : []} onPress={setActivity} />
        </>
      )}
      {step === 4 && (
        <>
          <T size={24} bold>Food preferences</T>
          <T bold>Diet</T>
          <Chips options={asOptions(DIETS)} selected={diet} onPress={(v) => setDiet(toggle(diet, v))} />
          <T bold>Allergies and intolerances</T>
          <Chips options={asOptions(ALLERGIES)} selected={allergies} onPress={(v) => setAllergies(toggle(allergies, v))} />
          <T bold>Cuisines</T>
          <Chips options={asOptions(CUISINES)} selected={cuisines} onPress={(v) => setCuisines(toggle(cuisines, v))} />
        </>
      )}
      <Row>
        <Grow>
          {step > 1 ? <Button title="Back" variant="outline" onPress={() => setStep(step - 1)} />
            : editing ? <Button title="Cancel" variant="outline" onPress={() => router.back()} />
            : <Button title="Sign out" variant="ghost" onPress={() => void signOut()} />}
        </Grow>
        <Grow>
          <Button title={step < 4 ? "Continue" : "Finish"} onPress={() => void next()} loading={save.isPending}
            disabled={(step === 1 && !name.trim()) || (step === 3 && (!goalType || !activity))} />
        </Grow>
      </Row>
    </Screen>
  );
}

function Editing() {
  const account = useAccount();
  if (account.data) return <Wizard profile={account.data.profile} goal={account.data.goal} />;
  return (
    <Screen>{account.error ? <Failed error={account.error} retry={() => void account.refetch()} /> : <Loading />}</Screen>
  );
}

export default function Onboarding() {
  const profile = useProfile();
  // Freeze the mode at mount so finishing the wizard does not swap it out mid-save.
  const [editing] = useState(() => !!profile.data?.onboarding_completed);
  if (!profile.data) return null;
  return editing ? <Editing /> : <Wizard profile={profile.data} goal={null} />;
}
