"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Markdown } from "@/components/Markdown";
import { useT } from "@/components/locale";
import { Button, Notice, TextArea } from "@/components/ui";

function blankChat(t) {
  return { id: crypto.randomUUID(), title: t("New chat"), messages: [], updatedAt: Date.now() };
}

function cleanMessage(message) {
  if (!message || (message.role !== "user" && message.role !== "assistant") || typeof message.content !== "string") return null;
  const steps = Array.isArray(message.steps)
    ? message.steps
        .filter((step) => step && typeof step.text === "string" && step.text.trim())
        .slice(-30)
        .map((step) => ({ text: step.text.slice(0, 500), error: Boolean(step.error) }))
    : [];
  return { role: message.role, content: message.content.slice(0, 8000), steps };
}

function readStore(teamId, t) {
  const fallback = blankChat(t);
  try {
    const raw = JSON.parse(localStorage.getItem(`ankiety-agent:${teamId}`) || "");
    const chats = Array.isArray(raw?.chats)
      ? raw.chats
          .map((chat) => {
            if (!chat || typeof chat.id !== "string") return null;
            const messages = Array.isArray(chat.messages) ? chat.messages.map(cleanMessage).filter(Boolean).slice(-40) : [];
            const title = typeof chat.title === "string" && chat.title.trim() ? chat.title.trim().slice(0, 80) : t("New chat");
            return { id: chat.id, title, messages, updatedAt: Number(chat.updatedAt) || Date.now() };
          })
          .filter(Boolean)
          .slice(0, 40)
      : [];
    if (!chats.length) return { teamId, activeId: fallback.id, chats: [fallback] };
    const activeId = chats.some((chat) => chat.id === raw.activeId) ? raw.activeId : chats[0].id;
    return { teamId, activeId, chats };
  } catch {
    return { teamId, activeId: fallback.id, chats: [fallback] };
  }
}

function persistStore(store) {
  try {
    const chats = store.chats.slice(0, 40).map((chat) => ({
      id: chat.id,
      title: chat.title,
      updatedAt: chat.updatedAt,
      messages: chat.messages.slice(-40).map((message) => ({
        role: message.role,
        content: message.content,
        steps: message.steps || [],
      })),
    }));
    localStorage.setItem(`ankiety-agent:${store.teamId}`, JSON.stringify({ activeId: store.activeId, chats }));
  } catch {
    // przeglądarka może odrzucić zapis, czat zostaje w pamięci
  }
}

function titleFrom(text, t) {
  const value = text.replace(/\s+/g, " ").trim();
  return value.length > 42 ? `${value.slice(0, 42)}…` : value || t("New chat");
}

function historyOf(messages) {
  return messages
    .filter((message) => (message.role === "user" || message.role === "assistant") && message.content.trim())
    .map((message) => ({ role: message.role, content: message.content }));
}

