/**
 * In-process rate limiter for AI endpoints.
 *
 * Uses a sliding window counter per user ID.
 *
 * Note: This is a per-process limiter suitable for single-instance deployment
 * or as a first line of defence. For multi-instance production deployments,
 * back this with a Redis-based distributed limiter (e.g. Upstash Rate Limit).
 *
 * Limits:
 *   - Food analysis: 20 requests per hour per user
 *   - Assistant: 60 messages per hour per user
 */

interface WindowEntry {
  count: number;
  windowStart: number;
}

const store = new Map<string, WindowEntry>();

/** Remove entries older than their window to prevent unbounded growth. */
function cleanup(windowMs: number) {
  const now = Date.now();
  for (const [key, entry] of store.entries()) {
    if (now - entry.windowStart > windowMs * 2) {
      store.delete(key);
    }
  }
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetInMs: number;
}

/**
 * Check whether a user is within the rate limit for a given action.
 * Increments the counter if allowed.
 */
export function checkRateLimit(
  userId: string,
  action: "food_analysis" | "assistant",
): RateLimitResult {
  const limits: Record<typeof action, { max: number; windowMs: number }> = {
    food_analysis: { max: 20,  windowMs: 60 * 60 * 1000 }, // 20/hour
    assistant:     { max: 60,  windowMs: 60 * 60 * 1000 }, // 60/hour
  };

  const { max, windowMs } = limits[action];
  const key = `${userId}:${action}`;
  const now = Date.now();

  // Periodic cleanup (~1% of requests)
  if (Math.random() < 0.01) cleanup(windowMs);

  const entry = store.get(key);

  if (!entry || now - entry.windowStart > windowMs) {
    // New window
    store.set(key, { count: 1, windowStart: now });
    return { allowed: true, remaining: max - 1, resetInMs: windowMs };
  }

  if (entry.count >= max) {
    const resetInMs = windowMs - (now - entry.windowStart);
    return { allowed: false, remaining: 0, resetInMs };
  }

  entry.count += 1;
  return {
    allowed: true,
    remaining: max - entry.count,
    resetInMs: windowMs - (now - entry.windowStart),
  };
}
