"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, Button, Notice, TextArea } from "@/components/ui";

export function AgentPanel({ aiEnabled, onClose }) {
  const router = useRouter();
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function send(event) {
    event.preventDefault();
    const text = input.trim();
    if (!text || pending || !aiEnabled) return;
    const next = [...messages, { role: "user", content: text }];
    setMessages(next);
    setInput("");
    setError("");
    setPending(true);
    try {
      const data = await api("/api/agent", { method: "POST", body: { messages: next } });
      setMessages([...next, { role: "assistant", content: data.reply || "Gotowe." }]);
      if (data.changed) router.refresh();
    } catch (err) {
      setMessages(messages);
      setInput(text);
      setError(err.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex items-center justify-between border-b border-line px-4 py-3">
        <div>
          <p className="text-sm font-semibold">AGENT</p>
          <p className="text-xs text-muted">Pyta i zmienia dane tego konta.</p>
        </div>
        <Button variant="ghost" onClick={onClose} aria-label="Zamknij">
          Zamknij
        </Button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto px-4 py-4">
        {!aiEnabled ? <Notice tone="info">Brak klucza OPENAI_API_KEY. Agent jest wyłączony.</Notice> : null}
        <Notice tone="error">{error}</Notice>
        {messages.length === 0 && aiEnabled ? (
          <p className="text-sm leading-6 text-muted">
            Napisz, co mam zrobić. Mogę zakładać ankiety, sprawdzać wyniki, zapraszać osoby i zmieniać zbieranie.
          </p>
        ) : null}
        {messages.map((message, index) => (
          <div
            key={`${message.role}-${index}`}
            className={`max-w-[90%] rounded-2xl px-3 py-2 text-sm leading-6 ${message.role === "user" ? "ml-auto bg-accent-soft text-ink" : "bg-paper text-ink"}`}
          >
            {message.content}
          </div>
        ))}
        {pending ? <p className="text-sm text-muted">Pracuję…</p> : null}
      </div>
      <form className="border-t border-line p-4" onSubmit={send}>
        <TextArea
          label="Wiadomość"
          rows={3}
          maxLength={4000}
          value={input}
          disabled={!aiEnabled || pending}
          placeholder="Na przykład: utwórz ankietę o satysfakcji klientów"
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <div className="mt-3 flex justify-end">
          <Button type="submit" disabled={!aiEnabled || pending || !input.trim()}>
            {pending ? "Wysyłanie…" : "Wyślij"}
          </Button>
        </div>
      </form>
    </div>
  );
}
