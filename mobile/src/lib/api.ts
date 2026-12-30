import { config } from "./config";
import { supabase } from "./supabase";

export class ApiError extends Error {
  constructor(message: string, readonly status: number) {
    super(message);
  }
}

/** Calls the deployed Vercel API as the signed-in user. Requires the Bearer-token backend patch. */
export async function api<T>(
  path: string,
  { method = "GET", body, timeoutMs = 30000 }: { method?: string; body?: unknown; timeoutMs?: number } = {},
): Promise<T> {
  const { data } = await supabase.auth.getSession();
  const token = data.session?.access_token;
  if (!token) throw new ApiError("Please sign in again.", 401);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response: Response;
  try {
    response = await fetch(`${config.apiUrl}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: controller.signal,
    });
  } catch {
    throw new ApiError(
      controller.signal.aborted ? "The request timed out. Please try again." : "No connection. Check your internet and try again.",
      0,
    );
  } finally {
    clearTimeout(timer);
  }

  const json = (await response.json().catch(() => null)) as { data: T; error: { message: string } | null } | null;
  if (response.status === 401) {
    throw new ApiError("The server rejected your sign-in. Check that the mobile auth patch is deployed.", 401);
  }
  if (!response.ok || !json || json.error) {
    throw new ApiError(json?.error?.message ?? `Request failed (${response.status})`, response.status);
  }
  return json.data;
}
