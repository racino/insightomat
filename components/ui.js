"use client";

import { forwardRef, useState } from "react";
import { Icon } from "@/components/icons";
import { buttonClass, fieldClass, noticeClass } from "@/lib/styles";

export const Button = forwardRef(function Button({ variant = "primary", className = "", type = "button", icon, children, ...props }, ref) {
  return (
    <button ref={ref} type={type} className={buttonClass(variant, className)} {...props}>
      {icon ? <Icon name={icon} /> : null}
      {children}
    </button>
  );
});

function noticeText(node) {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(noticeText).join("");
  if (typeof node === "object" && node.props) return noticeText(node.props.children);
  return "";
}

function limitKind(text) {
  const hit = text.includes("Osiągnięto limit");
  const email = hit && text.includes("e-maili na konto");
  const tokens = hit && text.includes("tokenów na konto");
  if (email && tokens) return "both";
  if (email) return "email";
  if (tokens) return "tokens";
  return "";
}

function LimitUnlock({ kind }) {
  const [state, setState] = useState("idle");
  const [note, setNote] = useState("");

  async function ask() {
    setState("pending");
    setNote("");
    try {
      const data = await api("/api/settings/limit-request", { method: "POST", body: { kind } });
      setState("sent");
      setNote(data.message || "Daliśmy znać. Odezwiemy się w sprawie limitu.");
    } catch (error) {
      setState("idle");
      setNote(error.message || "Nie udało się wysłać prośby.");
    }
  }

  if (state === "sent") return <p className="mt-2">{note}</p>;

  return (
    <div className="mt-2">
      <Button variant="secondary" icon="send" className="h-auto whitespace-normal text-left" disabled={state === "pending"} onClick={ask}>
        {state === "pending" ? "Wysyłanie…" : "Daj nam znać, by odblokować Twój limit"}
      </Button>
      {note ? <p className="mt-2">{note}</p> : null}
    </div>
  );
}

export function Notice({ tone = "error", children }) {
  if (!children) return null;
  const kind = limitKind(noticeText(children));
  return (
    <div className={noticeClass(tone)}>
      {children}
      {kind ? <LimitUnlock kind={kind} /> : null}
    </div>
  );
}

export const TextField = forwardRef(function TextField({ label, hint, ...props }, ref) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block font-medium text-ink">{label}</span>
      <input ref={ref} className={fieldClass} {...props} />
      {hint ? <span className="mt-1 block text-xs text-muted">{hint}</span> : null}
    </label>
  );
});

export const TextArea = forwardRef(function TextArea({ label, ...props }, ref) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block font-medium text-ink">{label}</span>
      <textarea ref={ref} className={fieldClass} {...props} />
    </label>
  );
});

export function SelectField({ label, children, ...props }) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block font-medium text-ink">{label}</span>
      <select className={fieldClass} {...props}>
        {children}
      </select>
    </label>
  );
}

export function CopyButton({ value, label = "Kopiuj" }) {
  const [done, setDone] = useState("");
  return (
    <Button
      variant="secondary"
      icon="copy"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          setDone("Skopiowano");
        } catch {
          setDone("Nie udało się skopiować");
        }
        setTimeout(() => setDone(""), 1600);
      }}
    >
      {done || label}
    </Button>
  );
}

export async function api(path, { method = "GET", body } = {}) {
  const response = await fetch(path, {
    method,
    headers: body ? { "Content-Type": "application/json" } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Nie udało się wykonać operacji");
  return data;
}
