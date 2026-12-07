"use client";

import Link from "next/link";
import { useT } from "@/components/locale";
import { BRAND_NAME } from "@/lib/config";
import { statusLabel } from "@/lib/labels";
import { buttonClass } from "@/lib/styles";

export function Logo({ href = "/", compact = false }) {
  const mark = (
    <span className={`flex items-center font-semibold tracking-tight text-ink ${compact ? "" : "gap-2"}`}>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent text-sm text-white">I</span>
      {compact ? <span className="sr-only">{BRAND_NAME}</span> : BRAND_NAME}
    </span>
  );
  if (!href) return mark;
  return <Link href={href}>{mark}</Link>;
}

export function StatusBadge({ status }) {
  const { locale } = useT();
  const tones = {
    open: "bg-accent-soft text-accent-dark",
    closed: "bg-paper text-muted",
    draft: "bg-paper text-muted",
  };
  return <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${tones[status] || tones.closed}`}>{statusLabel(status, locale)}</span>;
}

export function EmptyState({ title, text, children }) {
  return (
    <div className="rounded-2xl border border-dashed border-line bg-card px-6 py-12 text-center">
      <h2 className="text-lg font-semibold">{title}</h2>
      {text ? <p className="mx-auto mt-2 max-w-md text-sm text-muted">{text}</p> : null}
      {children ? <div className="mt-5 flex flex-wrap items-center justify-center gap-2">{children}</div> : null}
    </div>
  );
}

export function AuthFrame({ title, children }) {
  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-md">
        <Logo href="/login" />
        <div className="mt-6 rounded-2xl border border-line bg-card p-6 shadow-sm">
          <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
          <div className="mt-5">{children}</div>
        </div>
      </div>
    </div>
  );
}

export function PageIntro({ title, text, children }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {text ? <p className="mt-1 text-sm text-muted">{text}</p> : null}
      </div>
      {children ? <div className="flex flex-wrap gap-2">{children}</div> : null}
    </div>
  );
}

export function linkButton(variant = "primary") {
  return buttonClass(variant);
}

export function CountPill({ count, active = false }) {
  const value = Number(count);
  if (!Number.isFinite(value) || value <= 0) return null;
  return (
    <span
      className={`inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-xs font-medium tabular-nums ${active ? "bg-accent text-white" : "bg-paper text-muted"}`}
    >
      {value}
    </span>
  );
}