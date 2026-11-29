"use client";

import { useEffect, useState } from "react";
import { HTML_SOURCE_LIMIT } from "@/lib/shape";
import { fieldClass } from "@/lib/styles";

const TABS = [
  { id: "html", label: "HTML" },
  { id: "css", label: "CSS" },
  { id: "js", label: "JS" },
];

export function HtmlSourceEditor({ settings, disabled, onChange }) {
  const [tab, setTab] = useState("html");
  const current = TABS.find((item) => item.id === tab) || TABS[0];
  const source = {
    html: settings?.html || "",
    css: settings?.css || "",
    js: settings?.js || "",
  };

  return (
    <div>
      <p className="mb-3 text-sm text-muted">Ten kod zostanie dodany na stronie ankiety. CSS ostyluje stronę, a JavaScript uruchomi się u respondenta.</p>
      <div role="tablist" aria-label="Źródło bloku" className="flex gap-1 border-b border-line">
        {TABS.map((item) => {
          const selected = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={selected}
              className={`border-b-2 px-3 py-2 text-sm font-medium ${selected ? "border-accent text-accent-dark" : "border-transparent text-muted hover:text-ink"}`}
              onClick={() => setTab(item.id)}
            >
              {item.label}
            </button>
          );
        })}
      </div>
      <textarea
        className={`${fieldClass} mt-3 min-h-72 font-mono text-sm`}
        rows={16}
        spellCheck={false}
        aria-label={current.label}
        disabled={disabled}
        maxLength={HTML_SOURCE_LIMIT}
        value={source[tab]}
        onChange={(event) => onChange({ ...source, [tab]: event.target.value })}
      />
    </div>
  );
}

export function HtmlBlock({ question }) {
  const html = question.settings?.html || "";
  const css = question.settings?.css || "";
  const js = question.settings?.js || "";

  useEffect(() => {
    if (!css) return undefined;
    const style = document.createElement("style");
    style.dataset.htmlBlock = question.id;
    style.textContent = css;
    document.head.appendChild(style);
    return () => style.remove();
  }, [question.id, css]);

  useEffect(() => {
    const code = String(js || "");
    if (!code.trim()) return undefined;
    let script = null;
    let cancelled = false;
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      script = document.createElement("script");
      script.dataset.htmlBlock = question.id;
      script.text = code;
      document.body.appendChild(script);
    }, 0);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      script?.remove();
    };
  }, [question.id, js]);

  if (!html && !css && !js.trim()) return null;

  return (
    <div data-question-id={question.id}>
      {html ? <div dangerouslySetInnerHTML={{ __html: html }} /> : null}
    </div>
  );
}
