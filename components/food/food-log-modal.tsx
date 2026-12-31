"use client";

import { useState, useRef, useCallback } from "react";
import { Camera, Keyboard, Search, X, Upload, Loader2, AlertCircle } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { AiReview } from "@/components/food/ai-review";
import { fileToBase64, type AllowedMimeType } from "@/lib/services/image-upload";
import type { FoodAnalysisResponse, AiFoodItem } from "@/lib/ai/schemas/food-analysis.schema";
import type { FoodSearchResult } from "@/lib/services/food-search";
import type { MealType } from "@/types/database";

interface FoodLogModalProps {
  open: boolean;
  onClose: () => void;
  mealType: MealType;
  date: string;
  onLogged: () => void;
}

type Screen = "tabs" | "review";

const MEAL_LABELS: Record<MealType, string> = {
  breakfast: "Breakfast", lunch: "Lunch", dinner: "Dinner", snack: "Snacks",
};

// ─── Search tab ───────────────────────────────────────────────────────────────

function SearchTab({
  onSelectFood,
}: {
  onSelectFood: (food: FoodSearchResult, qty: number) => void;
}) {
  const [query, setQuery]       = useState("");
  const [results, setResults]   = useState<FoodSearchResult[]>([]);
  const [loading, setLoading]   = useState(false);
  const [selected, setSelected] = useState<FoodSearchResult | null>(null);
  const [qty, setQty]           = useState("100");
  const timer                   = useRef<ReturnType<typeof setTimeout> | null>(null);

  const search = useCallback((q: string) => {
    if (timer.current) clearTimeout(timer.current);
    if (q.trim().length < 2) { setResults([]); return; }
    timer.current = setTimeout(async () => {
      setLoading(true);
      try {
        const res  = await fetch("/api/food/search", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ query: q }) });
        const json = await res.json() as { data: FoodSearchResult[] | null };
        setResults(json.data ?? []);
      } finally { setLoading(false); }
    }, 300);
  }, []);

  if (selected) {
    return (
      <div className="space-y-4">
        <div className="rounded-lg border p-3">
          <p className="font-medium">{selected.name}</p>
          <p className="text-xs text-muted-foreground">{Math.round(selected.calories_per_100g)} kcal / 100g</p>
        </div>
        <div className="space-y-1.5">
          <label className="text-sm font-medium">Amount (grams)</label>
          <Input type="number" value={qty} onChange={(e) => setQty(e.target.value)} min={1} />
          <p className="text-xs text-muted-foreground">
            ≈ {Math.round((selected.calories_per_100g * parseFloat(qty || "0")) / 100)} kcal
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setSelected(null)} className="flex-1">Back</Button>
          <Button className="flex-1" onClick={() => onSelectFood(selected, parseFloat(qty) || 100)}>
            Add to meal
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          className="pl-9"
          placeholder="Search food (e.g. roti, chicken, banana)"
          value={query}
          onChange={(e) => { setQuery(e.target.value); search(e.target.value); }}
          autoFocus
        />
      </div>

      {loading && <div className="flex justify-center py-4"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>}

      <div className="space-y-1 max-h-[40vh] overflow-y-auto">
        {results.map((food) => (
          <button
            key={food.id}
            onClick={() => setSelected(food)}
            className="w-full text-left rounded-lg border p-3 hover:bg-muted/50 transition-colors"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-medium truncate">{food.name}</p>
                {food.brand && <p className="text-xs text-muted-foreground truncate">{food.brand}</p>}
              </div>
              <div className="text-right shrink-0">
                <p className="text-sm font-semibold">{Math.round(food.calories_per_100g)}</p>
                <p className="text-xs text-muted-foreground">kcal/100g</p>
              </div>
            </div>
            <div className="mt-1 flex items-center gap-2">
              <Badge variant="outline" className="text-xs py-0 h-4">
                {food.source === "usda" ? "USDA" : food.source === "curated_indian" ? "India DB" : "My food"}
              </Badge>
              <span className="text-xs text-muted-foreground">
                P {Math.round(food.protein_per_100g)}g · C {Math.round(food.carbs_per_100g)}g · F {Math.round(food.fat_per_100g)}g
              </span>
            </div>
          </button>
        ))}
        {!loading && query.length >= 2 && results.length === 0 && (
          <p className="text-sm text-muted-foreground text-center py-4">No results for "{query}"</p>
        )}
      </div>
    </div>
  );
}

// ─── Main modal ───────────────────────────────────────────────────────────────

