"use client";

import { useState, useRef, useCallback } from "react";
import { Camera, Keyboard, Mic, MicOff, X, Upload, Loader2, AlertCircle } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { AiReview } from "@/components/food/ai-review";
import { fileToBase64, type AllowedMimeType } from "@/lib/services/image-upload";
import type { FoodAnalysisResponse, AiFoodItem } from "@/lib/ai/schemas/food-analysis.schema";
import type { MealType } from "@/types/database";
import { useSpeechInput } from "@/hooks/use-speech-input";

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
  const [submitKey, setSubmitKey]     = useState<string>(() => crypto.randomUUID());
  const [portionWarnings, setPortionWarnings] = useState<Array<{ food_name: string; note: string; suggestedWeightGrams: number; weightIsEstimatedDefault: boolean }>>([]);
  const [isLogging, setIsLogging]     = useState(false);
  const fileRef                       = useRef<HTMLInputElement>(null);

  // ── Speech input ─────────────────────────────────────────────────────────
  const handleTranscript = useCallback((chunk: string) => {
    setDescription((prev) => {
      const joined = prev ? `${prev} ${chunk}` : chunk;
      return joined.slice(0, 1000);
    });
  }, []);
  const speech = useSpeechInput({ onTranscript: handleTranscript, maxLength: 1000 });

  const reset = () => {
    speech.stop();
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
    speech.stop();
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
          <Tabs defaultValue="text" onValueChange={() => speech.stop()}>
            <TabsList className="w-full">
              <TabsTrigger value="text" className="flex-1 gap-1.5"><Keyboard className="h-3.5 w-3.5" />Describe</TabsTrigger>
              <TabsTrigger value="photo" className="flex-1 gap-1.5"><Camera className="h-3.5 w-3.5" />Photo</TabsTrigger>
            </TabsList>

            {/* Text description tab */}
            <TabsContent value="text" className="mt-4 space-y-3">
              <Textarea
                placeholder="e.g. 2 rotis, 1 bowl dal, 150g paneer bhurji and cucumber salad"
                value={speech.state === "listening" ? `${description}${speech.interimText ? ` ${speech.interimText}` : ""}` : description}
                onChange={(e) => setDescription(e.target.value)}
                rows={4}
                className="resize-none"
              />
              {/* Mic button */}
              {speech.supported && (
                <div className="space-y-1">
                  <Button
                    type="button"
                    variant={speech.state === "listening" ? "destructive" : "outline"}
                    className="w-full gap-2"
                    aria-label={speech.state === "listening" ? "Stop listening" : "Start voice input"}
                    onClick={speech.toggle}
                    disabled={analyzing}
                  >
                    {speech.state === "listening" ? (
                      <><MicOff className="h-4 w-4" />Stop listening</>
                    ) : (
                      <><Mic className="h-4 w-4" />Speak your meal</>
                    )}
                  </Button>
                  <p className="text-[11px] text-muted-foreground text-center">
                    Your browser or phone&apos;s speech service may process audio online.
                  </p>
                </div>
              )}
              {speech.error && (
                <div className="flex items-center gap-2 text-sm text-destructive">
                  <AlertCircle className="h-4 w-4 shrink-0" />{speech.error}
                </div>
              )}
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
