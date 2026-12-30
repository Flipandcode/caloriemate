import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { finishAuth, useAuth, type CallbackParams } from "@/lib/auth";
import { Button, Loading, Screen, T } from "@/ui";

export default function AuthCallback() {
  const { code, token_hash, type, error_description } = useLocalSearchParams() as CallbackParams;
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const { session, recovering } = useAuth();

  useEffect(() => {
    finishAuth({ code, token_hash, type, error_description }).then(
      () => setDone(true),
      (e: Error) => setError(e.message),
    );
  }, [code, token_hash, type, error_description]);

  useEffect(() => {
    if (done && session) router.replace(recovering ? "/update-password" : "/");
  }, [done, session, recovering]);

  return (
    <Screen>
      {error ? (
        <>
          <T center>{error}</T>
          <Button title="Back to the app" onPress={() => router.replace("/")} />
        </>
      ) : (
        <Loading />
      )}
    </Screen>
  );
}
