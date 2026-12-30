import { zodResolver } from "@hookform/resolvers/zod";
import { router } from "expo-router";
import { useForm } from "react-hook-form";
import { Alert } from "react-native";
import { Input } from "@/forms";
import { useAuth } from "@/lib/auth";
import { newPasswordSchema } from "@/lib/schemas";
import { supabase } from "@/lib/supabase";
import { Button, Screen } from "@/ui";

export default function UpdatePassword() {
  const { control, handleSubmit, formState } = useForm({
    resolver: zodResolver(newPasswordSchema),
    defaultValues: { password: "", confirm_password: "" },
  });
  const submit = handleSubmit(async ({ password }) => {
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return Alert.alert("Couldn't update password", error.message);
    useAuth.setState({ recovering: false });
    Alert.alert("Password updated");
    // Let the route guards update before navigating.
    setTimeout(() => router.replace("/"), 0);
  });
  return (
    <Screen edges={false}>
      <Input control={control} name="password" label="New password" secureTextEntry autoComplete="new-password" />
      <Input control={control} name="confirm_password" label="Confirm password" secureTextEntry autoComplete="new-password" />
      <Button title="Update password" onPress={() => void submit()} loading={formState.isSubmitting} />
    </Screen>
  );
}
