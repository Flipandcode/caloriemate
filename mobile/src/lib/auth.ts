import type { EmailOtpType, Session } from "@supabase/supabase-js";
import * as AppleAuthentication from "expo-apple-authentication";
import * as Crypto from "expo-crypto";
import * as Linking from "expo-linking";
import * as WebBrowser from "expo-web-browser";
import { create } from "zustand";
import { supabase } from "./supabase";

export const useAuth = create<{ session: Session | null; ready: boolean; recovering: boolean }>(() => ({
  session: null,
  ready: false,
  recovering: false,
}));

supabase.auth.onAuthStateChange((event, session) => {
  useAuth.setState({
    session,
    ready: true,
    ...(event === "SIGNED_OUT" ? { recovering: false } : {}),
    ...(event === "PASSWORD_RECOVERY" ? { recovering: true } : {}),
  });
});

export const callbackUrl = (params?: Record<string, string>) => Linking.createURL("auth/callback", { queryParams: params });

export interface CallbackParams {
  code?: string;
  token_hash?: string;
  type?: string;
  error_description?: string;
}

// On Android both the browser session and the deep link can deliver the same code.
const exchanges = new Map<string, Promise<void>>();

export function finishAuth({ code, token_hash, type, error_description }: CallbackParams): Promise<void> {
  if (error_description) return Promise.reject(new Error(error_description));
  const key = code ?? token_hash;
  if (!key) return Promise.reject(new Error("Invalid or expired link."));
  let pending = exchanges.get(key);
  if (!pending) {
    pending = (async () => {
      if (type === "recovery") useAuth.setState({ recovering: true });
      const { error } = code
        ? await supabase.auth.exchangeCodeForSession(code)
        : await supabase.auth.verifyOtp({ token_hash: token_hash!, type: type as EmailOtpType });
      if (error) {
        useAuth.setState({ recovering: false });
        throw error;
      }
    })();
    exchanges.set(key, pending);
  }
  return pending;
}

export async function signInWithGoogle(): Promise<void> {
  const redirectTo = callbackUrl();
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error) throw error;
  const result = await WebBrowser.openAuthSessionAsync(data.url, redirectTo);
  if (result.type !== "success") return;
  const { queryParams } = Linking.parse(result.url);
  await finishAuth((queryParams ?? {}) as CallbackParams);
}

export async function signInWithApple(): Promise<void> {
  const nonce = Crypto.randomUUID();
  const hashed = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, nonce);
  let token: string | null;
  try {
    token = (
      await AppleAuthentication.signInAsync({
        requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL],
        nonce: hashed,
      })
    ).identityToken;
  } catch (e) {
    if ((e as { code?: string }).code === "ERR_REQUEST_CANCELED") return;
    throw e;
  }
  if (!token) throw new Error("Apple did not return an identity token.");
  const { error } = await supabase.auth.signInWithIdToken({ provider: "apple", token, nonce });
  if (error) throw error;
}

export async function signOut(): Promise<void> {
  const { error } = await supabase.auth.signOut({ scope: "local" });
  if (error) throw error;
}
