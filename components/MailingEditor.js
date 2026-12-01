"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { TokenField } from "@/components/VariableInsert";
import { api, Button, Notice } from "@/components/ui";
import { useServerSync } from "@/components/sync";
import { escapeHtml } from "@/lib/text";
import "grapesjs/dist/css/grapes.min.css";

const TABS = [
  { id: "visual", label: "Wizualny" },
  { id: "html", label: "HTML" },
  { id: "preview", label: "Podgląd" },
];

function pluginOf(mod) {
  const value = mod?.default ?? mod;
  return typeof value === "function" ? value : value?.default;
}

function restoreTokenInEditor(editor) {
  const wrapper = editor?.getWrapper?.();
  if (!wrapper) return;
  wrapper.find("[data-pierwsze-pytanie]").forEach((component) => {
    component.replaceWith("{{pierwsze_pytanie}}");
  });
}

function loadInto(editor, html, design) {
  if (design && typeof design === "object" && !Array.isArray(design)) {
    try {
      editor.loadProjectData(design);
      return;
    } catch {
      // układ edytora jest nieczytelny, zostaje sam HTML
    }
  }
  editor.setStyle?.("");
  editor.setComponents(html || "");
}

function exportHtml(editor) {
  try {
    const inlined = editor.runCommand("gjs-get-inlined-html");
    if (typeof inlined === "string" && inlined.trim()) return inlined;
  } catch {
    // komenda presetu bywa niedostępna zanim edytor wstanie
  }
  const css = editor.getCss?.() || "";
  const body = editor.getHtml?.() || "";
  return css ? `<style>${css}</style>${body}` : body;
}

function exportDesign(editor) {
  try {
    const data = editor.getProjectData?.();
    if (data && typeof data === "object") return data;
  } catch {
    return null;
  }
  return null;
}

function previewDocument(html, title, link, questionHtml = "", includeQuestion = false) {
  let body = String(html || "");
  const hasToken = /\{\{\s*pierwsze_pytanie\s*\}\}/.test(body);
  if (questionHtml && (hasToken || includeQuestion)) {
    if (!hasToken) body += questionHtml;
    else body = body.replace(/\{\{\s*pierwsze_pytanie\s*\}\}/g, questionHtml);
    body = body.replace(/<a\b([^>]*href="[^"]*pick=[^"]*"[^>]*)>/gi, (full, attrs) => (
      /\btarget=/i.test(attrs) ? full : `<a${attrs} target="_top">`
    ));
  }
  body = body.replace(/\{\{(ankieta|link)\}\}/g, (_, key) => {
    if (key === "ankieta") return escapeHtml(title || "Ankieta");
    return escapeHtml(link || "");
  });
  if (/<html[\s>]/i.test(body)) return body;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:0;background:#f3f6f7">${body}</body></html>`;
}

function fileBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const value = String(reader.result || "");
      const comma = value.indexOf(",");
      resolve(comma >= 0 ? value.slice(comma + 1) : value);
    };
    reader.onerror = () => reject(new Error("Nie udało się odczytać obrazu"));
    reader.readAsDataURL(file);
  });
}