export function AgentPanel({ aiEnabled, teamId, onClose }) {
  const router = useRouter();
  const { t } = useT();
  const [store, setStore] = useState(null);
  const [input, setInput] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const threadRef = useRef(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  useEffect(() => {
    setStore(readStore(teamId, t));
  }, [teamId, t]);

  useEffect(() => {
    if (!store || store.teamId !== teamId) return;
    persistStore(store);
  }, [store, teamId]);

  const active = store?.chats.find((chat) => chat.id === store.activeId) || store?.chats[0] || null;

  useEffect(() => {
    const node = threadRef.current;
    if (!node) return;
    node.scrollTop = node.scrollHeight;
  }, [active?.messages, pending]);

  function patchChat(chatId, updater) {
    if (!mounted.current) return;
    setStore((current) => {
      if (!current || current.teamId !== teamId) return current;
      return {
        ...current,
        chats: current.chats.map((chat) => (chat.id === chatId ? updater(chat) : chat)),
      };
    });
  }

  function createChat() {
    if (pending) return;
    setStore((current) => {
      if (!current) return current;
      const open = current.chats.find((chat) => chat.id === current.activeId);
      if (open && open.messages.length === 0) return current;
      const chat = blankChat(t);
      return { ...current, activeId: chat.id, chats: [chat, ...current.chats].slice(0, 40) };
    });
    setError("");
  }

  async function send(event) {
    event.preventDefault();
    const text = input.trim();
    if (!text || pending || !aiEnabled || !active) return;
    const chatId = active.id;
    const previousMessages = active.messages;
    const previousTitle = active.title;
    const history = [...historyOf(previousMessages), { role: "user", content: text }];
    patchChat(chatId, (chat) => ({
      ...chat,
      title: chat.messages.some((message) => message.role === "user") ? chat.title : titleFrom(text, t),
      updatedAt: Date.now(),
      messages: [...chat.messages, { role: "user", content: text, steps: [] }, { role: "assistant", content: "", steps: [] }],
    }));
    setInput("");
    setError("");
    setPending(true);
    let sawStep = false;
    const replyError = t("Could not get a reply");
    try {
      const response = await fetch("/api/agent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          messages: history,
          screen: {
            path: window.location.pathname,
            search: window.location.search,
          },
        }),
      });
      const type = response.headers.get("content-type") || "";
      if (!response.ok || type.includes("application/json")) {
        const data = await response.json().catch(() => ({}));
        throw new Error(data.error || replyError);
      }
      const reader = response.body?.getReader();
      if (!reader) throw new Error(replyError);
      const decoder = new TextDecoder();
      let buffer = "";
      let gotReply = false;
      while (true) {
        const chunk = await reader.read();
        if (chunk.done) break;
        buffer += decoder.decode(chunk.value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() || "";
        for (const line of lines) {
          if (!line.trim()) continue;
          const payload = JSON.parse(line);
          if (payload.type === "step" && payload.text) {
            sawStep = true;
            patchChat(chatId, (chat) => ({
              ...chat,
              messages: chat.messages.map((message, index, all) => (
                index === all.length - 1 && message.role === "assistant"
                  ? { ...message, steps: [...(message.steps || []), { text: String(payload.text), error: Boolean(payload.error) }] }
                  : message
              )),
            }));
          } else if (payload.type === "changed") {
            router.refresh();
          } else if (payload.type === "reply") {
            gotReply = true;
            patchChat(chatId, (chat) => ({
              ...chat,
              messages: chat.messages.map((message, index, all) => (
                index === all.length - 1 && message.role === "assistant"
                  ? { ...message, content: payload.text || t("Done.") }
                  : message
              )),
            }));
            if (payload.changed) router.refresh();
          } else if (payload.type === "error") {
            throw new Error(payload.text || replyError);
          }
        }
      }
      if (!gotReply) {
        patchChat(chatId, (chat) => ({
          ...chat,
          messages: chat.messages.map((message, index, all) => (
            index === all.length - 1 && message.role === "assistant" && !message.content
              ? { ...message, content: t("Done.") }
              : message
          )),
        }));
      }
    } catch (err) {
      if (!sawStep) {
        patchChat(chatId, (chat) => ({ ...chat, title: previousTitle, messages: previousMessages }));
        if (mounted.current) setInput(text);
      }
      if (mounted.current) setError(err.message || replyError);
    } finally {
      if (mounted.current) setPending(false);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 border-b border-line">
        <div className="flex items-center justify-between gap-3 px-4 py-3">
          <div>
            <p className="text-sm font-semibold">{t("Agent AI")}</p>
            <p className="text-xs text-muted">{t("Ask for changes to this account.")}</p>
          </div>
          <Button variant="ghost" icon="x" onClick={onClose} aria-label={t("Close")}>
            {t("Close")}
          </Button>
        </div>
        <div className="flex items-center gap-2 overflow-x-auto px-3 pb-3">
          <Button variant="secondary" icon="plus" className="shrink-0" onClick={createChat} disabled={pending || !store}>
            {t("New chat")}
          </Button>
          {(store?.chats || []).map((chat) => (
            <button
              key={chat.id}
              type="button"
              onClick={() => {
                setStore((current) => (current ? { ...current, activeId: chat.id } : current));
                setError("");
              }}
              className={`max-w-40 shrink-0 truncate rounded-lg px-3 py-1.5 text-sm ${chat.id === active?.id ? "bg-accent-soft font-medium text-accent-dark" : "text-muted hover:bg-paper hover:text-ink"}`}
            >
              {chat.title}
            </button>
          ))}
        </div>
      </div>
      <div ref={threadRef} aria-live="polite" className="flex min-h-0 flex-1 flex-col gap-3 overflow-auto px-4 py-4">
        {!aiEnabled ? <Notice tone="info">{t("OPENAI_API_KEY is missing. The agent is disabled.")}</Notice> : null}
        <Notice tone="error">{error}</Notice>
        {active && active.messages.length === 0 && aiEnabled ? (
          <p className="text-sm leading-6 text-muted">
            {t("Ask me to create surveys, check results, invite people, or change collectors.")}
          </p>
        ) : null}
        {(active?.messages || []).map((message, index) => (
          message.role === "user" ? (
            <div key={`${message.role}-${index}`} className="ml-auto max-w-[90%] rounded-2xl bg-accent-soft px-3 py-2 text-sm leading-6 text-ink">
              {message.content}
            </div>
          ) : (
            <div key={`${message.role}-${index}`} className="max-w-[90%] space-y-2">
              {message.steps?.length ? (
                <ul className="space-y-1 text-xs leading-5">
                  {message.steps.map((step, stepIndex) => (
                    <li key={stepIndex} className={step.error ? "text-rose-700" : "text-muted"}>{step.text}</li>
                  ))}
                </ul>
              ) : null}
              {message.content ? (
                <div className="rounded-2xl bg-paper px-3 py-2 text-ink"><Markdown text={message.content} /></div>
              ) : null}
            </div>
          )
        ))}
        {pending ? <p className="text-sm text-muted">{t("Working…")}</p> : null}
      </div>
      <form className="shrink-0 border-t border-line p-4" onSubmit={send}>
        <TextArea
          label={t("Message")}
          rows={3}
          maxLength={4000}
          value={input}
          disabled={!aiEnabled || pending || !active}
          placeholder={t("For example: create a customer satisfaction survey")}
          onChange={(event) => setInput(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter" && !event.shiftKey) {
              event.preventDefault();
              event.currentTarget.form?.requestSubmit();
            }
          }}
        />
        <div className="mt-3 flex justify-end">
          <Button type="submit" icon="send" disabled={!aiEnabled || pending || !active || !input.trim()}>
            {pending ? t("Sending…") : t("Send")}
          </Button>
        </div>
      </form>
    </div>
  );
}