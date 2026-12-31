import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { Trash2 } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Alert, Image, Linking, Pressable } from "react-native";
import { useAnalyze, useFoodSearch, useLogMeal, useQuickFoods, useSavedMealActions } from "@/lib/queries";
import type { Analysis, FoodResult, MealType, NewItem } from "@/lib/types";
import { localDate, MEAL_LABELS, MEAL_TYPES, mealForNow, toNumber } from "@/lib/util";
import { Button, Card, Chips, Field, Grow, IconButton, Loading, Notice, Row, Screen, T, useColors } from "@/ui";

type Tab = "search" | "photo" | "describe" | "saved";

interface Draft {
  key: string;
  name: string;
  grams: string;
  prep: string;
  ingredients: string;
  confidence: number;
  inputType: "image" | "text";
  warning?: { note: string; suggestedWeightGrams: number; weightIsEstimatedDefault: boolean };
}

const toDrafts = ({ analysis, portionWarnings }: Analysis, inputType: "image" | "text"): Draft[] =>
  analysis.items.map((item, i) => ({
    key: String(i),
    name: item.food_name,
    grams: String(Math.round(item.estimated_weight_grams)),
    prep: item.preparation_method ?? "",
    ingredients: item.ingredients_note ?? "",
    confidence: item.confidence,
    inputType,
    warning: portionWarnings.find((w) => w.food_name.toLowerCase() === item.food_name.toLowerCase()),
  }));

/** Resize and re-encode: keeps the upload well under the server's request limit and converts HEIC. */
async function prepare(asset: ImagePicker.ImagePickerAsset) {
  const context = ImageManipulator.ImageManipulator.manipulate(asset.uri);
  if (Math.max(asset.width, asset.height) > 1280) {
    context.resize(asset.width >= asset.height ? { width: 1280 } : { height: 1280 });
  }
  const image = await context.renderAsync();
  const out = await image.saveAsync({ format: ImageManipulator.SaveFormat.JPEG, compress: 0.7, base64: true });
  if (!out.base64) throw new Error("Couldn't read that image.");
  return { uri: out.uri, base64: out.base64 };
}

