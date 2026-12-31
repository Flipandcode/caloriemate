"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ACTIVITY_LEVEL_LABELS, FITNESS_GOAL_LABELS } from "@/lib/nutrition/targets";
import type { OnboardingData } from "@/lib/validations/profile";
import {
  onboardingStep1Schema,
  onboardingStep2Schema,
  onboardingStep3Schema,
} from "@/lib/validations/profile";
import type { ActivityLevel, FitnessGoal, BiologicalSex, UnitSystem } from "@/types/database";
import { ArrowLeft, ArrowRight, CheckCircle2, Loader2 } from "lucide-react";

// ─── Constants ────────────────────────────────────────────────────────────────

const TOTAL_STEPS = 4;

const DIETARY_PREFERENCES = [
  "Vegetarian", "Vegan", "Jain", "Eggetarian",
  "Non-vegetarian", "Gluten-free", "Dairy-free", "Keto", "Low-carb",
];

const ALLERGIES = [
  "Nuts", "Dairy", "Gluten", "Shellfish", "Eggs", "Soy", "Fish", "Sesame",
];

const FOOD_PREFERENCES = [
  "Indian", "South Indian", "North Indian", "Mediterranean",
  "Chinese", "Continental", "Street food", "Home-cooked",
];

// ─── Helper: convert between metric and imperial ──────────────────────────────

function cmToFtIn(cm: number): { ft: number; inches: number } {
  const totalInches = cm / 2.54;
  return { ft: Math.floor(totalInches / 12), inches: Math.round(totalInches % 12) };
}

function ftInToCm(ft: number, inches: number): number {
  return Math.round((ft * 12 + inches) * 2.54 * 10) / 10;
}

function kgToLbs(kg: number): number {
  return Math.round(kg * 2.20462 * 10) / 10;
}

function lbsToKg(lbs: number): number {
  return Math.round((lbs / 2.20462) * 10) / 10;
}

// ─── Step components ──────────────────────────────────────────────────────────

interface StepProps {
  data: Partial<OnboardingData>;
  errors: Record<string, string>;
  onChange: (updates: Partial<OnboardingData>) => void;
}

// ── DOB picker helpers ────────────────────────────────────────────────────────

const MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function daysInMonth(month: number, year: number): number {
  return new Date(year, month, 0).getDate();
}

function parseDob(value: string): { year: string; month: string; day: string } {
  const [y = "", m = "", d = ""] = (value ?? "").split("-");
  return { year: y, month: m.replace(/^0/, ""), day: d.replace(/^0/, "") };
}

function formatDob(year: string, month: string, day: string): string | undefined {
  if (!year || !month || !day) return undefined;
  return `${year}-${month.padStart(2, "0")}-${day.padStart(2, "0")}`;
}

