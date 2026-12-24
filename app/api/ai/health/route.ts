/**
 * GET /api/ai/health
 *
 * Returns the AI provider availability status.
 * Used by the UI to show appropriate messaging when the model is not reachable.
 *
 * Does not require authentication — the response contains no sensitive data.
 */

import { NextResponse } from "next/server";
import { createAiProvider } from "@/lib/ai/ai-provider.factory";

interface HealthResponse {
  available: boolean;
  provider: string;
  message: string;
}

export async function GET(): Promise<NextResponse<HealthResponse>> {
  try {
    const provider = createAiProvider();
    const available = await provider.isAvailable();

    return NextResponse.json({
      available,
      provider: provider.name,
      message: available
        ? `${provider.name} is reachable`
        : `${provider.name} is not reachable. Check that the inference server is running.`,
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Health check failed";
    return NextResponse.json(
      { available: false, provider: "unknown", message },
      { status: 503 },
    );
  }
}