export default function AddFood() {
  const c = useColors();
  const params = useLocalSearchParams() as { meal?: MealType; date?: string; tab?: Tab };
  const [date] = useState(params.date ?? localDate());
  const [meal, setMeal] = useState<MealType>(params.meal ?? mealForNow());
  const [tab, setTab] = useState<Tab>(params.tab ?? "search");

  const [text, setText] = useState("");
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<{ food: FoodResult; grams: string } | null>(null);
  const [description, setDescription] = useState("");
  const [photo, setPhoto] = useState<{ uri: string; base64: string } | null>(null);
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [result, setResult] = useState<Analysis["analysis"] | null>(null);
  const [analysisId, setAnalysisId] = useState<string | undefined>(undefined);
  // Stable per-review-session key — reused on retry so the server's idempotency
  // guard recognises duplicate submissions and skips already-inserted items.
  const [submitKey, setSubmitKey] = useState<string>(() =>
    `mob-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`.slice(0, 40),
  );

  useEffect(() => {
    const timer = setTimeout(() => setQuery(text.trim()), 350);
    return () => clearTimeout(timer);
  }, [text]);

  const search = useFoodSearch(query);
  const quick = useQuickFoods();
  const analyze = useAnalyze();
  const log = useLogMeal();
  const { remove } = useSavedMealActions();

  const save = (items: NewItem[]) =>
    log.mutate(
      { meal_type: meal, meal_date: date, items },
      {
        onSuccess: (saved) => {
          // The server records 0 kcal when neither the food database nor the AI can price an item.
          const names = new Set(items.map((i) => i.food_name.trim()));
          const zero = saved.items.filter((i) => names.has(i.food_name) && Number(i.calories_kcal) === 0);
          if (zero.length) Alert.alert("Check these entries", `Saved with 0 kcal: ${zero.map((i) => i.food_name).join(", ")}`);
          router.back();
        },
      },
    );

  const run = (body: Record<string, unknown>, inputType: "image" | "text") =>
    analyze.mutate(body, {
      onSuccess: (data) => {
        setResult(data.analysis);
        setAnalysisId(data.analysisId);
        setDrafts(toDrafts(data, inputType));
      },
    });

  const pick = async (camera: boolean) => {
    try {
      if (camera) {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        if (!permission.granted) {
          Alert.alert("Camera access is off", "Allow it in Settings to photograph food.", [
            { text: "Not now", style: "cancel" },
            { text: "Open Settings", onPress: () => void Linking.openSettings() },
          ]);
          return;
        }
      }
      const launch = camera ? ImagePicker.launchCameraAsync : ImagePicker.launchImageLibraryAsync;
      const picked = await launch({ mediaTypes: ["images"], quality: 1 });
      if (picked.canceled) return;
      setPhoto(await prepare(picked.assets[0]!));
      analyze.reset();
    } catch (e) {
      Alert.alert("Couldn't get the photo", (e as Error).message);
    }
  };

  const mealChips = <Chips options={MEAL_TYPES.map((m) => ({ value: m, label: MEAL_LABELS[m] }))} selected={[meal]} onPress={setMeal} />;

  // ── Review: nothing is saved until the user confirms ──────────────────────
  if (drafts && result) {
    const update = (key: string, patch: Partial<Draft>) => setDrafts(drafts.map((d) => (d.key === key ? { ...d, ...patch } : d)));
    const valid = drafts.length > 0 && drafts.every((d) => {
      const g = toNumber(d.grams);
      return d.name.trim() && g !== undefined && g > 0 && g <= 5000;
    });
    return (
      <Screen edges={false}>
        <T size={20} bold>{result.meal_name}</T>
        <T muted>Check each item. Nothing is saved until you confirm.</T>
        {result.analysis_notes ? <Notice>{result.analysis_notes}</Notice> : null}
        {result.missing_info_questions.length ? <Notice>{result.missing_info_questions.join("\n")}</Notice> : null}
        {drafts.map((d) => (
          <Card key={d.key}>
            <Row>
              <Grow><Field value={d.name} placeholder="Food name" maxLength={200} onChangeText={(name) => update(d.key, { name, warning: undefined })} /></Grow>
              <IconButton label="Remove item" onPress={() => setDrafts(drafts.filter((x) => x.key !== d.key))}><Trash2 size={20} color={c.danger} /></IconButton>
            </Row>
            <Field label="Portion (grams)" value={d.grams} keyboardType="decimal-pad" onChangeText={(grams) => update(d.key, { grams })} />
            <Row>
              {[0.5, 0.75, 1.25, 1.5].map((f) => (
                <Button key={f} title={`×${f}`} variant="outline" onPress={() => update(d.key, { grams: String(Math.round((toNumber(d.grams) ?? 0) * f)) })} />
              ))}
            </Row>
            <Field label="Preparation" value={d.prep} maxLength={200} onChangeText={(prep) => update(d.key, { prep })} />
            <Field label="Ingredients" value={d.ingredients} maxLength={250} onChangeText={(ingredients) => update(d.key, { ingredients })} />
            <T muted size={12}>AI confidence {Math.round(d.confidence * 100)}%</T>
            {d.warning ? (
              <>
                <Notice>{d.warning.note}</Notice>
                <Button title={`Use ${d.warning.suggestedWeightGrams} g`} variant="ghost"
                  onPress={() => update(d.key, { grams: String(d.warning!.suggestedWeightGrams), warning: undefined })} />
              </>
            ) : null}
          </Card>
        ))}
        <Button title="Add another item" variant="outline"
          onPress={() => setDrafts([...drafts, { key: `new-${Date.now()}`, name: "", grams: "100", prep: "", ingredients: "", confidence: 1 }])} />
        {mealChips}
        <Button title={`Confirm and save ${drafts.length} item${drafts.length === 1 ? "" : "s"}`} disabled={!valid} loading={log.isPending}
          onPress={() => save(drafts.map((d) => ({
            food_name: d.name.trim(),
            quantity_g: toNumber(d.grams)!,
            // Sent separately (payload parity with web); the server combines
            // them for addon parsing under the bound provenance rules.
            preparation_notes: d.prep.trim() || null,
            ingredients_note: d.ingredients.trim() || null,
            analysis_input_type: d.inputType,
          })), submitKey, analysisId)} />
        <Button title="Discard" variant="ghost" onPress={() => {
          setDrafts(null); setResult(null);
          // Fresh key so the next session is independent.
          setSubmitKey(`mob-${Math.random().toString(36).slice(2, 10)}-${Date.now().toString(36)}`.slice(0, 40));
        }} />
      </Screen>
    );
  }

  const grams = toNumber(picked?.grams ?? "");
  return (
    <Screen edges={false}>
      {mealChips}
      <Chips
        options={[{ value: "search", label: "Search" }, { value: "photo", label: "Photo" }, { value: "describe", label: "Describe" }, { value: "saved", label: "Saved" }]}
        selected={[tab]}
        onPress={(t) => { setTab(t); analyze.reset(); }}
      />

      {tab === "search" && picked ? (
        <Card>
          <T bold>{picked.food.name}</T>
          <Field label="Amount (grams)" value={picked.grams} keyboardType="decimal-pad" onChangeText={(g) => setPicked({ ...picked, grams: g })} />
          <T muted>≈ {Math.round((picked.food.calories_per_100g * (grams ?? 0)) / 100)} kcal</T>
          {picked.food.source === "usda" ? <Notice>This is a USDA result that isn't in your food database yet, so the saved calories may differ from this preview.</Notice> : null}
          <Button title={`Add to ${MEAL_LABELS[meal]}`} disabled={!grams || grams <= 0 || grams > 5000} loading={log.isPending}
            onPress={() => save([{
              food_item_id: picked.food.id.startsWith("usda-") ? undefined : picked.food.id,
              food_name: picked.food.name.slice(0, 200),
              quantity_g: grams!,
            }])} />
          <Button title="Back to results" variant="ghost" onPress={() => setPicked(null)} />
        </Card>
      ) : null}

      {tab === "search" && !picked ? (
        <>
          <Field value={text} onChangeText={setText} placeholder="Search food (e.g. roti, chicken, banana)" autoCorrect={false} maxLength={100} />
          {search.isFetching ? <Loading /> : null}
          {search.error ? <Notice>{search.error.message}</Notice> : null}
          {search.data?.length === 0 ? <T muted center>No results for “{query}”.</T> : null}
          {search.data?.map((food) => (
            <Pressable key={food.id} accessibilityRole="button"
              onPress={() => setPicked({ food, grams: String(Math.round(Number(food.serving_size_g ?? 100))) })}>
              <Card>
                <T bold>{food.name}</T>
                <T muted size={12}>
                  {Math.round(food.calories_per_100g)} kcal/100 g · P {Math.round(food.protein_per_100g)} · C {Math.round(food.carbs_per_100g)} · F {Math.round(food.fat_per_100g)}
                  {food.brand ? ` · ${food.brand}` : ""}
                </T>
              </Card>
            </Pressable>
          ))}
        </>
      ) : null}

      {tab === "photo" ? (
        <>
          <Row>
            <Grow><Button title="Take photo" onPress={() => void pick(true)} disabled={analyze.isPending} /></Grow>
            <Grow><Button title="Gallery" variant="outline" onPress={() => void pick(false)} disabled={analyze.isPending} /></Grow>
          </Row>
          {photo ? (
            <>
              <Image source={{ uri: photo.uri }} style={{ width: "100%", height: 260, borderRadius: 14 }} accessibilityLabel="Selected food photo" />
              <Button title="Analyse with AI" loading={analyze.isPending}
                onPress={() => run({ type: "image", imageBase64: photo.base64, mimeType: "image/jpeg", mealType: meal }, "image")} />
            </>
          ) : null}
          <T muted size={12}>Your photo is sent to CalorieMate's server and its AI provider for analysis.</T>
        </>
      ) : null}

      {tab === "describe" ? (
        <>
          <Field multiline value={description} onChangeText={setDescription} maxLength={1000} placeholder="e.g. 2 rotis, 1 bowl dal, 150g paneer bhurji" />
          <Button title="Analyse with AI" loading={analyze.isPending} disabled={description.trim().length < 3}
            onPress={() => run({ type: "text", description: description.trim() }, "text")} />
        </>
      ) : null}

      {analyze.error ? <Notice>{analyze.error.message}</Notice> : null}

      {tab === "saved" ? (
        <>
          {quick.isPending ? <Loading /> : null}
          {quick.error ? <Notice>{quick.error.message}</Notice> : null}
          <T bold>Saved meals</T>
          {quick.data?.saved.length === 0 ? <T muted>Tap the bookmark on a meal in your Diary to save it.</T> : null}
          {quick.data?.saved.map((s) => (
            <Card key={s.id}>
              <Row>
                <Grow><T>{s.name}</T><T muted size={12}>{Math.round(Number(s.total_calories_kcal))} kcal</T></Grow>
                <IconButton label="Delete saved meal" onPress={() => remove.mutate(s.id)}><Trash2 size={18} color={c.muted} /></IconButton>
                <Button title="Add" disabled={log.isPending} onPress={() => save(s.meal_items.map((i) => ({
                  food_item_id: i.food_item_id ?? undefined, food_name: i.food_name, quantity_g: Number(i.quantity_g),
                })))} />
              </Row>
            </Card>
          ))}
          <T bold>Frequently logged</T>
          {quick.data?.frequent.map(({ count, ...item }) => (
            <Card key={item.food_name}>
              <Row>
                <Grow><T>{item.food_name}</T><T muted size={12}>{Math.round(item.quantity_g)} g · logged {count}×</T></Grow>
                <Button title="Add" disabled={log.isPending} onPress={() => save([item])} />
              </Row>
            </Card>
          ))}
        </>
      ) : null}
    </Screen>
  );
}
