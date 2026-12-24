/**
 * AI provider abstraction interface.
 *
 * All AI providers must implement this contract. Business logic (food
 * analysis, nutrition assistant) depends only on this interface — never
 * on a concrete provider. Swapping providers requires no changes outside
 * this module.
 */

// ─── Shared input/output types ────────────────────────────────────────────────

export interface TextMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ImagePart {
  type: "image";
  /** Base64-encoded image data (without the data: prefix) */
  data: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
}

export interface TextPart {
  type: "text";
  text: string;
}

export type MessagePart = ImagePart | TextPart;

export interface MultimodalMessage {
  role: "user";
  content: MessagePart[];
}

/** A single request to generate text (no vision). */
export interface TextGenerationRequest {
  messages: TextMessage[];
  /** Maximum tokens to generate. Provider may apply its own cap. */
  maxTokens?: number;
  /** 0–1 randomness. Lower = more deterministic. */
  temperature?: number;
  /** Instruct the model to return valid JSON. */
  jsonMode?: boolean;
}

/** A vision + text request for food image analysis. */
export interface VisionRequest {
  /** System prompt (text only) */
  systemPrompt: string;
  /** User message containing image(s) and optional text */
  userMessage: MultimodalMessage;
  maxTokens?: number;
  temperature?: number;
  /** Instruct the model to return valid JSON. */
  jsonMode?: boolean;
}

export interface GenerationResponse {
  content: string;
  /** Tokens consumed, if the provider reports them. */
  inputTokens: number | null;
  outputTokens: number | null;
  /** Wall-clock ms from request start to first byte of response. */
  latencyMs: number;
  /** Model identifier that actually served the request. */
  modelUsed: string;
}

// ─── Provider interface ───────────────────────────────────────────────────────

export interface AiProvider {
  /** Human-readable provider name, used in logs. */
  readonly name: string;

  /**
   * Generate text from a conversation.
   * Used by the nutrition assistant.
   */
  generateText(request: TextGenerationRequest): Promise<GenerationResponse>;

  /**
   * Analyse an image (and optional text) with a vision model.
   * Used for food photo recognition.
   */
  analyzeImage(request: VisionRequest): Promise<GenerationResponse>;

  /**
   * Quick health probe — resolves true if the provider is reachable.
   * Used at startup and in health-check endpoints.
   */
  isAvailable(): Promise<boolean>;
}