function DobPicker({ value, onChange, error }: {
  value: string | undefined;
  onChange: (val: string | undefined) => void;
  error?: string;
}) {
  const currentYear = new Date().getFullYear();
  const { year, month, day } = parseDob(value ?? "");

  const years = Array.from({ length: 100 }, (_, i) => String(currentYear - i));
  const months = MONTHS.map((m, i) => ({ label: m, value: String(i + 1) }));
  const maxDay = year && month ? daysInMonth(Number(month), Number(year)) : 31;
  const days = Array.from({ length: maxDay }, (_, i) => String(i + 1));

  const update = (nextYear: string, nextMonth: string, nextDay: string) => {
    // Clamp day if the month/year change makes it invalid.
    const max = nextYear && nextMonth ? daysInMonth(Number(nextMonth), Number(nextYear)) : 31;
    const clampedDay = nextDay && Number(nextDay) > max ? String(max) : nextDay;
    onChange(formatDob(nextYear, nextMonth, clampedDay));
  };

  return (
    <div className="space-y-1.5">
      <Label>
        Date of birth{" "}
        <span className="text-muted-foreground font-normal">(optional)</span>
      </Label>
      <div className="grid grid-cols-3 gap-2">
        {/* Day */}
        <Select value={day} onValueChange={(v) => update(year, month, v)}>
          <SelectTrigger aria-label="Day" aria-invalid={!!error}>
            <SelectValue placeholder="Day" />
          </SelectTrigger>
          <SelectContent className="max-h-60 overflow-y-auto">
            {days.map((d) => (
              <SelectItem key={d} value={d}>{d}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Month */}
        <Select value={month} onValueChange={(v) => update(year, v, day)}>
          <SelectTrigger aria-label="Month" aria-invalid={!!error}>
            <SelectValue placeholder="Month" />
          </SelectTrigger>
          <SelectContent className="max-h-60 overflow-y-auto">
            {months.map(({ label, value: v }) => (
              <SelectItem key={v} value={v}>{label}</SelectItem>
            ))}
          </SelectContent>
        </Select>

        {/* Year */}
        <Select value={year} onValueChange={(v) => update(v, month, day)}>
          <SelectTrigger aria-label="Year" aria-invalid={!!error}>
            <SelectValue placeholder="Year" />
          </SelectTrigger>
          <SelectContent className="max-h-60 overflow-y-auto">
            {years.map((y) => (
              <SelectItem key={y} value={y}>{y}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
      <p className="text-xs text-muted-foreground">
        Used for more accurate calorie calculations.
      </p>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────

function Step1BasicInfo({ data, errors, onChange }: StepProps) {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold">Let&apos;s get to know you</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          We&apos;ll use this to personalize your experience.
        </p>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="first_name">First name *</Label>
        <Input
          id="first_name"
          placeholder="Your first name"
          value={data.first_name ?? ""}
          onChange={(e) => onChange({ first_name: e.target.value })}
          aria-invalid={!!errors.first_name}
        />
        {errors.first_name && <p className="text-xs text-destructive">{errors.first_name}</p>}
      </div>

      <DobPicker
        value={data.date_of_birth}
        onChange={(val) => onChange({ date_of_birth: val })}
        error={errors.date_of_birth}
      />

      <div className="space-y-2">
        <Label>
          Biological sex{" "}
          <span className="text-muted-foreground font-normal">(optional)</span>
        </Label>
        <p className="text-xs text-muted-foreground">
          Used for calorie estimation only. You can skip this.
        </p>
        <RadioGroup
          value={data.biological_sex ?? "skip"}
          onValueChange={(v) =>
            onChange({ biological_sex: v === "skip" ? undefined : (v as BiologicalSex) })
          }
          className="flex gap-4"
        >
          {[
            { value: "male", label: "Male" },
            { value: "female", label: "Female" },
            { value: "skip", label: "Prefer not to say" },
          ].map(({ value, label }) => (
            <div key={value} className="flex items-center gap-2">
              <RadioGroupItem value={value} id={`sex-${value}`} />
              <Label htmlFor={`sex-${value}`} className="font-normal cursor-pointer">
                {label}
              </Label>
            </div>
          ))}
        </RadioGroup>
      </div>

      <div className="space-y-2">
        <Label>Units</Label>
        <RadioGroup
          value={data.unit_system ?? "metric"}
          onValueChange={(v) => onChange({ unit_system: v as UnitSystem })}
          className="flex gap-4"
        >
          {[
            { value: "metric", label: "Metric (kg, cm)" },
            { value: "imperial", label: "Imperial (lbs, ft)" },
          ].map(({ value, label }) => (
            <div key={value} className="flex items-center gap-2">
              <RadioGroupItem value={value} id={`unit-${value}`} />
              <Label htmlFor={`unit-${value}`} className="font-normal cursor-pointer">
                {label}
              </Label>
            </div>
          ))}
        </RadioGroup>
      </div>
    </div>
  );
}

function Step2Measurements({ data, errors, onChange }: StepProps) {
  const isImperial = data.unit_system === "imperial";

  // Local imperial state for display
  const [ftIn, setFtIn] = useState(() => {
    if (data.height_cm) return cmToFtIn(data.height_cm);
    return { ft: 5, inches: 7 };
  });

  const handleHeightChange = (ft: number, inches: number) => {
    setFtIn({ ft, inches });
    onChange({ height_cm: ftInToCm(ft, inches) });
  };

  const displayWeight = (kg?: number | null) =>
    isImperial && kg ? kgToLbs(kg).toString() : (kg?.toString() ?? "");

  const handleWeightChange = (raw: string, field: "weight_kg" | "target_weight_kg") => {
    const num = parseFloat(raw);
    if (isNaN(num)) {
      onChange({ [field]: undefined });
      return;
    }
    onChange({ [field]: isImperial ? lbsToKg(num) : num });
  };

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold">Your measurements</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          These help calculate accurate calorie targets. All fields are optional.
        </p>
      </div>

      {/* Height */}
      <div className="space-y-1.5">
        <Label>Height</Label>
        {isImperial ? (
          <div className="flex gap-2">
            <div className="flex-1">
              <Input
                type="number"
                placeholder="ft"
                value={ftIn.ft}
                min={1}
                max={8}
                onChange={(e) =>
                  handleHeightChange(parseInt(e.target.value) || 0, ftIn.inches)
                }
              />
              <span className="mt-1 block text-xs text-muted-foreground text-center">ft</span>
            </div>
            <div className="flex-1">
              <Input
                type="number"
                placeholder="in"
                value={ftIn.inches}
                min={0}
                max={11}
                onChange={(e) =>
                  handleHeightChange(ftIn.ft, parseInt(e.target.value) || 0)
                }
              />
              <span className="mt-1 block text-xs text-muted-foreground text-center">in</span>
            </div>
          </div>
        ) : (
          <Input
            type="number"
            placeholder="e.g. 170"
            value={data.height_cm ?? ""}
            onChange={(e) =>
              onChange({ height_cm: e.target.value ? parseFloat(e.target.value) : undefined })
            }
            aria-invalid={!!errors.height_cm}
          />
        )}
        {!isImperial && (
          <p className="text-xs text-muted-foreground">In centimetres</p>
        )}
        {errors.height_cm && <p className="text-xs text-destructive">{errors.height_cm}</p>}
      </div>

      {/* Current weight */}
      <div className="space-y-1.5">
        <Label htmlFor="weight">Current weight</Label>
        <Input
          id="weight"
          type="number"
          placeholder={isImperial ? "e.g. 154" : "e.g. 70"}
          value={displayWeight(data.weight_kg)}
          onChange={(e) => handleWeightChange(e.target.value, "weight_kg")}
          aria-invalid={!!errors.weight_kg}
        />
        <p className="text-xs text-muted-foreground">
          In {isImperial ? "pounds (lbs)" : "kilograms (kg)"}
        </p>
        {errors.weight_kg && <p className="text-xs text-destructive">{errors.weight_kg}</p>}
      </div>

      {/* Target weight */}
      <div className="space-y-1.5">
        <Label htmlFor="target_weight">
          Target weight{" "}
          <span className="text-muted-foreground font-normal">(optional)</span>
        </Label>
        <Input
          id="target_weight"
          type="number"
          placeholder={isImperial ? "e.g. 140" : "e.g. 65"}
          value={displayWeight(data.target_weight_kg)}
          onChange={(e) => handleWeightChange(e.target.value, "target_weight_kg")}
          aria-invalid={!!errors.target_weight_kg}
        />
        {errors.target_weight_kg && (
          <p className="text-xs text-destructive">{errors.target_weight_kg}</p>
        )}
      </div>
    </div>
  );
}

function Step3Goals({ data, errors, onChange }: StepProps) {
  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold">Your goal</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          We&apos;ll set your calorie and macro targets based on this.
        </p>
      </div>

      <div className="space-y-2">
        <Label>What&apos;s your primary goal? *</Label>
        <RadioGroup
          value={data.goal_type ?? ""}
          onValueChange={(v) => onChange({ goal_type: v as FitnessGoal })}
        >
          {(Object.entries(FITNESS_GOAL_LABELS) as [FitnessGoal, string][]).map(
            ([value, label]) => (
              <label
                key={value}
                className={`flex cursor-pointer items-center gap-3 rounded-lg border p-4 transition-colors ${
                  data.goal_type === value
                    ? "border-primary bg-primary/5"
                    : "hover:bg-muted/50"
                }`}
              >
                <RadioGroupItem value={value} id={`goal-${value}`} />
                <div>
                  <div className="font-medium">{label}</div>
                  <div className="text-xs text-muted-foreground">
                    {value === "lose_weight" && "Reduce body fat with a calorie deficit"}
                    {value === "gain_muscle" && "Build lean muscle with a calorie surplus"}
                    {value === "maintain_weight" && "Stay at your current weight"}
                  </div>
                </div>
              </label>
            ),
          )}
        </RadioGroup>
        {errors.goal_type && <p className="text-xs text-destructive">{errors.goal_type}</p>}
      </div>

      <div className="space-y-1.5">
        <Label htmlFor="activity_level">Activity level *</Label>
        <Select
          value={data.activity_level ?? ""}
          onValueChange={(v) => onChange({ activity_level: v as ActivityLevel })}
        >
          <SelectTrigger id="activity_level" aria-invalid={!!errors.activity_level}>
            <SelectValue placeholder="Select your activity level" />
          </SelectTrigger>
          <SelectContent>
            {(Object.entries(ACTIVITY_LEVEL_LABELS) as [ActivityLevel, string][]).map(
              ([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ),
            )}
          </SelectContent>
        </Select>
        {errors.activity_level && (
          <p className="text-xs text-destructive">{errors.activity_level}</p>
        )}
      </div>
    </div>
  );
}

function Step4Preferences({ data, onChange }: StepProps) {
  const toggle = (
    field: "dietary_preferences" | "allergies" | "food_preferences",
    value: string,
  ) => {
    const current = (data[field] as string[]) ?? [];
    const updated = current.includes(value)
      ? current.filter((v) => v !== value)
      : [...current, value];
    onChange({ [field]: updated });
  };

  const CheckboxGroup = ({
    label,
    items,
    field,
  }: {
    label: string;
    items: string[];
    field: "dietary_preferences" | "allergies" | "food_preferences";
  }) => (
    <div className="space-y-2">
      <Label>{label}</Label>
      <div className="flex flex-wrap gap-2">
        {items.map((item) => {
          const checked = ((data[field] as string[]) ?? []).includes(item);
          return (
            <button
              key={item}
              type="button"
              onClick={() => toggle(field, item)}
              className={`rounded-full border px-3 py-1 text-sm transition-colors ${
                checked
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border hover:bg-muted"
              }`}
            >
              {item}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold">Food preferences</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          Optional — helps us give better suggestions. Skip anything that doesn&apos;t apply.
        </p>
      </div>

      <CheckboxGroup
        label="Dietary preferences"
        items={DIETARY_PREFERENCES}
        field="dietary_preferences"
      />
      <CheckboxGroup
        label="Allergies & intolerances"
        items={ALLERGIES}
        field="allergies"
      />
      <CheckboxGroup
        label="Cuisine preferences"
        items={FOOD_PREFERENCES}
        field="food_preferences"
      />
    </div>
  );
}

// ─── Main wizard ──────────────────────────────────────────────────────────────

export function OnboardingWizard() {
  const router = useRouter();
  const [step, setStep] = useState(1);
  const [data, setData] = useState<Partial<OnboardingData>>({
    unit_system: "metric",
    dietary_preferences: [],
    allergies: [],
    food_preferences: [],
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const updateData = (updates: Partial<OnboardingData>) => {
    setData((prev) => ({ ...prev, ...updates }));
    // Clear errors for changed fields
    const clearedErrors = { ...errors };
    Object.keys(updates).forEach((k) => delete clearedErrors[k]);
    setErrors(clearedErrors);
  };

  const validateStep = (): boolean => {
    let result;
    switch (step) {
      case 1:
        result = onboardingStep1Schema.safeParse(data);
        break;
      case 2:
        result = onboardingStep2Schema.safeParse(data);
        break;
      case 3:
        result = onboardingStep3Schema.safeParse(data);
        break;
      default:
        return true;
    }

    if (!result.success) {
      const errs: Record<string, string> = {};
      result.error.issues.forEach((issue) => {
        const field = issue.path[0] as string;
        if (!errs[field]) errs[field] = issue.message;
      });
      setErrors(errs);
      return false;
    }

    setErrors({});
    return true;
  };

  const handleNext = () => {
    if (!validateStep()) return;
    setStep((s) => Math.min(s + 1, TOTAL_STEPS));
  };

  const handleBack = () => {
    setErrors({});
    setStep((s) => Math.max(s - 1, 1));
  };

  const handleSubmit = async () => {
    if (!validateStep()) return;
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const res = await fetch("/api/profile/onboarding", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });

      const json = await res.json() as { data: unknown; error: { message: string } | null };

      if (!res.ok || json.error) {
        throw new Error(json.error?.message ?? "Something went wrong");
      }

      router.push("/dashboard");
      router.refresh();
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : "Failed to save your profile");
    } finally {
      setIsSubmitting(false);
    }
  };

  const stepProps: StepProps = { data, errors, onChange: updateData };
  const progress = ((step - 1) / TOTAL_STEPS) * 100;

  return (
    <div className="mx-auto w-full max-w-lg">
      {/* Header */}
      <div className="mb-8 text-center">
        <span className="text-2xl font-bold text-primary">CalorieMate</span>
        <p className="mt-1 text-sm text-muted-foreground">
          Step {step} of {TOTAL_STEPS}
        </p>
      </div>

      {/* Progress bar */}
      <Progress value={progress} className="mb-8" />

      {/* Step content */}
      <div className="rounded-xl border bg-card p-6 shadow-sm">
        {step === 1 && <Step1BasicInfo {...stepProps} />}
        {step === 2 && <Step2Measurements {...stepProps} />}
        {step === 3 && <Step3Goals {...stepProps} />}
        {step === 4 && <Step4Preferences {...stepProps} />}

        {submitError && (
          <div className="mt-4 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
            {submitError}
          </div>
        )}

        {/* Navigation */}
        <div className="mt-6 flex justify-between gap-3">
          {step > 1 ? (
            <Button variant="outline" onClick={handleBack} disabled={isSubmitting}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back
            </Button>
          ) : (
            <div />
          )}

          {step < TOTAL_STEPS ? (
            <Button onClick={handleNext}>
              Continue
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          ) : (
            <Button onClick={handleSubmit} disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving…
                </>
              ) : (
                <>
                  <CheckCircle2 className="mr-2 h-4 w-4" />
                  Finish setup
                </>
              )}
            </Button>
          )}
        </div>
      </div>

      {/* Skip notice */}
      <p className="mt-4 text-center text-xs text-muted-foreground">
        You can update any of this later in your profile settings.
      </p>
    </div>
  );
}
