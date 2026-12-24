/**
 * AI provider factory — SERVER SIDE ONLY.
 *
 * Returns the correct AiProvider implementation based on environment config.
 * Business logic never imports a concrete provider directly — it always goes
 * through this factory.
 *
 * Selection logic:
 *   - If AI_PROVIDER=ollama (or NODE_ENV=development with no base URL set):
 *       → OllamaProvider  (local Ollama instance)
 *   - If AI_INFERENCE_BASE_URL is set:
 *       → HostedModelProvider  (any OpenAI-compatible inference endpoint)
 *   - Otherwise:
 *       → OllamaProvider as default (useful for local dev without explicit config)
 *
 * Do not cache provider instances in module scope — Vercel Fluid compute
 * creates a fresh module context per request.
 */

import { OllamaProvider } from "@/lib/ai/providers/ollama.provider";
import { HostedModelProvider } from "@/lib/ai/providers/hosted-model.provider";
import type { AiProvider } from "@/lib/ai/ai-provider.interface";

export type ProviderName = "ollama" | "hosted";

export function createAiProvider(): AiProvider {
  const explicit = process.env.AI_PROVIDER?.toLowerCase();

  if (explicit === "ollama") {
    return new OllamaProvider();
  }

  if (explicit === "hosted" || process.env.AI_INFERENCE_BASE_URL) {
    return new HostedModelProvider();
  }

  // Default: Ollama for local development
  return new OllamaProvider();
}

/**
 * Validate that required AI env vars are present for the configured provider.
 * Call this at the start of any AI route handler before attempting inference.
 * Returns an error message string, or null if config is valid.
 */
export function validateAiConfig(): string | null {
  const provider = process.env.AI_PROVIDER?.toLowerCase() ?? "ollama";

  if (provider === "hosted") {
    if (!process.env.AI_INFERENCE_BASE_URL) {
      return "AI_INFERENCE_BASE_URL is required when AI_PROVIDER=hosted";
    }
    if (!process.env.AI_INFERENCE_API_KEY) {
      return "AI_INFERENCE_API_KEY is required when AI_PROVIDER=hosted";
    }
  }

  return null;
}
