/**
 * Thin wrapper around expo-speech-recognition for the Describe tab.
 * Keeps all speech logic out of the screen component.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ExpoSpeechRecognitionModule,
  useSpeechRecognitionEvent,
} from "expo-speech-recognition";

export type SpeechState = "idle" | "listening" | "error";

interface UseSpeechInputOptions {
  /** Called with each final transcript chunk to append to existing text. */
  onTranscript: (chunk: string) => void;
  maxLength?: number;
}

interface UseSpeechInputResult {
  state: SpeechState;
  /** Interim (not yet final) text shown while listening. */
  interimText: string;
  error: string | null;
  toggle: () => void;
  stop: () => void;
}

export function useSpeechInput({ onTranscript, maxLength = 1000 }: UseSpeechInputOptions): UseSpeechInputResult {
  const [state, setState] = useState<SpeechState>("idle");
  const [interimText, setInterimText] = useState("");
  const [error, setError] = useState<string | null>(null);
  // Prevent stale closure in event handlers.
  const onTranscriptRef = useRef(onTranscript);
  useEffect(() => { onTranscriptRef.current = onTranscript; }, [onTranscript]);
  const maxLengthRef = useRef(maxLength);
  useEffect(() => { maxLengthRef.current = maxLength; }, [maxLength]);

  useSpeechRecognitionEvent("start", () => {
    setState("listening");
    setError(null);
    setInterimText("");
  });

  useSpeechRecognitionEvent("end", () => {
    setState("idle");
    setInterimText("");
  });

  useSpeechRecognitionEvent("result", (e) => {
    const first = e.results[0];
    if (!first) return;
    const transcript = first.transcript;
    if (e.isFinal) {
      onTranscriptRef.current(transcript);
      setInterimText("");
    } else {
      setInterimText(transcript);
    }
  });

  useSpeechRecognitionEvent("error", (e) => {
    setState("error");
    setInterimText("");
    if (e.error === "not-allowed" || e.error === "service-not-allowed") {
      setError("Microphone permission denied.");
    } else if (e.error === "no-speech") {
      setError("No speech detected. Try again.");
    } else if (e.error === "network") {
      setError("Network error — check your connection.");
    } else if (e.error === "aborted") {
      setError(null);
      setState("idle");
    } else {
      setError("Speech recognition error. Try again.");
    }
  });

  const stop = useCallback(() => {
    ExpoSpeechRecognitionModule.stop();
  }, []);

  const start = useCallback(async () => {
    setError(null);
    setInterimText("");

    const { granted } = await ExpoSpeechRecognitionModule.requestPermissionsAsync();
    if (!granted) {
      setError("Microphone permission denied.");
      setState("error");
      return;
    }

    ExpoSpeechRecognitionModule.start({
      lang: "en-IN",
      interimResults: true,
      continuous: false,
    });
  }, []);

  const toggle = useCallback(() => {
    if (state === "listening") {
      stop();
    } else {
      void start();
    }
  }, [state, start, stop]);

  // Stop on unmount.
  useEffect(() => {
    return () => {
      ExpoSpeechRecognitionModule.abort();
    };
  }, []);

  return { state, interimText, error, toggle, stop };
}
