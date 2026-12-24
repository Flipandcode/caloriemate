/**
 * Split provider — production free-tier setup.
 *
 * Routes:
 *   generateText  → GroqProvider  (Llama 3.3 70B, fast, free)
 *   analyzeImage  → GeminiProvider (Gemini 2.0 Flash, free vision)
 *
 * isAvailable() checks both providers and returns true only if both are up.
 * This is used when AI_PROVIDER=production.
 */

import { GroqProvider } from "@/lib/ai/providers/groq.provider";
import { GeminiProvider } from "@/lib/ai/providers/gemini.provider";
import type {
  AiProvider,
  TextGenerationRequest,
  VisionRequest,
  GenerationResponse,
} from "@/lib/ai/ai-provider.interface";

export class SplitProvider implements AiProvider {
  readonly name = "groq+gemini";

  private readonly text: GroqProvider;
  private readonly vision: GeminiProvider;

  constructor() {
    this.text   = new GroqProvider();
    this.vision = new GeminiProvider();
  }

  generateText(request: TextGenerationRequest): Promise<GenerationResponse> {
    return this.text.generateText(request);
  }

  analyzeImage(request: VisionRequest): Promise<GenerationResponse> {
    return this.vision.analyzeImage(request);
  }

  async isAvailable(): Promise<boolean> {
    const [textOk, visionOk] = await Promise.all([
      this.text.isAvailable(),
      this.vision.isAvailable(),
    ]);
    return textOk && visionOk;
  }
}
