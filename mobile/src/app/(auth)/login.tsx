import { zodResolver } from "@hookform/resolvers/zod";
import { router } from "expo-router";
import { useForm } from "react-hook-form";
import { Alert } from "react-native";
import { Input, SocialButtons } from "@/forms";
import { loginSchema } from "@/lib/schemas";
import { supabase } from "@/lib/supabase";
import { Button, Screen, T, useColors } from "@/ui";

export default function Login() {
  const c = useColors();
  const { control, handleSubmit, formState } = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: "", password: "" },
  });
  const submit = handleSubmit(async (values) => {
    const { error } = await supabase.auth.signInWithPassword(values);
    if (!error) return;
    Alert.alert(
      "Couldn't sign in",
      error.message.includes("Invalid login credentials")
        ? "Incorrect email or password."
        : error.message.includes("Email not confirmed")
          ? "Please verify your email before signing in."
          : error.message,
    );
  });
  return (
    <Screen>
      <T size={30} bold color={c.primary}>CalorieMate</T>
      <T muted>Welcome back. Sign in to your account.</T>
      <SocialButtons />
      <T muted center>or</T>
      <Input control={control} name="email" label="Email" autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <Input control={control} name="password" label="Password" secureTextEntry autoComplete="current-password" />
      <Button title="Sign in" onPress={() => void submit()} loading={formState.isSubmitting} />
      <Button title="Forgot password?" variant="ghost" onPress={() => router.push("/forgot-password")} />
      <Button title="Create an account" variant="ghost" onPress={() => router.push("/sign-up")} />
    </Screen>
  );
}
