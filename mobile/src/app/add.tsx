import * as ImageManipulator from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { router, useLocalSearchParams } from "expo-router";
import { Mic, MicOff, Trash2 } from "lucide-react-native";
import { useCallback, useState } from "react";
import { Alert, Image, Linking } from "react-native";
import { useAnalyze, useLogMeal } from "@/lib/queries";
import { useSpeechInput } from "@/lib/speech";
import type { Analysis, MealType, NewItem } from "@/lib/types";
import { localDate, MEAL_LABELS, MEAL_TYPES, mealForNow, toNumber } from "@/lib/util";
import { Button, Card, Chips, Field, Grow, IconButton, Notice, Row, Screen, T, useColors } from "@/ui";

type Tab = "photo" | "describe";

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
  const params = useLocalSearchParams() as { meal?: MealType; date?: string; tab?: Tab; locked?: string };
  const [date] = useState(params.date ?? localDate());
  // locked="1" means the user tapped + on a specific meal row — lock to that meal.
  const isLocked = params.locked === "1" && MEAL_TYPES.includes(params.meal as MealType);
  const [meal, setMeal] = useState<MealType>((params.meal as MealType) ?? mealForNow());
  const [tab, setTab] = useState<Tab>(params.tab === "photo" ? "photo" : "describe");

  const [description, setDescription] = useState("");
  const [photo, setPhoto] = useState<{ uri: string; base64: string } | null>(null);
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [result, setResult] = useState<Analysis["analysis"] | null>(null);
  const analyze = useAnalyze();
  const log = useLogMeal();

  const handleTranscript = useCallback((chunk: string) => {
    setDescription((prev) => {
      const joined = prev ? `${prev} ${chunk}` : chunk;
      return joined.slice(0, 1000);
    });
  }, []);
  const speech = useSpeechInput({ onTranscript: handleTranscript, maxLength: 1000 });

  const save = (items: NewItem[]) =>
    log.mutate(
      { meal_type: meal, meal_date: date, items },
      {
        onSuccess: (saved) => {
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

  // When opened from a specific meal's + button, show a locked label instead of editable chips.
  const mealChips = isLocked ? (
    <T muted size={13}>Adding to <T bold size={13}>{MEAL_LABELS[meal]}</T></T>
  ) : (
    <Chips options={MEAL_TYPES.map((m) => ({ value: m, label: MEAL_LABELS[m] }))} selected={[meal]} onPress={setMeal} />
  );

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
          onPress={() => setDrafts([...drafts, { key: `new-${Date.now()}`, name: "", grams: "100", prep: "", ingredients: "", confidence: 1, inputType: "text" }])} />
        {mealChips}
        <Button title={`Confirm and save ${drafts.length} item${drafts.length === 1 ? "" : "s"}`} disabled={!valid} loading={log.isPending}
          onPress={() => save(drafts.map((d) => ({
            food_name: d.name.trim(),
            quantity_g: toNumber(d.grams)!,
            preparation_notes: d.prep.trim() || null,
            ingredients_note: d.ingredients.trim() || null,
            analysis_input_type: d.inputType,
          })))} />
        <Button title="Discard" variant="ghost" onPress={() => {
          speech.stop();
          setDrafts(null); setResult(null);
        }} />
      </Screen>
    );
  }

  return (
    <Screen edges={false}>
      {mealChips}
      <Chips
        options={[{ value: "describe", label: "Describe" }, { value: "photo", label: "Photo" }]}
        selected={[tab]}
        onPress={(t) => { speech.stop(); setTab(t); analyze.reset(); }}
      />

      {tab === "describe" ? (
        <>
          <Field
            multiline
            value={speech.state === "listening" ? `${description}${speech.interimText ? ` ${speech.interimText}` : ""}` : description}
            onChangeText={setDescription}
            maxLength={1000}
            placeholder="e.g. 2 rotis, 1 bowl dal, 150g paneer bhurji"
          />
          <Button
            title={speech.state === "listening" ? "Stop listening" : "Speak your meal"}
            variant={speech.state === "listening" ? "danger" : "outline"}
            icon={speech.state === "listening"
              ? <MicOff size={18} color={c.danger} />
              : <Mic size={18} color={c.primary} />}
            onPress={speech.toggle}
            disabled={analyze.isPending}
          />
          {speech.error ? <Notice>{speech.error}</Notice> : null}
          <T muted size={11}>Your browser or phone&apos;s speech service may process audio online.</T>
          <Button
            title="Analyse with AI"
            loading={analyze.isPending}
            disabled={description.trim().length < 3}
            onPress={() => { speech.stop(); run({ type: "text", description: description.trim() }, "text"); }}
          />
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

      {analyze.error ? <Notice>{analyze.error.message}</Notice> : null}
    </Screen>
  );
}
