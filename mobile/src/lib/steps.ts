/**
 * Step-count reading layer.
 *
 * iOS  → expo-sensors Pedometer (getStepCountAsync)
 * Android → Health Connect aggregated totals (react-native-health-connect)
 *
 * Both paths return the same shape: steps for today and the last 7 days
 * (index 0 = yesterday, index 6 = 7 days ago).
 *
 * No background service — callers should refresh on foreground focus.
 */

import { Platform } from "react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { useFocusEffect } from "expo-router";

// ── Types ─────────────────────────────────────────────────────────────────────

export type StepStatus =
  | "idle"
  | "loading"
  | "ready"
  | "permission_denied"
  | "unavailable"       // sensor not present / Health Connect missing
  | "needs_install"     // Health Connect app needs to be installed/updated
  | "error";

export interface StepData {
  today: number | null;          // null = no data (never show 0)
  history: (number | null)[];    // last 7 days, index 0 = yesterday
  status: StepStatus;
  errorMessage: string | null;
}

const EMPTY: StepData = {
  today: null,
  history: [null, null, null, null, null, null, null],
  status: "idle",
  errorMessage: null,
};

// ── Date helpers ──────────────────────────────────────────────────────────────

function startOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0);
}

function endOfLocalDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
}

function daysAgo(n: number, from: Date = new Date()): Date {
  const d = new Date(from);
  d.setDate(d.getDate() - n);
  return d;
}

// ── iOS path ──────────────────────────────────────────────────────────────────

async function readStepsIOS(): Promise<StepData> {
  const { Pedometer } = await import("expo-sensors");

  const available = await Pedometer.isAvailableAsync();
  if (!available) {
    return { ...EMPTY, status: "unavailable", errorMessage: "Pedometer not available on this device." };
  }

  const perm = await Pedometer.requestPermissionsAsync();
  if (!perm.granted) {
    return { ...EMPTY, status: "permission_denied", errorMessage: "Motion & Fitness permission denied." };
  }

  const now = new Date();

  async function stepsForDay(d: Date): Promise<number | null> {
    try {
      const result = await Pedometer.getStepCountAsync(startOfLocalDay(d), endOfLocalDay(d));
      return result.steps > 0 ? result.steps : null;
    } catch {
      return null;
    }
  }

  const [today, ...historyRaw] = await Promise.all([
    stepsForDay(now),
    stepsForDay(daysAgo(1, now)),
    stepsForDay(daysAgo(2, now)),
    stepsForDay(daysAgo(3, now)),
    stepsForDay(daysAgo(4, now)),
    stepsForDay(daysAgo(5, now)),
    stepsForDay(daysAgo(6, now)),
    stepsForDay(daysAgo(7, now)),
  ]);

  return { today: today ?? null, history: historyRaw, status: "ready", errorMessage: null };
}

// ── Android path ──────────────────────────────────────────────────────────────

async function readStepsAndroid(): Promise<StepData> {
  const HC = await import("react-native-health-connect");
  const { SdkAvailabilityStatus } = HC;

  const sdkStatus = await HC.getSdkStatus();
  if (sdkStatus === SdkAvailabilityStatus.SDK_UNAVAILABLE) {
    return { ...EMPTY, status: "unavailable", errorMessage: "Health Connect is not available on this device." };
  }
  if (sdkStatus === SdkAvailabilityStatus.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) {
    return { ...EMPTY, status: "needs_install", errorMessage: "Health Connect needs to be installed or updated." };
  }

  const initialized = await HC.initialize();
  if (!initialized) {
    return { ...EMPTY, status: "unavailable", errorMessage: "Could not connect to Health Connect." };
  }

  const granted = await HC.requestPermission([{ accessType: "read", recordType: "Steps" }]);
  const hasSteps = granted.some((p) => "recordType" in p && p.recordType === "Steps");
  if (!hasSteps) {
    return { ...EMPTY, status: "permission_denied", errorMessage: "Steps permission not granted in Health Connect." };
  }

  const now = new Date();

  async function stepsForDay(d: Date): Promise<number | null> {
    try {
      const result = await HC.aggregateRecord({
        recordType: "Steps",
        timeRangeFilter: {
          operator: "between",
          startTime: startOfLocalDay(d).toISOString(),
          endTime: endOfLocalDay(d).toISOString(),
        },
      });
      const count = (result as { COUNT_TOTAL?: number }).COUNT_TOTAL ?? 0;
      return count > 0 ? count : null;
    } catch {
      return null;
    }
  }

  const [today, ...historyRaw] = await Promise.all([
    stepsForDay(now),
    stepsForDay(daysAgo(1, now)),
    stepsForDay(daysAgo(2, now)),
    stepsForDay(daysAgo(3, now)),
    stepsForDay(daysAgo(4, now)),
    stepsForDay(daysAgo(5, now)),
    stepsForDay(daysAgo(6, now)),
    stepsForDay(daysAgo(7, now)),
  ]);

  return { today: today ?? null, history: historyRaw, status: "ready", errorMessage: null };
}

// ── Hook ──────────────────────────────────────────────────────────────────────

export interface UseStepsResult extends StepData {
  enable: () => void;   // user-triggered: request permission and load
  refresh: () => void;
}

export function useSteps(): UseStepsResult {
  const [data, setData] = useState<StepData>({ ...EMPTY, status: "idle" });
  const enabledRef = useRef(false);

  const load = useCallback(async () => {
    setData((d) => ({ ...d, status: "loading" }));
    try {
      const result = Platform.OS === "ios" ? await readStepsIOS() : await readStepsAndroid();
      setData(result);
    } catch (err: unknown) {
      setData({
        ...EMPTY,
        status: "error",
        errorMessage: err instanceof Error ? err.message : "Could not read step data.",
      });
    }
  }, []);

  // Refresh on foreground focus only if the user has already enabled tracking.
  useFocusEffect(
    useCallback(() => {
      if (enabledRef.current) void load();
    }, [load]),
  );

  const enable = useCallback(() => {
    enabledRef.current = true;
    void load();
  }, [load]);

  const refresh = useCallback(() => {
    if (enabledRef.current) void load();
  }, [load]);

  return { ...data, enable, refresh };
}
