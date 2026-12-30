/**
 * Google Gemini provider — free-tier vision + text inference for production.
 *
 * Uses the official @google/generative-ai SDK. Gemini is not OpenAI-compatible,
 * so this provider translates our internal interface to Gemini's API shape.
 *
 * Free tier (as of 2025): 1,500 requests/day, 1M tokens/minute for Gemini Flash.
 * https://ai.google.dev/
 *
 * Models:
 *   - gemini-3.5-flash-lite  — stable, free tier, handles both text and vision
 *
 * Required env vars:
 *   GEMINI_API_KEY       — from https://aistudio.google.com/app/apikey
 *   GEMINI_TEXT_MODEL    — defaults to gemini-3.5-flash-lite
 *   GEMINI_VISION_MODEL  — defaults to gemini-3.5-flash-lite (same model handles both)
 *
 * Privacy note: images are sent to Google's servers for processing.
 */

import {
  GoogleGenerativeAI,
  HarmCategory,
  HarmBlockThreshold,
  type GenerateContentRequest,
  type Part,
} from "@google/generative-ai";
import type {
  AiProvider,
  TextGenerationRequest,
  VisionRequest,
  GenerationResponse,
  MessagePart,
} from "@/lib/ai/ai-provider.interface";

/** Wall-clock cap on any single Gemini request (audit M6). */
const REQUEST_TIMEOUT_MS = 45_000;

/** Reject after REQUEST_TIMEOUT_MS so a hung SDK call cannot hold an invocation. */
function withTimeout<T>(p: Promise<T>, ms = REQUEST_TIMEOUT_MS): Promise<T> {
  return Promise.race([
    p,
    new Promise<T>((_, reject) =>
      setTimeout(() => reject(new Error(`Gemini request timed out after ${ms} ms`)), ms),
    ),
  ]);
}

/** Translate our MessagePart[] to Gemini Part[]. */
function toGeminiParts(parts: MessagePart[]): Part[] {
  return parts.map((part): Part => {
    if (part.type === "text") {
      return { text: part.text };
    }
    return {
      inlineData: {
        data: part.data,
        mimeType: part.mimeType,
      },
    };
  });
}

/** Safety settings — permissive for food content, blocks genuinely harmful content. */
const SAFETY_SETTINGS = [
  { category: HarmCategory.HARM_CATEGORY_HARASSMENT,        threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH },
  { category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,       threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH },
  { category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT, threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH },
  { category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT, threshold: HarmBlockThreshold.BLOCK_ONLY_HIGH },
];

export class GeminiProvider implements AiProvider {
  readonly name = "gemini";

  private readonly client: GoogleGenerativeAI;
  private readonly textModel: string;
  private readonly visionModel: string;

  constructor(options?: {
    apiKey?: string;
    textModel?: string;
    visionModel?: string;
  }) {
    const apiKey = options?.apiKey ?? process.env.GEMINI_API_KEY;

    if (!apiKey) {
      throw new Error(
        "GeminiProvider requires GEMINI_API_KEY. " +
          "Get a free key at https://aistudio.google.com/app/apikey",
      );
    }

    this.client      = new GoogleGenerativeAI(apiKey);
    this.textModel   = options?.textModel   ?? process.env.GEMINI_TEXT_MODEL   ?? "gemini-3.5-flash-lite";
    this.visionModel = options?.visionModel ?? process.env.GEMINI_VISION_MODEL ?? "gemini-3.5-flash-lite";
  }

  async generateText(request: TextGenerationRequest): Promise<GenerationResponse> {
    const start = Date.now();

    const model = this.client.getGenerativeModel({
      model: this.textModel,
      safetySettings: SAFETY_SETTINGS,
      // Bound hung requests server-side instead of relying on SDK defaults.
      generationConfig: {
        maxOutputTokens: request.maxTokens ?? 2048,
        temperature:     request.temperature ?? 0.3,
        // JSON mode: instruct Gemini to return JSON
        ...(request.jsonMode ? { responseMimeType: "application/json" } : {}),
      },
    });

    // Gemini uses a different conversation format — build history + current message
    const systemMessage  = request.messages.find((m) => m.role === "system");
    const otherMessages  = request.messages.filter((m) => m.role !== "system");

    // Gemini passes system instructions separately
    if (systemMessage) {
      model.systemInstruction = { role: "system", parts: [{ text: systemMessage.content }] };
    }

    // Build chat history (all but last message)
    const history = otherMessages.slice(0, -1).map((m) => ({
      role: m.role === "assistant" ? "model" : "user",
      parts: [{ text: m.content }] as Part[],
    }));

    const lastMessage = otherMessages[otherMessages.length - 1];
    if (!lastMessage) throw new Error("No user message found");

    const chat = model.startChat({ history });
    const result = await withTimeout(chat.sendMessage(lastMessage.content));
    const response = result.response;

    const latencyMs = Date.now() - start;

    return {
      content:      response.text(),
      inputTokens:  response.usageMetadata?.promptTokenCount     ?? null,
      outputTokens: response.usageMetadata?.candidatesTokenCount ?? null,
      latencyMs,
      modelUsed: this.textModel,
    };
  }

  async analyzeImage(request: VisionRequest): Promise<GenerationResponse> {
    const start = Date.now();

    const model = this.client.getGenerativeModel({
      model: this.visionModel,
      safetySettings: SAFETY_SETTINGS,
      generationConfig: {
        maxOutputTokens: request.maxTokens ?? 4096,
        temperature:     request.temperature ?? 0.1,
        // Do NOT set responseMimeType for vision requests — it conflicts with
        // inline image data on some Gemini versions. extractJson handles parsing.
      },
    });

    // Combine system prompt + user parts into a single request
    // (Gemini vision requests are single-turn)
    const contentParts: Part[] = [
      { text: request.systemPrompt },
      ...toGeminiParts(request.userMessage.content),
    ];

    const geminiRequest: GenerateContentRequest = {
      contents: [{ role: "user", parts: contentParts }],
    };

    const result   = await withTimeout(model.generateContent(geminiRequest));
    const response = result.response;
    const latencyMs = Date.now() - start;

    return {
      content:      response.text(),
      inputTokens:  response.usageMetadata?.promptTokenCount     ?? null,
      outputTokens: response.usageMetadata?.candidatesTokenCount ?? null,
      latencyMs,
      modelUsed: this.visionModel,
    };
  }

  async isAvailable(): Promise<boolean> {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) return false;
    try {
      // Header-authenticated probe: putting the key in the query string risks
      // it landing in intermediary logs (audit H4).
      const res = await fetch(
        "https://generativelanguage.googleapis.com/v1beta/models",
        {
          headers: { "x-goog-api-key": apiKey },
          signal: AbortSignal.timeout(5000),
        },
      );
      return res.ok;
    } catch {
      return false;
    }
  }
}
