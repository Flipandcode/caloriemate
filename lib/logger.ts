/**
 * Structured logger — SERVER SIDE ONLY.
 *
 * Emits newline-delimited JSON to stdout so log aggregators (Vercel Log Drains,
 * Datadog, Logtail) can parse structured fields without regex scraping.
 *
 * Rules:
 * - Never log access tokens, API keys, raw images or base64 data.
 * - Never log personally identifiable information (PII).
 * - user_id may appear as an opaque identifier for correlation only.
 * - image payloads must never appear in log output.
 *
 * Usage:
 *   import { log } from "@/lib/logger";
 *   log.info("food_analysis_start", { user_id, input_type: "image", model: "gemini-3.5-flash-lite" });
 *   log.warn("usda_miss",           { food_name: "dal tadka", fallback: "ai_estimator" });
 *   log.error("provider_error",     { provider: "groq", code: "timeout", latency_ms: 30000 });
 */

export type LogLevel = "debug" | "info" | "warn" | "error";

export interface LogEntry {
  ts:      string;       // ISO-8601 timestamp
  level:   LogLevel;
  event:   string;       // snake_case event name, e.g. "food_analysis_start"
  [key: string]: unknown; // structured fields — no tokens, no PII beyond user_id
}

/**
 * Redact known sensitive field names before logging.
 * This is a defence-in-depth measure — callers should not pass sensitive data.
 */
const REDACTED_KEYS = new Set([
  "api_key", "apiKey", "token", "access_token", "accessToken",
  "authorization", "password", "secret", "imageBase64", "image_base64",
  "base64", "data_uri", "dataUri",
]);

function sanitise(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (REDACTED_KEYS.has(k)) {
      out[k] = "[REDACTED]";
    } else if (typeof v === "string" && v.length > 2000) {
      // Truncate very long strings (e.g. if a base64 accidentally arrives here)
      out[k] = v.slice(0, 200) + "…[truncated]";
    } else {
      out[k] = v;
    }
  }
  return out;
}

function emit(level: LogLevel, event: string, fields: Record<string, unknown> = {}): void {
  const entry: LogEntry = {
    ts:    new Date().toISOString(),
    level,
    event,
    ...sanitise(fields),
  };
  // Use process.stdout.write to avoid console.log's formatting overhead
  // and to ensure the JSON is on a single line.
  try {
    process.stdout.write(JSON.stringify(entry) + "\n");
  } catch {
    // Fallback: in environments where stdout is unavailable
    console.log(JSON.stringify(entry));
  }
}

export const log = {
  debug: (event: string, fields?: Record<string, unknown>) => emit("debug", event, fields),
  info:  (event: string, fields?: Record<string, unknown>) => emit("info",  event, fields),
  warn:  (event: string, fields?: Record<string, unknown>) => emit("warn",  event, fields),
  error: (event: string, fields?: Record<string, unknown>) => emit("error", event, fields),
} as const;
