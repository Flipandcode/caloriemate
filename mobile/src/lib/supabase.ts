import { createClient } from "@supabase/supabase-js";
import * as Crypto from "expo-crypto";
import * as SecureStore from "expo-secure-store";
import { AppState } from "react-native";
import { config } from "./config";
import { chunkedStore } from "./util";

// PKCE needs getRandomValues and SHA-256, which React Native does not provide.
const g = globalThis as unknown as { crypto?: Record<string, unknown> };
g.crypto ??= {};
g.crypto.getRandomValues ??= Crypto.getRandomValues;
g.crypto.subtle ??= {
  digest: (_algorithm: unknown, data: BufferSource) => Crypto.digest(Crypto.CryptoDigestAlgorithm.SHA256, data),
};

export const supabase = createClient(config.supabaseUrl, config.supabaseKey, {
  auth: {
    storage: chunkedStore({
      getItem: (k) => SecureStore.getItemAsync(k),
      setItem: (k, v) => SecureStore.setItemAsync(k, v),
      removeItem: (k) => SecureStore.deleteItemAsync(k),
    }),
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
    flowType: "pkce",
  },
});

AppState.addEventListener("change", (state) => {
  if (state === "active") void supabase.auth.startAutoRefresh();
  else void supabase.auth.stopAutoRefresh();
});
