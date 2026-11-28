"use client";

import { useEffect, useRef, useState } from "react";
import { StatusBadge } from "@/components/brand";
import { api, Button, Notice } from "@/components/ui";
import { clearDraftSession, noteDraftSave } from "@/lib/draftSession";
import { buttonClass, fieldClass } from "@/lib/styles";

export function SurveyHeader({ survey, canWrite }) {
  const [title, setTitle] = useState(survey.title);
  const [description, setDescription] = useState(survey.description || "");
  const [status, setStatus] = useState(survey.status);
  const [message, setMessage] = useState("");
  const [dirty, setDirty] = useState(Boolean(survey.hasUnpublishedChanges));
  const [previewUrl, setPreviewUrl] = useState(survey.previewUrl || "");
  const [pending, setPending] = useState("");
  const saved = useRef({ title: survey.title, description: survey.description || "" });

  useEffect(() => {
    setTitle(survey.title);
    setDescription(survey.description || "");
    setStatus(survey.status);
    setDirty(Boolean(survey.hasUnpublishedChanges));
    setPreviewUrl(survey.previewUrl || "");
    saved.current = { title: survey.title, description: survey.description || "" };
  }, [survey.id, survey.title, survey.description, survey.status, survey.hasUnpublishedChanges, survey.previewUrl]);

  useEffect(() => {
    function onDraft(event) {
      if (event.detail?.id !== survey.id) return;
      setDirty(Boolean(event.detail.dirty));
      if (event.detail.previewUrl) setPreviewUrl(event.detail.previewUrl);
    }
    window.addEventListener("survey-draft", onDraft);
    return () => window.removeEventListener("survey-draft", onDraft);
  }, [survey.id]);

  async function save(patch) {
    if (!canWrite) return;
    setMessage("Zapisywanie…");
    try {
      const data = await api(`/api/surveys/${survey.id}`, { method: "PATCH", body: patch });
      saved.current = { ...saved.current, ...patch };
      setMessage("Zapisano");
      if (patch.status == null) {
        noteDraftSave(survey.id, { dirty: data.hasUnpublishedChanges, previewUrl: data.previewUrl });
      }
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function publish() {
    if (!window.confirm("Opublikować kopię roboczą? Respondenci zobaczą te pytania, logikę i wygląd.")) return;
    setPending("publish");
    setMessage("");
    try {
      await api(`/api/surveys/${survey.id}/publish`, { method: "POST" });
      clearDraftSession(survey.id);
      window.location.reload();
    } catch (error) {
      setMessage(error.message);
      setPending("");
    }
  }

  async function discard() {
    if (!window.confirm("Odrzucić nieopublikowane zmiany? Edytor wróci do wersji na żywo. Ta sesja zostanie na liście historii.")) return;
    setPending("discard");
    setMessage("");
    try {
      await api(`/api/surveys/${survey.id}/draft/discard`, { method: "POST" });
      clearDraftSession(survey.id);
      window.location.reload();
    } catch (error) {
      setMessage(error.message);
      setPending("");
    }
  }

  return (
    <section className="rounded-2xl border border-line bg-card p-5">
      <div className="space-y-3">
        {canWrite ? (
          <>
            <input
              className={`${fieldClass} text-xl font-semibold`}
              value={title}
              maxLength={200}
              aria-label="Tytuł ankiety"
              onChange={(event) => setTitle(event.target.value)}
              onBlur={() => {
                const next = title.trim();
                if (!next) {
                  setMessage("Podaj tytuł");
                  return;
                }
                if (next !== saved.current.title) save({ title: next });
              }}
            />
            <textarea
              className={fieldClass}
              rows={2}
              maxLength={4000}
              placeholder="Krótki opis widoczny na początku ankiety"
              value={description}
              onChange={(event) => setDescription(event.target.value)}
              onBlur={() => {
                if (description !== saved.current.description) save({ description });
              }}
            />
          </>
        ) : (
          <>
            <h1 className="text-xl font-semibold">{survey.title}</h1>
            {survey.description ? <p className="text-sm text-muted">{survey.description}</p> : null}
          </>
        )}
      </div>
      {dirty ? (
        <div className="mt-4 rounded-xl border border-line bg-accent-soft px-3 py-3 text-sm">
          <p>Zmiany pytań, logiki, tytułu i wyglądu są w kopii roboczej. Respondenci widzą ostatnią opublikowaną wersję.</p>
          <div className="mt-3 flex flex-wrap gap-2">
            {canWrite ? (
              <>
                <Button onClick={publish} disabled={pending !== ""}>
                  {pending === "publish" ? "Publikowanie…" : "Opublikuj"}
                </Button>
                <Button variant="secondary" onClick={discard} disabled={pending !== ""}>
                  {pending === "discard" ? "Odrzucanie…" : "Odrzuć"}
                </Button>
              </>
            ) : null}
            {previewUrl ? (
              <a className={buttonClass("secondary")} href={previewUrl} target="_blank" rel="noreferrer">
                Otwórz podgląd
              </a>
            ) : null}
          </div>
        </div>
      ) : null}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <a className={buttonClass("secondary")} href={`/api/surveys/${survey.id}/structure`}>
          Eksportuj strukturę
        </a>
        {canWrite ? (
          <select
            className={`${fieldClass} w-auto!`}
            aria-label="Status ankiety"
            value={status}
            onChange={(event) => {
              const next = event.target.value;
              setStatus(next);
              save({ status: next });
            }}
          >
            <option value="draft">Szkic</option>
            <option value="open">Otwarta</option>
            <option value="closed">Zamknięta</option>
          </select>
        ) : (
          <StatusBadge status={survey.status} />
        )}
      </div>
      <p className="mt-2 text-xs text-muted">Otwarcie i zamknięcie zbierania działa od razu.</p>
      <div className="mt-3">
        {message && message !== "Zapisano" ? <Notice tone={message === "Zapisywanie…" ? "info" : "error"}>{message}</Notice> : null}
        {message === "Zapisano" ? <p className="text-sm text-muted">Zapisano</p> : null}
      </div>
    </section>
  );
}
