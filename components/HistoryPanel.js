"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CountPill } from "@/components/brand";
import { Icon } from "@/components/icons";
import { api, Button, CopyButton, Notice } from "@/components/ui";
import { buttonClass } from "@/lib/styles";

function SummaryText({ text }) {
  return String(text || "").split(/(\(\d+\))/).map((part, index) => {
    const count = part.match(/^\((\d+)\)$/);
    if (!count) return part;
    return <CountPill key={index} count={count[1]} />;
  });
}

export function HistoryPanel({ surveyId, revisions, canWrite, versioning = true }) {
  const [origin, setOrigin] = useState("");
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  async function restore(revision, target) {
    const message = !versioning
      ? "Przywrócić tę wersję? Respondenci od razu ją zobaczą."
      : target === "live"
        ? "Opublikować tę wersję? Respondenci od razu ją zobaczą, a bieżąca kopia robocza zostanie zastąpiona."
        : "Wczytać tę wersję do kopii roboczej? Link publiczny zostaje przy wersji na żywo.";
    if (!window.confirm(message)) return;
    setPending(`${target}:${revision.id}`);
    setError("");
    try {
      await api(`/api/surveys/${surveyId}/revisions/${revision.id}`, { method: "POST", body: { target } });
      window.location.reload();
    } catch (err) {
      setError(err.message);
      setPending("");
    }
  }

  return (
    <section className="rounded-2xl border border-line bg-card">
      <div className="border-b border-line px-5 py-4">
        <h2 className="text-lg font-semibold">Historia zmian</h2>
        <p className="mt-1 text-sm text-muted">
          Każda sesja edycji zostaje tutaj. Podgląd można wypełnić na próbę — odpowiedzi nie trafiają do wyników.
        </p>
        {versioning ? null : (
          <p className="mt-1 text-sm text-muted">
            Kolejne zapisy nie tworzą wersji. Włączysz to w{" "}
            <Link href="/ustawienia/wersjonowanie" className="font-medium text-accent-dark underline">
              Ustawieniach, w sekcji Wersjonowanie
            </Link>
            .
          </p>
        )}
      </div>
      {error ? (
        <div className="px-5 pt-4">
          <Notice>{error}</Notice>
        </div>
      ) : null}
      {revisions.length === 0 ? (
        <p className="px-5 py-6 text-sm text-muted">Tu pojawią się kolejne sesje edycji. Respondenci widzą bieżącą wersję.</p>
      ) : (
        <ul className="divide-y divide-line">
          {revisions.map((revision) => {
            const href = origin ? `${origin}${revision.previewUrl}` : revision.previewUrl;
            const busy = pending.endsWith(revision.id);
            return (
              <li key={revision.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">Wersja {revision.number}</p>
                    {revision.live ? (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800">Na żywo</span>
                    ) : null}
                  </div>
                  <p className="mt-1 inline-flex flex-wrap items-center gap-1 text-sm">
                    <SummaryText text={revision.summary} />
                  </p>
                  <p className="mt-1 text-xs text-muted">
                    {revision.createdAtLabel} · {revision.authorName}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <CopyButton value={href} label="Kopiuj link" />
                  <a className={buttonClass("secondary")} href={revision.previewUrl} target="_blank" rel="noreferrer">
                    <Icon name="external" />
                    Otwórz
                  </a>
                  {canWrite ? (
                    <>
                      {versioning ? (
                        <Button variant="secondary" icon="history" disabled={pending !== ""} onClick={() => restore(revision, "draft")}>
                          {busy && pending.startsWith("draft:") ? "Wczytywanie…" : "Wczytaj do kopii"}
                        </Button>
                      ) : null}
                      <Button icon="publish" disabled={pending !== ""} onClick={() => restore(revision, "live")}>
                        {busy && pending.startsWith("live:") ? "Publikowanie…" : "Opublikuj tę wersję"}
                      </Button>
                    </>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
