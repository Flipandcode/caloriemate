/**
 * Zod schemas for the nutrition assistant.
 */

import { z } from "zod";

export const assistantMessageSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.string().min(1).max(4000),
});

export const assistantChatRequestSchema = z.object({
  messages: z
    .array(assistantMessageSchema)
    .min(1, "At least one message is required")
    .max(20, "Conversation history is limited to 20 messages"),
});

export const assistantChatResponseSchema = z.object({
  message: assistantMessageSchema,
  inputTokens: z.number().nullable(),
  outputTokens: z.number().nullable(),
  latencyMs: z.number(),
  modelUsed: z.string(),
});

export type AssistantMessage = z.infer<typeof assistantMessageSchema>;
export type AssistantChatRequest = z.infer<typeof assistantChatRequestSchema>;
export type AssistantChatResponse = z.infer<typeof assistantChatResponseSchema>;