export function MailingEditor({ surveyId, surveyTitle, collector, canWrite, attributeKeys = [], questionHtml = "", includeQuestion = false, local = null, onLocalSave, bindRef }) {
  const localMode = Boolean(local);
  const router = useRouter();
  const hostRef = useRef(null);
  const editorRef = useRef(null);
  const fileRef = useRef(null);
  const questionHtmlRef = useRef(questionHtml);
  questionHtmlRef.current = questionHtml;
  const startingHtml = localMode ? local.html || "" : collector.emailHtmlDraft || "";
  const contentRef = useRef({
    html: startingHtml,
    design: localMode ? local.design || null : collector.emailDesignDraft || null,
  });
  const [tab, setTab] = useState("visual");
  const [subject, setSubject] = useState(localMode ? local.subject || "" : collector.emailSubjectDraft || "");
  const [html, setHtml] = useState(startingHtml);
  const [unpublished, setUnpublished] = useState(Boolean(collector.mailingUnpublished));
  const [ready, setReady] = useState(false);
  const [editorError, setEditorError] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const root = `/api/surveys/${surveyId}/collectors/${collector.id}/mailing`;
  const serverSnapshot = JSON.stringify({
    subject: collector.emailSubjectDraft,
    html: collector.emailHtmlDraft,
    unpublished: collector.mailingUnpublished,
    design: collector.emailDesignDraft,
  });

  useServerSync(localMode ? "" : serverSnapshot, () => {
    if (localMode) return;
    const nextHtml = collector.emailHtmlDraft || "";
    contentRef.current = {
      html: nextHtml,
      design: collector.emailDesignDraft || null,
    };
    setSubject(collector.emailSubjectDraft || "");
    setHtml(nextHtml);
    setUnpublished(Boolean(collector.mailingUnpublished));
    if (editorRef.current) {
      loadInto(editorRef.current, nextHtml, contentRef.current.design);
      if (questionHtmlRef.current) restoreTokenInEditor(editorRef.current);
    }
  });

  useEffect(() => {
    if (!canWrite) return undefined;
    let alive = true;
    let editor;
    (async () => {
      try {
        const [grapesMod, presetMod] = await Promise.all([
          import("grapesjs"),
          import("grapesjs-preset-newsletter"),
        ]);
        if (!alive || !hostRef.current) return;
        const grapesjs = grapesMod.default;
        const newsletter = pluginOf(presetMod);
        const options = {
          modalTitleImport: "Wklej HTML",
          modalTitleExport: "Kod HTML",
          modalBtnImport: "Wstaw",
          textCleanCanvas: "Wyczyścić treść mailingu?",
          inlineCss: true,
        };
        editor = grapesjs.init({
          container: hostRef.current,
          height: "100%",
          width: "auto",
          storageManager: false,
          noticeOnUnload: false,
          fromElement: false,
          plugins: [newsletter],
          pluginsOpts: { [newsletter]: options },
          assetManager: { embedAsBase64: false },
        });
        editorRef.current = editor;
        loadInto(editor, contentRef.current.html, contentRef.current.design);
        if (questionHtmlRef.current) restoreTokenInEditor(editor);
        if (alive) setReady(true);
      } catch (err) {
        console.error(err);
        if (alive) setEditorError("Nie udało się otworzyć edytora wizualnego. Możesz edytować HTML.");
      }
    })();
    return () => {
      alive = false;
      editor?.destroy();
      if (editorRef.current === editor) editorRef.current = null;
    };
  }, [canWrite]);

  function selectTab(next) {
    if (next === tab) return;
    if (tab === "visual" && editorRef.current) {
      const exported = exportHtml(editorRef.current);
      const design = exportDesign(editorRef.current);
      contentRef.current = { html: exported, design };
      setHtml(exported);
    }
    if (next === "visual" && editorRef.current && !contentRef.current.design) {
      loadInto(editorRef.current, contentRef.current.html, null);
    }
    if (next === "visual") requestAnimationFrame(() => editorRef.current?.refresh());
    setTab(next);
  }

  function collect() {
    if (tab === "visual" && editorRef.current) {
      const exported = exportHtml(editorRef.current);
      const design = exportDesign(editorRef.current);
      contentRef.current = { html: exported, design };
      setHtml(exported);
      return { subject: subject.trim(), html: exported, design };
    }
    return {
      subject: subject.trim(),
      html: contentRef.current.html,
      design: tab === "html" ? null : contentRef.current.design,
    };
  }

  async function run(key, action) {
    setBusy(key);
    setError("");
    setMessage("");
    try {
      const data = await action();
      if (typeof data?.mailingUnpublished === "boolean") setUnpublished(data.mailingUnpublished);
      if (data?.subject) setSubject(data.subject);
      router.refresh();
      return data;
    } catch (err) {
      setError(err.message);
      return null;
    } finally {
      setBusy("");
    }
  }

  useEffect(() => {
    if (!bindRef) return undefined;
    bindRef.current = { collect };
    return () => {
      if (bindRef.current?.collect === collect) bindRef.current = null;
    };
  });

  async function onImage(event) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 4_000_000) {
      setError("Obraz może mieć najwyżej 4 MB");
      return;
    }
    setBusy("image");
    setError("");
    setMessage("");
    try {
      const image = await fileBase64(file);
      const data = await api(`${root}/image`, { method: "POST", body: { image } });
      if (typeof data?.mailingUnpublished === "boolean") setUnpublished(data.mailingUnpublished);
      if (data?.subject) setSubject(data.subject);
      setMessage(data?.linkAdded
        ? "Zapisano szkic ze zrzutu. W treści nie było linku do ankiety, więc dodałem przycisk „Wypełnij ankietę”."
        : "Zapisano szkic ze zrzutu");
      router.refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy("");
    }
  }

  if (!canWrite) {
    const readSubject = localMode ? local.subject : collector.emailSubjectDraft;
    const readHtml = localMode ? local.html : collector.emailHtmlDraft;
    return (
      <div className="space-y-3">
        <p className="text-sm"><span className="font-medium">Temat. </span>{readSubject}</p>
        {unpublished ? <Notice tone="info">Jest nieopublikowany szkic. Wysłana zostanie ostatnia opublikowana wersja.</Notice> : null}
        <iframe title="Podgląd mailingu" sandbox="allow-popups allow-top-navigation-by-user-activation" className="h-[560px] w-full rounded-lg border border-line bg-white" srcDoc={previewDocument(readHtml, surveyTitle, collector.url, questionHtml, includeQuestion)} />
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <Notice tone="error">{error}</Notice>
      {message ? <Notice tone="ok">{message}</Notice> : null}
      {editorError ? <Notice tone="info">{editorError}</Notice> : null}
      <TokenField label="Temat" maxLength={200} value={subject} disabled={Boolean(busy)} menu={{ mail: true, attributeKeys }} onChange={setSubject} />
      <p className="text-xs text-muted">Zostaw {"{{ankieta}}"}, {"{{link}}"} i {"{{pierwsze_pytanie}}"}. W edycji widać znacznik pytania, a podgląd wstawia kolejne pytanie. Gdy przy przejściu dalej nie ma linku do ankiety, zostanie dopisany przycisk „Wypełnij ankietę”.</p>
      <div className="flex gap-1 overflow-auto border-b border-line">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`border-b-2 px-3 py-2 text-sm font-medium ${tab === item.id ? "border-accent text-accent-dark" : "border-transparent text-muted hover:text-ink"}`}
            onClick={() => selectTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className={tab === "visual" ? "relative h-[560px] overflow-hidden rounded-lg border border-line bg-white" : "h-0 overflow-hidden"}>
        <div ref={hostRef} className="mailing-editor h-full" />
        {tab === "visual" && !ready && !editorError ? <p className="absolute inset-0 flex items-center justify-center bg-card text-sm text-muted">Ładowanie edytora…</p> : null}
      </div>
      {tab === "html" ? (
        <TokenField
          label="HTML"
          multiline
          rows={18}
          maxLength={100000}
          className="font-mono text-sm"
          value={html}
          disabled={Boolean(busy)}
          menu={{ mail: true, attributeKeys }}
          onChange={(value) => {
            contentRef.current = { html: value, design: null };
            setHtml(value);
          }}
        />
      ) : null}
      {tab === "preview" ? (
        <iframe key={questionHtml} title="Podgląd mailingu" sandbox="allow-popups allow-top-navigation-by-user-activation" className="h-[560px] w-full rounded-lg border border-line bg-white" srcDoc={previewDocument(html, surveyTitle, collector.url, questionHtml, includeQuestion)} />
      ) : null}
      <div className="flex flex-wrap gap-2">
        {localMode ? (
          <Button icon="check" disabled={Boolean(busy)} onClick={() => onLocalSave?.(collect())}>Zapisz follow-up</Button>
        ) : (
          <>
            <Button variant="secondary" icon="upload" disabled={Boolean(busy)} onClick={() => fileRef.current?.click()}>
              {busy === "image" ? "Tworzenie szkicu…" : "Utwórz ze zrzutu"}
            </Button>
            <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={onImage} />
          </>
        )}
      </div>
    </div>
  );
}
