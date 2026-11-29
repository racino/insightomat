"use client";

import { useState } from "react";
import { Icon } from "@/components/icons";
import { buttonClass, fieldClass, noticeClass } from "@/lib/styles";

export function Button({ variant = "primary", className = "", type = "button", icon, children, ...props }) {
  return (
    <button type={type} className={buttonClass(variant, className)} {...props}>
      {icon ? <Icon name={icon} /> : null}
      {children}
    </button>
  );
}

export function Notice({ tone = "error", children }) {
  if (!children) return null;
  return <div className={noticeClass(tone)}>{children}</div>;
}

export function TextField({ label, hint, ...props }) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block font-medium text-ink">{label}</span>
      <input className={fieldClass} {...props} />
      {hint ? <span className="mt-1 block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

export function TextArea({ label, ...props }) {
  return (
    <label className="block text-sm">
      <span className="mb-1.5 block font-medium text-ink">{label}</span>
      <textarea className={fieldClass} {...props} />
    </label>
  );
}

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
