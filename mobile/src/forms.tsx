import * as AppleAuthentication from "expo-apple-authentication";
import { useState } from "react";
import { Controller, type Control, type FieldValues, type Path } from "react-hook-form";
import { Alert, Platform, useColorScheme, type TextInputProps } from "react-native";
import { signInWithApple, signInWithGoogle } from "./lib/auth";
import { config } from "./lib/config";
import { Button, Field } from "./ui";

export function Input<V extends FieldValues>({ control, name, ...props }: TextInputProps & {
  control: Control<V>; name: Path<V>; label?: string;
}) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field, fieldState }) => (
        <Field {...props} value={field.value ?? ""} onChangeText={field.onChange} onBlur={field.onBlur} error={fieldState.error?.message} />
      )}
    />
  );
}

export function SocialButtons() {
  const [busy, setBusy] = useState(false);
  const scheme = useColorScheme();
  const run = async (signIn: () => Promise<void>) => {
    setBusy(true);
    try {
      await signIn();
    } catch (e) {
      Alert.alert("Sign-in failed", (e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      <Button title="Continue with Google" variant="outline" loading={busy} onPress={() => void run(signInWithGoogle)} />
      {Platform.OS === "ios" && config.appleSignIn ? (
        <AppleAuthentication.AppleAuthenticationButton
          buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
          buttonStyle={scheme === "dark"
            ? AppleAuthentication.AppleAuthenticationButtonStyle.WHITE
            : AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
          cornerRadius={12}
          style={{ height: 46 }}
          onPress={() => void run(signInWithApple)}
        />
      ) : null}
    </>
  );
}
