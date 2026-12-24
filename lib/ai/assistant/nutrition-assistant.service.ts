/**
 * Nutrition assistant service — SERVER SIDE ONLY.
 *
 * Manages the conversation with the AI model on behalf of the user.
 * Injects the user's real nutrition context into the system prompt so
 * the assistant can give accurate, personalized answers.
 *
 * Security:
 * - Only data belonging to the authenticated user is passed to the model.
 * - The system prompt explicitly prohibits fabricating user data.
 * - Conversation history is capped to prevent token abuse.
 */

import type { AiProvider } from "@/lib/ai/ai-provider.interface";
import type { AssistantMessage } from "@/lib/ai/schemas/assistant.schema";
import { buildAssistantSystemPrompt } from "@/lib/ai/prompts/nutrition-assistant.prompt";
import type { DailyTargets, Profile } from "@/types/database";

const MAX_HISTORY_MESSAGES = 10; // Keep last 10 exchanges to limit token use
const MAX_USER_MESSAGE_LENGTH = 2000;

export interface AssistantContext {
  profile: Pick<Profile, "first_name" | "weight_kg" | "unit_system">;
  targets: DailyTargets;
  todayConsumed: {
    calories_kcal: number;
    protein_g: number;
    carbs_g: number;
    fat_g: number;
    fiber_g: number;
  };
  goal: string;
}

export interface AssistantResponse {
  content: string;
  inputTokens: number | null;
  outputTokens: number | null;
  latencyMs: number;
  modelUsed: string;
}

export class NutritionAssistantService {
  constructor(private readonly provider: AiProvider) {}

  async chat(
    messages: AssistantMessage[],
    context: AssistantContext,
  ): Promise<AssistantResponse> {
    // Validate the last user message is not empty or too long
    const lastMessage = messages[messages.length - 1];
    if (!lastMessage || lastMessage.role !== "user") {
      throw new Error("Last message must be from the user");
    }
    if (lastMessage.content.length > MAX_USER_MESSAGE_LENGTH) {
      throw new Error(
        `Message too long. Maximum ${MAX_USER_MESSAGE_LENGTH} characters.`,
      );
    }

    // Cap history to prevent runaway token usage
    const cappedHistory = messages.slice(-MAX_HISTORY_MESSAGES);

    const today = new Date().toISOString().split("T")[0];
    const systemPrompt = buildAssistantSystemPrompt({
      ...context,
      date: today,
    });

    const response = await this.provider.generateText({
      messages: [
        { role: "system", content: systemPrompt },
        ...cappedHistory.map((m) => ({
          role: m.role as "user" | "assistant",
          content: m.content,
        })),
      ],
      maxTokens: 1024,
      temperature: 0.4,
      jsonMode: false,
    });

    return {
      content: response.content,
      inputTokens: response.inputTokens,
      outputTokens: response.outputTokens,
      latencyMs: response.latencyMs,
      modelUsed: response.modelUsed,
    };
  }
}
