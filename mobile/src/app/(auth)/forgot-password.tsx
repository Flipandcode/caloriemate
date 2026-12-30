import { zodResolver } from "@hookform/resolvers/zod";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { Alert } from "react-native";
import { Input } from "@/forms";
import { callbackUrl } from "@/lib/auth";
import { emailSchema } from "@/lib/schemas";
import { supabase } from "@/lib/supabase";
import { Button, Card, Screen, T } from "@/ui";

export default function ForgotPassword() {
  const [sent, setSent] = useState(false);
  const { control, handleSubmit, formState } = useForm({ resolver: zodResolver(emailSchema), defaultValues: { email: "" } });
  const submit = handleSubmit(async ({ email }) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: callbackUrl({ type: "recovery" }) });
    if (error) return Alert.alert("Couldn't send link", error.message);
    setSent(true);
  });
  return (
    <Screen edges={false}>
      {sent ? (
        <Card><T>If an account exists, a reset link is on its way. Open it on this phone.</T></Card>
      ) : (
        <>
          <Input control={control} name="email" label="Email" autoCapitalize="none" keyboardType="email-address" autoComplete="email" />
          <Button title="Send reset link" onPress={() => void submit()} loading={formState.isSubmitting} />
        </>
      )}
    </Screen>
  );
}
