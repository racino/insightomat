"use client";

import { useRef, useState } from "react";
import { Icon } from "@/components/icons";
import { useT } from "@/components/locale";
import { api, Button, Notice, TextArea } from "@/components/ui";
import { cardClass } from "@/lib/styles";

const MAX_BRIEF_BYTES = 5 * 1024 * 1024;
const BRIEF_EXT = /\.(txt|md|csv|pdf|docx|xls|xlsx)$/i;

export function NewSurvey({ aiEnabled, folderId = "", embedded = false }) {
  const { t } = useT();
  const jsonRef = useRef(null);
  const briefRef = useRef(null);
  const [prompt, setPrompt] = useState("");
  const [brief, setBrief] = useState(null);
  const [dragDepth, setDragDepth] = useState(0);
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");
  const dragging = dragDepth > 0;
  const ready = prompt.trim().length >= 10 || Boolean(brief);

  function readFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => {
        const value = String(reader.result || "");
        const comma = value.indexOf(",");
        resolve(comma >= 0 ? value.slice(comma + 1) : value);
      };
      reader.onerror = () => reject(new Error(t("Could not read the file")));
      reader.readAsDataURL(file);
    });
  }

  function withFolder(body) {
    return folderId ? { ...body, folderId } : body;
  }

  async function create(body, mode) {
    setPending(mode);
    setError("");
    try {
      const data = await api("/api/surveys", { method: "POST", body: withFolder(body) });
      window.location.href = `/surveys/${data.id}`;
    } catch (err) {
      setError(err.message);
      setPending("");
    }
  }

  function takeBrief(file) {
    if (!file || pending) return;
    if (/\.json$/i.test(file.name)) {
      setError(t("This looks like a structure file. Use Import from JSON or attach a brief as TXT, PDF, DOCX, CSV, or Excel."));
      return;
    }
    if (!BRIEF_EXT.test(file.name)) {
      setError(t("Allowed files: TXT, MD, CSV, PDF, DOCX, XLS, and XLSX"));
      return;
    }
    if (file.size > MAX_BRIEF_BYTES) {
      setError(t("File is too large. The limit is 5 MB."));
      return;
    }
    setError("");
    setBrief(file);
  }

  function hasFiles(event) {
    return [...(event.dataTransfer?.types || [])].includes("Files");
  }

  function onDragEnter(event) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    setDragDepth((depth) => depth + 1);
  }

  function onDragLeave(event) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    setDragDepth((depth) => Math.max(0, depth - 1));
  }

  function onDragOver(event) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "copy";
  }

  function onDrop(event) {
    if (!hasFiles(event)) return;
    event.preventDefault();
    setDragDepth(0);
    takeBrief(event.dataTransfer.files?.[0]);
  }

  async function importFile(file) {
    setPending("import");
    setError("");
    try {
      const text = await file.text();
      let body;
      try {
        body = JSON.parse(text);
      } catch {
        throw new Error(t("File is not valid JSON"));
      }
      const data = await api("/api/surveys/import", { method: "POST", body: folderId ? { ...body, folderId } : body });
      window.location.href = `/surveys/${data.id}`;
    } catch (err) {
      setError(err.message);
      setPending("");
    }
  }

  async function createFromAi(event) {
    event.preventDefault();
    setPending("ai");
    setError("");
    try {
      const body = {};
      const text = prompt.trim();
      if (text) body.prompt = text;
      if (brief) {
        body.filename = brief.name;
        body.contentBase64 = await readFile(brief);
      }
      const data = await api("/api/surveys", { method: "POST", body: withFolder(body) });
      window.location.href = `/surveys/${data.id}`;
    } catch (err) {
      setError(err.message);
      setPending("");
    }
  }

  const Tag = embedded ? "div" : "section";
  return (
    <Tag
      className={embedded ? undefined : cardClass}
      onDragEnter={aiEnabled ? onDragEnter : undefined}
      onDragLeave={aiEnabled ? onDragLeave : undefined}
      onDragOver={aiEnabled ? onDragOver : undefined}
      onDrop={aiEnabled ? onDrop : undefined}
    >
      {embedded ? null : <h2 className="text-lg font-semibold">{t("New survey")}</h2>}
      <p className={embedded ? "text-sm text-muted" : "mt-1 text-sm text-muted"}>
        {aiEnabled
          ? t("Describe the study or drop a file with material. AI will draft questions even if the field stays empty.")
          : t("Start from a blank draft or import structure from a file.")}
      </p>
      {aiEnabled ? (
        <form className="mt-4" onSubmit={createFromAi}>
          <div
            className={`relative rounded-xl border border-dashed p-3 transition ${
              dragging ? "border-accent bg-accent-soft" : "border-line bg-paper"
            }`}
          >
            <TextArea
              label={t("Describe the study")}
              rows={4}
              value={prompt}
              maxLength={4000}
              placeholder={t("For example: a short satisfaction survey after a café visit, for guests, with an NPS question and room for a comment.")}
              onChange={(event) => setPrompt(event.target.value)}
            />
            <div className="mt-3">
              {brief ? (
                <div className="flex items-center justify-between gap-3 rounded-lg border border-line bg-card px-3 py-2">
                  <span className="flex min-w-0 items-center gap-2 text-sm">
                    <Icon name="file" className="h-4 w-4 text-accent" />
                    <span className="min-w-0">
                      <span className="block truncate font-medium">{brief.name}</span>
                      <span className="block text-xs text-muted">{t("Drop another file to replace it. The description can stay empty.")}</span>
                    </span>
                  </span>
                  <button
                    type="button"
                    className="rounded-md p-1 text-muted hover:bg-paper hover:text-ink disabled:opacity-50"
                    aria-label={t("Remove file")}
                    disabled={Boolean(pending)}
                    onClick={() => setBrief(null)}
                  >
                    <Icon name="x" />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className="flex w-full flex-col items-center gap-2 rounded-lg px-3 py-5 text-center transition hover:bg-card disabled:opacity-50"
                  disabled={Boolean(pending)}
                  onClick={() => briefRef.current?.click()}
                >
                  <Icon name="upload" className="h-7 w-7 text-accent" />
                  <span className="text-sm font-medium text-ink">{t("Drop a file here with study material")}</span>
                  <span className="max-w-md text-sm text-muted">
                    {t("Brief, notes, or a spreadsheet. PDF, Word, TXT, CSV, and Excel, up to 5 MB. The file alone is enough — the field above can stay empty.")}
                  </span>
                  <span className="text-sm font-medium text-accent">{t("or choose a file from disk")}</span>
                </button>
              )}
            </div>
            {dragging ? (
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-xl bg-accent-soft text-center">
                <Icon name="upload" className="h-8 w-8 text-accent" />
                <p className="text-sm font-medium text-ink">{t("Drop a file — we will turn it into a survey")}</p>
              </div>
            ) : null}
            <input
              ref={briefRef}
              type="file"
              accept=".txt,.md,.csv,.pdf,.docx,.xls,.xlsx,text/plain,text/csv,text/markdown,application/pdf"
              className="sr-only"
              aria-label={t("File with material for the survey")}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) takeBrief(file);
              }}
            />
          </div>
          <div className="mt-3">
            <Button type="submit" icon="sparkles" disabled={Boolean(pending) || !ready}>
              {pending === "ai" ? t("Layouting…") : t("Layout survey with AI")}
            </Button>
          </div>
        </form>
      ) : null}
      <div className={aiEnabled ? "mt-4 border-t border-line pt-4" : "mt-4"}>
        {aiEnabled ? <p className="mb-2 text-sm text-muted">{t("Or start without AI")}</p> : null}
        <div className="flex flex-wrap gap-2">
          <Button variant={aiEnabled ? "secondary" : "primary"} icon="plus" onClick={() => create({}, "blank")} disabled={Boolean(pending)}>
            {pending === "blank" ? t("Creating…") : t("Blank survey")}
          </Button>
          <Button variant="secondary" icon="upload" onClick={() => jsonRef.current?.click()} disabled={Boolean(pending)}>
            {pending === "import" ? t("Importing…") : t("Import from JSON")}
          </Button>
          <input
            ref={jsonRef}
            type="file"
            accept=".json,application/json"
            className="sr-only"
            aria-label={t("JSON file with survey structure")}
            onChange={(event) => {
              const file = event.target.files?.[0];
              event.target.value = "";
              if (file) importFile(file);
            }}
          />
        </div>
      </div>
      <div className="mt-3">
        <Notice>{error}</Notice>
      </div>
    </Tag>
  );
}