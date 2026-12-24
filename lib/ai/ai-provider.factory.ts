/**
 * AI provider factory — SERVER SIDE ONLY.
 *
 * Reads AI_PROVIDER from env and returns the correct AiProvider.
 * Business logic never imports a concrete provider directly.
 *
 * ┌─────────────────┬────────────────────────────────────────────────────┐
 * │ AI_PROVIDER     │ What you get                                       │
 * ├─────────────────┼────────────────────────────────────────────────────┤
 * │ ollama          │ Local Ollama (default for development)             │
 * │ production      │ Groq (text) + Gemini (vision) — free tier         │
 * │ groq            │ Groq only — text only, no vision                  │
 * │ gemini          │ Gemini only — handles both text and vision         │
 * │ hosted          │ Any OpenAI-compatible endpoint via env vars        │
 * └─────────────────┴────────────────────────────────────────────────────┘
 *
 * Default when AI_PROVIDER is not set: ollama
 */

import { OllamaProvider }  from "@/lib/ai/providers/ollama.provider";
import { HostedModelProvider } from "@/lib/ai/providers/hosted-model.provider";
import { GroqProvider }    from "@/lib/ai/providers/groq.provider";
import { GeminiProvider }  from "@/lib/ai/providers/gemini.provider";
import { SplitProvider }   from "@/lib/ai/providers/split.provider";
import type { AiProvider } from "@/lib/ai/ai-provider.interface";

export type ProviderName = "ollama" | "production" | "groq" | "gemini" | "hosted";

export function createAiProvider(): AiProvider {
  const provider = (process.env.AI_PROVIDER ?? "ollama").toLowerCase() as ProviderName;

  switch (provider) {
    case "production":
      // Free-tier production: Groq for text, Gemini for vision
      return new SplitProvider();

    case "groq":
      return new GroqProvider();

    case "gemini":
      return new GeminiProvider();

    case "hosted":
      return new HostedModelProvider();

    case "ollama":
    default:
      return new OllamaProvider();
  }
}

/**
 * Validate that required env vars are present for the configured provider.
 * Returns an error string on failure, null on success.
 */
export function validateAiConfig(): string | null {
  const provider = (process.env.AI_PROVIDER ?? "ollama").toLowerCase() as ProviderName;

  switch (provider) {
    case "production":
      if (!process.env.GROQ_API_KEY)   return "GROQ_API_KEY is required when AI_PROVIDER=production";
      if (!process.env.GEMINI_API_KEY) return "GEMINI_API_KEY is required when AI_PROVIDER=production";
      return null;

    case "groq":
      if (!process.env.GROQ_API_KEY) return "GROQ_API_KEY is required when AI_PROVIDER=groq";
      return null;

    case "gemini":
      if (!process.env.GEMINI_API_KEY) return "GEMINI_API_KEY is required when AI_PROVIDER=gemini";
      return null;

    case "hosted":
      if (!process.env.AI_INFERENCE_BASE_URL) return "AI_INFERENCE_BASE_URL is required when AI_PROVIDER=hosted";
      if (!process.env.AI_INFERENCE_API_KEY)  return "AI_INFERENCE_API_KEY is required when AI_PROVIDER=hosted";
      return null;

    case "ollama":
    default:
      return null; // Ollama has no required keys
  }
}
