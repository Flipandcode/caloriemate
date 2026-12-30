import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Alert } from "react-native";
import { Input, SocialButtons } from "@/forms";
import { callbackUrl } from "@/lib/auth";
import { signUpSchema } from "@/lib/schemas";
import { supabase } from "@/lib/supabase";
import { Button, Card, Screen, T } from "@/ui";

export default function SignUp() {
  const [sentTo, setSentTo] = useState("");
  const { control, handleSubmit, formState } = useForm({
    resolver: zodResolver(signUpSchema),
    defaultValues: { email: "", password: "", confirm_password: "" },
  });
  const submit = handleSubmit(async ({ email, password }) => {
    const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: callbackUrl() } });
    if (error) return Alert.alert("Couldn't create account", error.message);
    if (!data.session) setSentTo(email);
  });
  if (sentTo) {
    return (
      <Screen edges={false}>
        <Card>
          <T size={20} bold>Check your email</T>
          <T>If this is a new account, a confirmation link is on its way to {sentTo}. Open it on this phone.</T>
        </Card>
      </Screen>
    );
  }
  return (
    <Screen edges={false}>
      <SocialButtons />
      <T muted center>or</T>
      <Input control={control} name="email" label="Email" autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
      <Input control={control} name="password" label="Password (8+ characters)" secureTextEntry autoComplete="new-password" />
      <Input control={control} name="confirm_password" label="Confirm password" secureTextEntry autoComplete="new-password" />
      <Button title="Create account" onPress={() => void submit()} loading={formState.isSubmitting} />
    </Screen>
  );
}
