"use client";

import { useEffect, useRef, useState } from "react";
import { StatusBadge } from "@/components/brand";
import { api, Notice } from "@/components/ui";
import { noteDraftSave } from "@/lib/draftSession";
import { buttonClass, fieldClass } from "@/lib/styles";

export function SurveyHeader({ survey, canWrite }) {
  const [title, setTitle] = useState(survey.title);
  const [description, setDescription] = useState(survey.description || "");
  const [status, setStatus] = useState(survey.status);
  const [message, setMessage] = useState("");
  const saved = useRef({ title: survey.title, description: survey.description || "" });

  useEffect(() => {
    setTitle(survey.title);
    setDescription(survey.description || "");
    setStatus(survey.status);
    saved.current = { title: survey.title, description: survey.description || "" };
  }, [survey.id, survey.title, survey.description, survey.status]);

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
