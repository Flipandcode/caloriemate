/**
 * GET /api/ai/health
 *
 * Returns the AI provider availability status.
 *
 * Requires authentication (audit finding H4): the probe performs outbound
 * provider calls, so an unauthenticated endpoint would be a cost/abuse vector.
 * The result is cached in-process for HEALTH_CACHE_MS so bursts of health
 * checks resolve without additional outbound traffic.
 */

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAiProvider } from "@/lib/ai/ai-provider.factory";
import { log } from "@/lib/logger";

interface HealthResponse {
  available: boolean;
  provider: string;
  message: string;
}

const HEALTH_CACHE_MS = 60_000;

let cached: { at: number; body: HealthResponse } | null = null;

export async function GET(): Promise<NextResponse<HealthResponse>> {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims) {
    return NextResponse.json(
      { available: false, provider: "unknown", message: "Unauthorized" },
      { status: 401 },
    );
  }

  if (cached && Date.now() - cached.at < HEALTH_CACHE_MS) {
    return NextResponse.json(cached.body);
  }

  try {
    const provider = createAiProvider();
    const started = Date.now();
    const available = await provider.isAvailable();
    const latencyMs = Date.now() - started;

    log.info("ai_health_check", { provider: provider.name, available, latency_ms: latencyMs });

    const body: HealthResponse = {
      available,
      provider: provider.name,
      message: available
        ? `${provider.name} is reachable`
        : `${provider.name} is not reachable. Check that the inference server is running.`,
    };
    cached = { at: Date.now(), body };
    return NextResponse.json(body);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Health check failed";
    log.error("ai_health_error", { error: message });
    return NextResponse.json(
      { available: false, provider: "unknown", message },
      { status: 503 },
    );
  }
}
