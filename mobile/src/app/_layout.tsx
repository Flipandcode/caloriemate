import { QueryClientProvider } from "@tanstack/react-query";
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import { useColorScheme } from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { signOut, useAuth } from "@/lib/auth";
import { queryClient, useProfile } from "@/lib/queries";
import { Button, Failed } from "@/ui";

void SplashScreen.preventAutoHideAsync();

function Navigator() {
  const { session, ready, recovering } = useAuth();
  const profile = useProfile();
  const signedIn = !!session;
  const loading = !ready || (signedIn && profile.isPending);

  useEffect(() => {
    if (!loading) SplashScreen.hide();
  }, [loading]);

  useEffect(() => {
    if (ready && !signedIn) queryClient.clear();
  }, [ready, signedIn]);

  if (loading) return null;
  // Never fall through to onboarding just because the profile could not be read.
  if (signedIn && !profile.data && profile.error) {
    return (
      <SafeAreaView style={{ flex: 1, justifyContent: "center", padding: 16, gap: 12 }}>
        <Failed error={profile.error} retry={() => void profile.refetch()} />
        <Button title="Sign out" variant="ghost" onPress={() => void signOut()} />
      </SafeAreaView>
    );
  }
  const onboarded = !!profile.data?.onboarding_completed;

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Protected guard={signedIn && !recovering && onboarded}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="add" options={{ presentation: "modal", headerShown: true, title: "Add food" }} />
      </Stack.Protected>
      <Stack.Protected guard={signedIn && !recovering}>
        <Stack.Screen name="onboarding" />
      </Stack.Protected>
      <Stack.Protected guard={signedIn}>
        <Stack.Screen name="update-password" options={{ headerShown: true, title: "New password" }} />
      </Stack.Protected>
      <Stack.Protected guard={!signedIn}>
        <Stack.Screen name="(auth)" />
      </Stack.Protected>
      <Stack.Screen name="auth/callback" />
    </Stack>
  );
}

export default function RootLayout() {
  const scheme = useColorScheme();
  return (
    <SafeAreaProvider>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider value={scheme === "dark" ? DarkTheme : DefaultTheme}>
          <StatusBar style="auto" />
          <Navigator />
        </ThemeProvider>
      </QueryClientProvider>
    </SafeAreaProvider>
  );
}
