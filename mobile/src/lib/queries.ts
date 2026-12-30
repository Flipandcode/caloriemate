// Server state. Business logic goes through the web app's API; plain reads and writes that the
// web app also does directly (water) or that have no API (saved meals) use Supabase under RLS.
import { QueryClient, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Alert } from "react-native";
import { api } from "./api";
import { useAuth } from "./auth";
import { supabase } from "./supabase";
import type {
  Analysis, Dashboard, FitnessGoal, FoodResult, Meal, MealItem, MealType, NewItem, Profile, Progress, SavedMeal, Targets,
} from "./types";
import { dayBounds, frequentFoods } from "./util";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1 },
    mutations: { onError: (e) => Alert.alert("Something went wrong", e.message) },
  },
});

export const useUserId = () => useAuth((s) => s.session?.user.id);

/** Read directly (RLS) so the onboarding gate does not depend on the API. */
export function useProfile() {
  const id = useUserId();
  return useQuery({
    queryKey: ["profile", id],
    enabled: !!id,
    queryFn: async () => {
      const { data, error } = await supabase.from("profiles").select("*").eq("id", id!).single();
      if (error) throw new Error(error.message);
      return data as Profile;
    },
  });
}

export const useAccount = () =>
  useQuery({
    queryKey: ["account", useUserId()],
    queryFn: () => api<{ profile: Profile; goal: FitnessGoal | null; targets: Targets | null }>("/api/profile"),
  });

export const useDashboard = (date: string) =>
  useQuery({
    queryKey: ["dashboard", useUserId(), date],
    queryFn: () => api<Dashboard>(`/api/dashboard?date=${date}`),
  });

export const useProgress = (range: string) =>
  useQuery({ queryKey: ["progress", useUserId(), range], queryFn: () => api<Progress>(`/api/progress?range=${range}`) });

export const useFoodSearch = (query: string) =>
  useQuery({
    queryKey: ["foods", useUserId(), query],
    enabled: query.length >= 2,
    queryFn: () => api<FoodResult[]>("/api/food/search", { method: "POST", body: { query } }),
  });

export const useAnalyze = () =>
  useMutation({
    mutationFn: (body: Record<string, unknown>) =>
      api<Analysis>("/api/food/analyze", { method: "POST", body, timeoutMs: 90_000 }),
  });

/** Refreshes everything that depends on logged data. */
export function useRefresh() {
  const client = useQueryClient();
  return () => client.invalidateQueries({ predicate: (q) => q.queryKey[0] !== "foods" });
}

export function useLogMeal() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (body: {
      meal_type: MealType;
      meal_date: string;
      items: NewItem[];
      /** Analysis log row id — server-side provenance binding (H2). */
      analysis_id?: string;
      /** Client-generated retry guard — prevents duplicate items (H6). */
      idempotency_key?: string;
    }) =>
      api<Meal>("/api/meals", { method: "POST", body, timeoutMs: 90_000 }),
    onSettled: refresh,
  });
}

export function useDeleteMeal() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (mealId: string) => api(`/api/meals/${mealId}`, { method: "DELETE" }),
    onSettled: refresh,
  });
}

/** Removes an item, or re-adds it with a new weight so the server recalculates its nutrition. */
export function useChangeItem() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: async ({ item, quantity_g }: { item: MealItem; quantity_g?: number }) => {
      const base = `/api/meals/${item.meal_id}/items`;
      // Add first: if this fails, the original entry is still there.
      if (quantity_g) {
        await api(base, {
          method: "POST",
          body: {
            food_item_id: item.food_item_id ?? undefined,
            food_name: item.food_name,
            quantity_g,
            preparation_notes: item.preparation_notes,
            ingredient_notes: item.ingredient_notes ?? null,
            // Forward the stored provenance so image-authored preparation notes
            // are not re-applied as user-confirmed addon calories.
            analysis_input_type: item.analysis_input_type ?? undefined,
            // Retry guard: a repeated submit of THIS edit resolves to the same
            // key, so the server's unique index turns the retry into a no-op.
            submission_key: `edit-${item.id}-${quantity_g}`.slice(0, 64),
          },
        });
      }
      await api(`${base}/${item.id}`, { method: "DELETE" });
    },
    onSettled: refresh,
  });
}

export function useWater(date: string) {
  const id = useUserId();
  const refresh = useRefresh();
  const total = useQuery({
    queryKey: ["water", id, date],
    queryFn: async () => {
      const { from, to } = dayBounds(date);
      const { data, error } = await supabase
        .from("water_logs").select("amount_ml").eq("user_id", id!).gte("logged_at", from).lt("logged_at", to);
      if (error) throw new Error(error.message);
      return (data ?? []).reduce((sum, r) => sum + Number(r.amount_ml), 0);
    },
  });
  const add = useMutation({
    mutationFn: async (amount_ml: number) => {
      const { error } = await supabase.from("water_logs").insert({ user_id: id, amount_ml, logged_at: new Date().toISOString() });
      if (error) throw new Error(error.message);
    },
    onSettled: refresh,
  });
  return { total: total.data ?? 0, add };
}

export function useQuickFoods() {
  const id = useUserId();
  return useQuery({
    queryKey: ["quick", id],
    queryFn: async () => {
      const [saved, recent] = await Promise.all([
        supabase.from("saved_meals").select("id,name,meal_items,total_calories_kcal").eq("user_id", id!).order("created_at", { ascending: false }),
        supabase.from("meal_items").select("food_name,food_item_id,quantity_g").eq("user_id", id!).order("created_at", { ascending: false }).limit(300),
      ]);
      const error = saved.error ?? recent.error;
      if (error) throw new Error(error.message);
      return { saved: (saved.data ?? []) as SavedMeal[], frequent: frequentFoods(recent.data ?? []) };
    },
  });
}

export function useSavedMealActions() {
  const id = useUserId();
  const refresh = useRefresh();
  const save = useMutation({
    mutationFn: async (meal: Meal) => {
      const { error } = await supabase.from("saved_meals").insert({
        user_id: id,
        name: meal.items.map((i) => i.food_name).join(", ").slice(0, 80),
        meal_items: meal.items.map(({ food_item_id, food_name, quantity_g, calories_kcal, protein_g, carbs_g, fat_g }) => ({
          food_item_id, food_name, quantity_g: Number(quantity_g), calories_kcal, protein_g, carbs_g, fat_g,
        })),
        total_calories_kcal: meal.total_calories_kcal,
        total_protein_g: meal.total_protein_g,
        total_carbs_g: meal.total_carbs_g,
        total_fat_g: meal.total_fat_g,
      });
      if (error) throw new Error(error.message);
    },
    onSuccess: () => Alert.alert("Saved", "You'll find it under Add food → Saved."),
    onSettled: refresh,
  });
  const remove = useMutation({
    mutationFn: async (savedId: string) => {
      const { error } = await supabase.from("saved_meals").delete().eq("id", savedId);
      if (error) throw new Error(error.message);
    },
    onSettled: refresh,
  });
  return { save, remove };
}
