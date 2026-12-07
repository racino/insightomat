"use client";

import { useEffect, useState } from "react";
import { useT } from "@/components/locale";
import { VariableInsert, useTokenInsert } from "@/components/VariableInsert";
import { HTML_SOURCE_LIMIT } from "@/lib/shape";
import { fieldClass } from "@/lib/styles";
import { tokenHint } from "@/lib/pipe";

const TABS = [
  { id: "html", label: "HTML" },
  { id: "css", label: "CSS" },
  { id: "js", label: "JS" },
];

export function HtmlSourceEditor({ settings, disabled, onChange, menu = null }) {
  const { t } = useT();
  const [tab, setTab] = useState("html");
  const current = TABS.find((item) => item.id === tab) || TABS[0];
  const source = {
    html: settings?.html || "",
    css: settings?.css || "",
    js: settings?.js || "",
  };
  const htmlInsert = useTokenInsert(source.html, (html) => onChange({ ...source, html }));
  const hint = tab === "html" ? tokenHint(source.html, menu?.survey) : "";

  return (
    <div>
      <p className="mb-3 text-sm text-muted">{t("This code is added on the survey page. CSS styles the page and JavaScript runs for the respondent.")}</p>
      <div role="tablist" aria-label={t("Block source")} className="flex gap-1 border-b border-line">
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
      <div className="mt-3 flex justify-end">
        {tab === "html" ? <VariableInsert {...menu} disabled={disabled} onInsert={htmlInsert.insert} /> : null}
      </div>
      <textarea
        ref={tab === "html" ? htmlInsert.ref : undefined}
        className={`${fieldClass} mt-3 min-h-72 font-mono text-sm`}
        rows={16}
        spellCheck={false}
        aria-label={current.label}
        disabled={disabled}
        maxLength={HTML_SOURCE_LIMIT}
        value={source[tab]}
        onChange={(event) => onChange({ ...source, [tab]: event.target.value })}
        onSelect={tab === "html" ? htmlInsert.remember : undefined}
        onKeyUp={tab === "html" ? htmlInsert.remember : undefined}
        onBlur={tab === "html" ? htmlInsert.remember : undefined}
      />
      {hint ? <p className="mt-1 text-xs text-muted">{hint}</p> : null}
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