export function FoodLogModal({ open, onClose, mealType, date, onLogged }: FoodLogModalProps) {
  const [screen, setScreen]           = useState<Screen>("tabs");
  const [description, setDescription] = useState("");
  const [imageFile, setImageFile]     = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [analyzing, setAnalyzing]     = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [analysis, setAnalysis]       = useState<FoodAnalysisResponse | null>(null);
  const [analysisInputType, setAnalysisInputType] = useState<"image" | "text">("text");
  const [analysisId, setAnalysisId]   = useState<string>("");
  // Stable per-review-session key: same UUID is reused if the user retries the
  // same confirm action after a network failure, preventing duplicate items.
  const [submitKey, setSubmitKey]     = useState<string>(() => crypto.randomUUID());
  const [portionWarnings, setPortionWarnings] = useState<Array<{ food_name: string; note: string; suggestedWeightGrams: number; weightIsEstimatedDefault: boolean }>>([]);
  const [isLogging, setIsLogging]     = useState(false);
  const fileRef                       = useRef<HTMLInputElement>(null);

  const reset = () => {
    setScreen("tabs"); setDescription(""); setImageFile(null); setImagePreview(null);
    setAnalyzing(false); setAnalyzeError(null); setAnalysis(null); setPortionWarnings([]);
    setAnalysisInputType("text"); setAnalysisId("");
    setSubmitKey(crypto.randomUUID()); // fresh key for the next submission
  };

  const handleClose = () => { reset(); onClose(); };

  const handleImageSelect = (file: File) => {
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
    setAnalyzeError(null);
  };

  const analyzeImage = async () => {
    if (!imageFile) return;
    setAnalyzing(true); setAnalyzeError(null);
    try {
      const base64 = await fileToBase64(imageFile);
      const res = await fetch("/api/food/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "image", imageBase64: base64, mimeType: imageFile.type as AllowedMimeType, mealType }),
      });
      const json = await res.json() as { data: { analysis: FoodAnalysisResponse; portionWarnings: typeof portionWarnings; analysisId?: string; inputType?: "image" | "text" } | null; error: { message: string; detail?: string } | null };
      if (!res.ok || json.error) throw new Error(json.error?.detail ?? json.error?.message ?? "Analysis failed");
      setAnalysis(json.data!.analysis);
      setPortionWarnings(json.data!.portionWarnings);
      setAnalysisInputType("image");
      setAnalysisId(json.data!.analysisId ?? "");
      setScreen("review");
    } catch (err: unknown) {
      setAnalyzeError(err instanceof Error ? err.message : "Analysis failed");
    } finally { setAnalyzing(false); }
  };

  const analyzeText = async () => {
    if (!description.trim()) return;
    setAnalyzing(true); setAnalyzeError(null);
    try {
      const res = await fetch("/api/food/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ type: "text", description: description.trim() }),
      });
      const json = await res.json() as { data: { analysis: FoodAnalysisResponse; portionWarnings: typeof portionWarnings; analysisId?: string; inputType?: "image" | "text" } | null; error: { message: string; detail?: string } | null };
      if (!res.ok || json.error) throw new Error(json.error?.detail ?? json.error?.message ?? "Analysis failed");
      setAnalysis(json.data!.analysis);
      setPortionWarnings(json.data!.portionWarnings);
      setAnalysisInputType("text");
      setAnalysisId(json.data!.analysisId ?? "");
      setScreen("review");
    } catch (err: unknown) {
      setAnalyzeError(err instanceof Error ? err.message : "Analysis failed");
    } finally { setAnalyzing(false); }
  };

  const handleConfirmAi = async (items: Array<AiFoodItem & { _key: string }>) => {
    setIsLogging(true);
    try {
      const res = await fetch("/api/meals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          meal_type: mealType,
          meal_date: date,
          items: items.map((item) => ({
            food_name:           item.food_name,
            quantity_g:          item.estimated_weight_grams,
            preparation_notes:   item.preparation_method ?? null,
            ingredients_note:    item.ingredients_note ?? null,
            analysis_input_type: analysisInputType,
          })),
          // Server-side provenance binding (H2): lets the backend classify
          // items from the stored analysis row instead of our claim alone.
          analysis_id: analysisId || undefined,
          // Retried submits must not duplicate logged items (H6).
          idempotency_key: submitKey,
        }),
      });
      if (!res.ok) throw new Error("Failed to log meal");
      const saved = await res.json() as { data: { items?: Array<{ food_name: string; calories_kcal: number; nutrition_source: string }> } | null };
      const unresolved = (saved.data?.items ?? []).filter((i) => i.nutrition_source === "zero");
      if (unresolved.length > 0) {
        setAnalyzeError(`No nutrition data found for: ${unresolved.map((i) => i.food_name).join(", ")}. Try a different food name or add it manually.`);
      }
      onLogged();
      handleClose();
    } catch (err: unknown) {
      setAnalyzeError(err instanceof Error ? err.message : "Failed to log meal");
    } finally { setIsLogging(false); }
  };

  const handleSearchSelect = async (food: FoodSearchResult, qty: number) => {
    setIsLogging(true);
    try {
      const res = await fetch("/api/meals", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          meal_type: mealType,
          meal_date: date,
          items: [{ food_item_id: food.id.startsWith("usda-") ? undefined : food.id, food_name: food.name, quantity_g: qty }],
        }),
      });
      if (!res.ok) throw new Error("Failed to log meal");
      onLogged();
      handleClose();
    } catch (err: unknown) {
      setAnalyzeError(err instanceof Error ? err.message : "Failed to log meal");
    } finally { setIsLogging(false); }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) handleClose(); }}>
      <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>
            {screen === "review" ? "Review AI analysis" : `Add to ${MEAL_LABELS[mealType]}`}
          </DialogTitle>
        </DialogHeader>

        {screen === "review" && analysis ? (
          <AiReview
            analysis={analysis}
            portionWarnings={portionWarnings}
            mealType={MEAL_LABELS[mealType]}
            onConfirm={handleConfirmAi}
            onBack={() => setScreen("tabs")}
            isLogging={isLogging}
          />
        ) : (
          <Tabs defaultValue="search">
            <TabsList className="w-full">
              <TabsTrigger value="search" className="flex-1 gap-1.5"><Search className="h-3.5 w-3.5" />Search</TabsTrigger>
              <TabsTrigger value="text" className="flex-1 gap-1.5"><Keyboard className="h-3.5 w-3.5" />Describe</TabsTrigger>
              <TabsTrigger value="photo" className="flex-1 gap-1.5"><Camera className="h-3.5 w-3.5" />Photo</TabsTrigger>
            </TabsList>

            {/* Search tab */}
            <TabsContent value="search" className="mt-4">
              <SearchTab onSelectFood={handleSearchSelect} />
            </TabsContent>

            {/* Text description tab */}
            <TabsContent value="text" className="mt-4 space-y-3">
              <Textarea
                placeholder="e.g. 2 rotis, 1 bowl dal, 150g paneer bhurji and cucumber salad"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={4}
                className="resize-none"
              />
              {analyzeError && (
                <div className="flex items-center gap-2 text-sm text-destructive">
                  <AlertCircle className="h-4 w-4 shrink-0" />{analyzeError}
                </div>
              )}
              <Button
                className="w-full"
                disabled={analyzing || description.trim().length < 3}
                onClick={analyzeText}
              >
                {analyzing ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Analysing…</> : "Analyse with AI"}
              </Button>
            </TabsContent>

            {/* Photo tab */}
            <TabsContent value="photo" className="mt-4 space-y-3">
              <input
                ref={fileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="hidden"
                onChange={(e) => { const f = e.target.files?.[0]; if (f) handleImageSelect(f); }}
              />

              {imagePreview ? (
                <div className="relative">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={imagePreview} alt="Food preview" className="w-full rounded-lg object-cover max-h-48" />
                  <button
                    onClick={() => { setImageFile(null); setImagePreview(null); }}
                    className="absolute top-2 right-2 rounded-full bg-background/80 p-1"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <button
                  onClick={() => fileRef.current?.click()}
                  className="w-full rounded-xl border-2 border-dashed border-muted-foreground/30 p-8 text-center hover:border-primary hover:bg-primary/5 transition-colors"
                >
                  <Upload className="mx-auto h-8 w-8 text-muted-foreground mb-2" />
                  <p className="text-sm font-medium">Upload a photo</p>
                  <p className="text-xs text-muted-foreground mt-1">JPEG, PNG or WebP · max 10 MB</p>
                </button>
              )}

              {analyzeError && (
                <div className="flex items-center gap-2 text-sm text-destructive">
                  <AlertCircle className="h-4 w-4 shrink-0" />{analyzeError}
                </div>
              )}

              <Button
                className="w-full"
                disabled={!imageFile || analyzing}
                onClick={analyzeImage}
              >
                {analyzing ? <><Loader2 className="mr-2 h-4 w-4 animate-spin" />Analysing…</> : "Analyse with AI"}
              </Button>
            </TabsContent>
          </Tabs>
        )}
      </DialogContent>
    </Dialog>
  );
}
