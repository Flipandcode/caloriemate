/**
 * Hosted open-weight model provider — production inference.
 *
 * Uses any OpenAI-compatible inference endpoint. Compatible with:
 *   - Together AI        (https://api.together.xyz/v1)
 *   - Fireworks AI       (https://api.fireworks.ai/inference/v1)
 *   - OpenRouter         (https://openrouter.ai/api/v1)
 *   - Groq               (https://api.groq.com/openai/v1)
 *   - Self-hosted vLLM   (http://your-server/v1)
 *   - Any other OpenAI-API-compatible endpoint
 *
 * Configure via environment variables — no code change needed to switch
 * providers.
 *
 * Required env vars:
 *   AI_INFERENCE_BASE_URL   e.g. https://api.together.xyz/v1
 *   AI_INFERENCE_API_KEY    provider API key
 *   AI_TEXT_MODEL           e.g. Qwen/Qwen3-8B
 *   AI_VISION_MODEL         e.g. Qwen/Qwen2.5-VL-7B-Instruct
 */

import OpenAI from "openai";
import type {
  AiProvider,
  TextGenerationRequest,
  VisionRequest,
  GenerationResponse,
  MessagePart,
} from "@/lib/ai/ai-provider.interface";

function buildVisionContent(
  parts: MessagePart[],
): OpenAI.ChatCompletionContentPart[] {
  return parts.map((part) => {
    if (part.type === "text") {
      return { type: "text", text: part.text } satisfies OpenAI.ChatCompletionContentPartText;
    }
    return {
      type: "image_url",
      image_url: {
        url: `data:${part.mimeType};base64,${part.data}`,
        detail: "high",
      },
    } satisfies OpenAI.ChatCompletionContentPartImage;
  });
}

export class HostedModelProvider implements AiProvider {
  readonly name: string;

  private readonly client: OpenAI;
  private readonly textModel: string;
  private readonly visionModel: string;
  private readonly baseUrl: string;

  constructor(options?: {
    baseUrl?: string;
    apiKey?: string;
    textModel?: string;
    visionModel?: string;
    providerName?: string;
  }) {
    const baseUrl = options?.baseUrl ?? process.env.AI_INFERENCE_BASE_URL;
    const apiKey  = options?.apiKey  ?? process.env.AI_INFERENCE_API_KEY;

    if (!baseUrl) {
      throw new Error(
        "HostedModelProvider requires AI_INFERENCE_BASE_URL. " +
        "Set it to your inference provider's OpenAI-compatible endpoint.",
      );
    }
    if (!apiKey) {
      throw new Error(
        "HostedModelProvider requires AI_INFERENCE_API_KEY.",
      );
    }

    this.baseUrl     = baseUrl;
    this.textModel   = options?.textModel   ?? process.env.AI_TEXT_MODEL   ?? "Qwen/Qwen3-8B";
    this.visionModel = options?.visionModel ?? process.env.AI_VISION_MODEL ?? "Qwen/Qwen2.5-VL-7B-Instruct";
    this.name        = options?.providerName ?? "hosted-model";

    this.client = new OpenAI({
      baseURL: baseUrl,
      apiKey,
      timeout: 60_000,
      maxRetries: 0,
    });
  }

  async generateText(request: TextGenerationRequest): Promise<GenerationResponse> {
    const start = Date.now();

    const messages: OpenAI.ChatCompletionMessageParam[] = request.messages.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    const response = await this.client.chat.completions.create({
      model: this.textModel,
      messages,
      max_tokens: request.maxTokens ?? 2048,
      temperature: request.temperature ?? 0.3,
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

  async analyzeImage(request: VisionRequest): Promise<GenerationResponse> {
    const start = Date.now();

    const messages: OpenAI.ChatCompletionMessageParam[] = [
      { role: "system", content: request.systemPrompt },
      {
        role: "user",
        content: buildVisionContent(request.userMessage.content),
      },
    ];

    const response = await this.client.chat.completions.create({
      model: this.visionModel,
      messages,
      max_tokens: request.maxTokens ?? 4096,
      temperature: request.temperature ?? 0.1,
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
      modelUsed: response.model ?? this.visionModel,
    };
  }

  async isAvailable(): Promise<boolean> {
    try {
      // Most OpenAI-compatible endpoints expose /models
      const url = new URL("/models", this.baseUrl);
      const res = await fetch(url.toString(), {
        headers: { Authorization: `Bearer ${process.env.AI_INFERENCE_API_KEY}` },
        signal: AbortSignal.timeout(5000),
      });
      return res.ok;
    } catch {
      return false;
    }
  }
}
