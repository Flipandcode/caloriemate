import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { api } from "@/lib/api";
import type { ChatMessage } from "@/lib/types";
import { chatPayload } from "@/lib/util";
import { Button, Card, Field, Grow, Loading, Notice, Row, Screen, T, useColors } from "@/ui";

const STARTERS = [
  "How many calories do I have left today?",
  "Suggest a high-protein dinner within my remaining budget",
  "What should I eat to hit my protein target today?",
];

export default function Assistant() {
  const c = useColors();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [input, setInput] = useState("");
  const chat = useMutation({
    mutationFn: (history: ChatMessage[]) =>
      api<{ message: ChatMessage }>("/api/assistant/chat", { method: "POST", body: { messages: chatPayload(history) }, timeoutMs: 90_000 }),
    onSuccess: ({ message }) => setMessages((current) => [...current, message]),
    onError: () => {}, // shown inline with a retry button
  });
  const send = (text: string) => {
    const content = text.trim();
    if (!content || chat.isPending) return;
    const next: ChatMessage[] = [...messages, { role: "user", content }];
    setMessages(next);
    setInput("");
    chat.mutate(next);
  };

  return (
    <Screen>
      <T size={24} bold>Assistant</T>
      <T muted size={13}>Knows your targets and today's meals. AI answers can be wrong and are not medical advice.</T>
      {messages.length === 0 ? STARTERS.map((s) => <Button key={s} title={s} variant="outline" onPress={() => send(s)} />) : null}
      {messages.map((m, i) => (
        <Card key={i}>
          <T size={12} bold color={m.role === "user" ? c.muted : c.primary}>{m.role === "user" ? "You" : "CalorieMate"}</T>
          <T>{m.content}</T>
        </Card>
      ))}
      {chat.isPending ? <Loading /> : null}
      {chat.error ? (
        <>
          <Notice>{chat.error.message}</Notice>
          <Button title="Retry" variant="outline" onPress={() => chat.mutate(messages)} />
        </>
      ) : null}
      <Row>
        <Grow><Field value={input} onChangeText={setInput} placeholder="Ask about your nutrition…" maxLength={2000} returnKeyType="send" onSubmitEditing={() => send(input)} /></Grow>
        <Button title="Send" disabled={!input.trim() || chat.isPending} onPress={() => send(input)} />
      </Row>
    </Screen>
  );
}
