"use client";

import { useCallback, useEffect, useRef, useState } from "react";

type SpeechState = "idle" | "listening" | "error";

interface UseSpeechInputOptions {
  /** Called with each final transcript chunk to append to existing text. */
  onTranscript: (chunk: string) => void;
  /** Max chars the target textarea allows; used to gate appending. */
  maxLength?: number;
}

interface UseSpeechInputResult {
  supported: boolean;
  state: SpeechState;
  interimText: string;
  error: string | null;
  toggle: () => void;
  stop: () => void;
}

// ── Minimal ambient types for the Web Speech API ─────────────────────────────
// The project's tsconfig targets ES2017 without the speech API lib, so we
// declare just enough here rather than bumping the entire lib config.

interface SpeechRecognitionResult {
  readonly isFinal: boolean;
  readonly length: number;
  item(index: number): SpeechRecognitionAlternative;
  [index: number]: SpeechRecognitionAlternative;
}

interface SpeechRecognitionAlternative {
  readonly transcript: string;
  readonly confidence: number;
}

interface SpeechRecognitionResultList {
  readonly length: number;
  item(index: number): SpeechRecognitionResult;
  [index: number]: SpeechRecognitionResult;
}

interface SpeechRecognitionEvent extends Event {
  readonly resultIndex: number;
  readonly results: SpeechRecognitionResultList;
}

interface SpeechRecognitionErrorEvent extends Event {
  readonly error: string;
  readonly message: string;
}

interface ISpeechRecognition extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  maxAlternatives: number;
  onstart: ((e: Event) => void) | null;
  onresult: ((e: SpeechRecognitionEvent) => void) | null;
  onerror: ((e: SpeechRecognitionErrorEvent) => void) | null;
  onend: ((e: Event) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

interface ISpeechRecognitionConstructor {
  new(): ISpeechRecognition;
}

declare global {
  interface Window {
    SpeechRecognition?: ISpeechRecognitionConstructor;
    webkitSpeechRecognition?: ISpeechRecognitionConstructor;
  }
}
// ─────────────────────────────────────────────────────────────────────────────

function getRecognitionClass(): ISpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition ?? window.webkitSpeechRecognition ?? null;
}

export function useSpeechInput({ onTranscript, maxLength = 1000 }: UseSpeechInputOptions): UseSpeechInputResult {
  const supported = typeof window !== "undefined" && getRecognitionClass() !== null;
  const [state, setState] = useState<SpeechState>("idle");
  const [interimText, setInterimText] = useState("");
  const [error, setError] = useState<string | null>(null);
  const recRef = useRef<ISpeechRecognition | null>(null);

  const stop = useCallback(() => {
    recRef.current?.stop();
  }, []);

  const start = useCallback(() => {
    const RecClass = getRecognitionClass();
    if (!RecClass) return;

    setError(null);
    setInterimText("");

    const rec = new RecClass();
    rec.lang = "en-IN";
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    recRef.current = rec;

    rec.onstart = () => setState("listening");

    rec.onresult = (e: SpeechRecognitionEvent) => {
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const result = e.results[i];
        if (!result) continue;
        const transcript = result[0]?.transcript ?? "";
        if (result.isFinal) {
          onTranscript(transcript);
          setInterimText("");
        } else {
          interim += transcript;
        }
      }
      if (interim) setInterimText(interim);
    };

    rec.onerror = (e: SpeechRecognitionErrorEvent) => {
      if (e.error === "not-allowed" || e.error === "service-not-allowed") {
        setError("Microphone permission denied.");
      } else if (e.error === "no-speech") {
        setError("No speech detected. Try again.");
      } else if (e.error === "network") {
        setError("Network error — check your connection.");
      } else if (e.error === "aborted") {
        setError(null);
      } else {
        setError("Speech recognition error. Try again.");
      }
      setState("idle");
      setInterimText("");
      recRef.current = null;
    };

    rec.onend = () => {
      setState("idle");
      setInterimText("");
      recRef.current = null;
    };

    rec.start();
  }, [onTranscript]);

  const toggle = useCallback(() => {
    if (state === "listening") {
      stop();
    } else {
      start();
    }
  }, [state, start, stop]);

  // Stop on unmount.
  useEffect(() => {
    return () => { recRef.current?.stop(); };
  }, []);

  if (!supported) {
    return { supported: false, state: "idle", interimText: "", error: null, toggle: () => {}, stop: () => {} };
  }

  return { supported, state, interimText, error, toggle, stop };
}
