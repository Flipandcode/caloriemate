/**
 * Ollama provider — local inference for development.
 *
 * Uses the openai package with baseURL pointing to Ollama's OpenAI-compatible
 * /v1 endpoint. Ollama must be running locally (ollama serve).
 *
 * Models used:
 *   - Text: qwen3 (or any model pulled via `ollama pull`)
 *   - Vision: qwen3-vl (or qwen2.5vl:7b as the available tagged name)
 *
 * Ollama does not report token counts in every response — fields will be null
 * when unavailable.
 */

import OpenAI from "openai";
import type {
  AiProvider,
  TextGenerationRequest,
  VisionRequest,
  GenerationResponse,
  MessagePart,
} from "@/lib/ai/ai-provider.interface";

/** Build the message content array for the openai SDK from our MessagePart[]. */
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

export class OllamaProvider implements AiProvider {
  readonly name = "ollama";

  private readonly client: OpenAI;
  private readonly textModel: string;
  private readonly visionModel: string;
  private readonly baseUrl: string;

  constructor(options?: {
    baseUrl?: string;
    textModel?: string;
    visionModel?: string;
  }) {
    this.baseUrl = options?.baseUrl ?? process.env.OLLAMA_BASE_URL ?? "http://localhost:11434";
    this.textModel = options?.textModel ?? process.env.OLLAMA_TEXT_MODEL ?? "qwen3";
    this.visionModel = options?.visionModel ?? process.env.OLLAMA_VISION_MODEL ?? "qwen2.5vl:7b";

    this.client = new OpenAI({
      baseURL: `${this.baseUrl}/v1`,
      // Ollama ignores the API key but the openai SDK requires a non-empty value
      apiKey: "ollama",
      timeout: 120_000, // vision inference can be slow locally
      maxRetries: 0,    // we handle retries at a higher level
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
      // Ollama supports response_format for JSON mode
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
      temperature: request.temperature ?? 0.1, // low temp for factual food analysis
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
      const res = await fetch(`${this.baseUrl}/api/tags`, {
        signal: AbortSignal.timeout(3000),
      });
      return res.ok;
    } catch {
      return false;
    }
  }
}
