/**
 * Groq provider — free-tier text inference for production.
 *
 * Groq exposes an OpenAI-compatible /v1 API, so this is a thin wrapper
 * over the openai package with Groq's base URL.
 *
 * Free tier (as of 2025): 14,400 requests/day, 500,000 tokens/minute.
 * https://console.groq.com/
 *
 * Groq does not support vision models. Calling analyzeImage() throws —
 * route vision requests to GeminiProvider instead.
 *
 * Required env vars:
 *   GROQ_API_KEY       — from console.groq.com
 *   GROQ_TEXT_MODEL    — defaults to llama-3.3-70b-versatile
 */

import OpenAI from "openai";
import type {
  AiProvider,
  TextGenerationRequest,
  VisionRequest,
  GenerationResponse,
} from "@/lib/ai/ai-provider.interface";

const GROQ_BASE_URL = "https://api.groq.com/openai/v1";

export class GroqProvider implements AiProvider {
  readonly name = "groq";

  private readonly client: OpenAI;
  private readonly textModel: string;

  constructor(options?: { apiKey?: string; textModel?: string }) {
    const apiKey = options?.apiKey ?? process.env.GROQ_API_KEY;

    if (!apiKey) {
      throw new Error(
        "GroqProvider requires GROQ_API_KEY. " +
          "Get a free key at https://console.groq.com/",
      );
    }

    this.textModel =
      options?.textModel ??
      process.env.GROQ_TEXT_MODEL ??
      "qwen/qwen3.8-27b";

    this.client = new OpenAI({
      baseURL: GROQ_BASE_URL,
      apiKey,
      timeout: 30_000,
      maxRetries: 0,
    });
  }

  async generateText(request: TextGenerationRequest): Promise<GenerationResponse> {
    const start = Date.now();

    const messages: OpenAI.ChatCompletionMessageParam[] = request.messages.map(
      (m) => ({ role: m.role, content: m.content }),
    );

    const response = await this.client.chat.completions.create({
      model: this.textModel,
      messages,
      max_tokens: request.maxTokens ?? 2048,
      temperature: request.temperature ?? 0.3,
      // Disable Qwen3 thinking mode — avoids <think> tags wrapping the output
      // which break JSON parsing. Groq passes extra_body through to the model.
      ...({ extra_body: { thinking: { type: "disabled" } } } as object),
      ...(request.jsonMode
        ? { response_format: { type: "json_object" as const } }
        : {}),
    });

    const latencyMs = Date.now() - start;
    const choice = response.choices[0];

    return {
      content: choice?.message?.content ?? "",
      inputTokens: response.usage?.prompt_tokens ?? null,
      outputTokens: response.usage?.completion_tokens ?? null,
      latencyMs,
      modelUsed: response.model ?? this.textModel,
    };
  }

  /** Groq has no vision models. Always throws — use GeminiProvider for images. */
  async analyzeImage(_request: VisionRequest): Promise<GenerationResponse> {
    throw new Error(
      "GroqProvider does not support vision. " +
        "Configure AI_PROVIDER=production to route images to GeminiProvider.",
    );
  }

  async isAvailable(): Promise<boolean> {
    try {
      const res = await fetch(`${GROQ_BASE_URL}/models`, {
        headers: { Authorization: `Bearer ${process.env.GROQ_API_KEY}` },
        signal: AbortSignal.timeout(5000),
      });
      return res.ok;
    } catch {
      return false;
    }
  }
}
