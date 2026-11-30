"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { api, Button, Notice } from "@/components/ui";
import { languageName } from "@/lib/i18n";
import { formatFileSize } from "@/lib/files";
import { formatDate, typeLabel } from "@/lib/labels";
import { formatSentiment } from "@/lib/recording";
import { cardClass } from "@/lib/styles";
import { useServerSync } from "@/components/sync";

const Bars = dynamic(() => import("@/components/Bars"), { ssr: false });
const SentimentBars = dynamic(() => import("@/components/SentimentBars"), { ssr: false });

function MediaBlock({ surveyId, media }) {
  if (!media?.key) return null;
  const src = `/api/surveys/${surveyId}/media?key=${encodeURIComponent(media.key)}`;
  const video = String(media.contentType || "").startsWith("video/");
  return (
    <div className="space-y-2">
      {video ? <video src={src} controls playsInline className="max-h-80 w-full rounded-xl bg-black" /> : <audio src={src} controls className="w-full" />}
      {media.status === "pending" ? <p className="text-xs text-muted">Transkrypcja w toku.</p> : null}
      {media.status === "failed" ? <p className="text-xs text-muted">Nie udało się przetworzyć nagrania.</p> : null}
      {media.transcript ? <p className="whitespace-pre-wrap text-sm">{media.transcript}</p> : null}
      {media.summary ? <p className="whitespace-pre-wrap text-sm text-muted">{media.summary}</p> : null}
      {media.topics?.length ? <p className="text-sm">{media.topics.map((topic) => `${topic.name}: ${formatSentiment(topic.score)}`).join(" · ")}</p> : null}
    </div>
  );
}

function FileLinks({ surveyId, files }) {
  if (!files?.length) return null;
  return (
    <ul className="space-y-1">
      {files.map((file) => (
        <li key={file.key}>
          <a className="font-medium text-accent-dark underline" href={`/api/surveys/${surveyId}/media?key=${encodeURIComponent(file.key)}`}>
            {file.name}
          </a>
          {file.size ? <span className="text-muted"> · {formatFileSize(file.size)}</span> : null}
        </li>
      ))}
    </ul>
  );
}

function ProbeThread({ probe }) {
  if (!probe?.turns?.length && !probe?.summary && !probe?.topics?.length && !probe?.status) return <span>—</span>;
  return (
    <div className="space-y-2">
      {(probe.turns || []).map((turn, index) => (
        <div key={`${turn.role}-${index}`} className={`rounded-xl px-3 py-2 ${turn.role === "agent" ? "bg-accent-soft" : "bg-paper"}`}>
          <p className="text-xs font-medium uppercase tracking-wide text-muted">{turn.role === "agent" ? "Badacz" : "Respondent"}</p>
          <p className="mt-1 whitespace-pre-wrap">{turn.text}</p>
        </div>
      ))}
      {probe.summary ? (
        <div className="rounded-xl border border-line px-3 py-2">
          <p className="text-xs font-medium uppercase tracking-wide text-muted">Podsumowanie</p>
          <p className="mt-1 whitespace-pre-wrap">{probe.summary}</p>
        </div>
      ) : null}
      {probe.status === "pending" ? <p className="text-xs text-muted">Analiza w toku.</p> : null}
      {probe.status === "failed" ? <p className="text-xs text-muted">Nie udało się przeanalizować odpowiedzi.</p> : null}
      {probe.topics?.length ? <p className="text-sm">{probe.topics.map((topic) => `${topic.name}: ${formatSentiment(topic.score)}`).join(" · ")}</p> : null}
    </div>
  );
}

export function ResultsView({ surveyId, summary, responses, total, limited, aiSummary, aiEnabled, canWrite }) {
  const [text, setText] = useState(aiSummary);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  useServerSync(JSON.stringify(aiSummary || null), () => setText(aiSummary));
  const stale = text && text.responseCount !== total;

  async function summarize() {
    setPending(true);
    setError("");
    try {
      const data = await api(`/api/surveys/${surveyId}/ai/summary`, { method: "POST" });
      setText(data.summary);
    } catch (err) {
      setError(err.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-4">
      {limited ? <Notice tone="info">Podsumowanie obejmuje 10 000 najnowszych odpowiedzi z wybranego filtra.</Notice> : null}
      <section className={cardClass}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">Podsumowanie AI</h2>
          {aiEnabled && canWrite ? (
            <Button icon={text ? "refresh" : "sparkles"} onClick={summarize} disabled={pending || total === 0}>
              {pending ? "Czytam odpowiedzi…" : text ? "Odśwież podsumowanie" : "Podsumuj wyniki"}
            </Button>
          ) : null}
        </div>
        {stale ? <p className="mt-2 text-sm text-muted">Od ostatniego podsumowania doszły nowe odpowiedzi.</p> : null}
        {text?.text ? <p className="mt-4 whitespace-pre-wrap text-sm leading-6">{text.text}</p> : <p className="mt-3 text-sm text-muted">{total ? (canWrite ? "Podsumowanie pojawi się po kliknięciu." : "Podsumowanie nie zostało jeszcze przygotowane.") : "Brak odpowiedzi do podsumowania."}</p>}
        {text?.createdAt ? <p className="mt-3 text-xs text-muted">Zapisano {formatDate(text.createdAt)}</p> : null}
        <div className="mt-3"><Notice>{error}</Notice></div>
      </section>
      {summary.map((item) => (
        <section key={item.questionId} className={cardClass}>
          <p className="text-xs font-medium uppercase tracking-wide text-muted">{typeLabel(item.type)}</p>
          <h3 className="mt-1 text-lg font-semibold">{item.title}</h3>
          <p className="mt-1 text-sm text-muted">{item.total} odpowiedzi{item.avg != null ? ` · średnia ${item.avg}` : ""}{item.nps != null ? ` · NPS ${item.nps}` : ""}</p>
          {item.total && item.items?.length ? <Bars items={item.items} caption={item.caption} /> : null}
          {item.maxdiff?.length ? (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr>
                    <th className="p-2 text-left font-medium">Cecha</th>
                    <th className="p-2 text-center font-medium">Najważniejsze</th>
                    <th className="p-2 text-center font-medium">Najmniej ważne</th>
                    <th className="p-2 text-center font-medium">Wynik</th>
                  </tr>
                </thead>
                <tbody>
                  {item.maxdiff.map((row) => (
                    <tr key={row.id} className="border-t border-line">
                      <th className="p-2 text-left font-medium">{row.label}</th>
                      <td className="p-2 text-center">{row.best}</td>
                      <td className="p-2 text-center">{row.worst}</td>
                      <td className="p-2 text-center">{row.score}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {item.matrix ? (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr>
                    <th className="p-2 text-left font-medium" />
                    {item.matrix.columns.map((column) => (
                      <th key={column.id} className="p-2 text-center font-medium">{column.label}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {item.matrix.rows.map((row) => (
                    <tr key={row.id} className="border-t border-line">
                      <th className="p-2 text-left font-medium">{row.label}</th>
                      {item.matrix.columns.map((column) => (
                        <td key={column.id} className="p-2 text-center">{row.counts[column.id] || 0}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
          {item.sentiment?.length ? <SentimentBars items={item.sentiment} /> : null}
          {item.clipTotal ? (
            <div className="mt-4 space-y-3">
              {item.clips.map((clip) => (
                <div key={clip.key} className="rounded-xl bg-paper px-3 py-2">
                  <MediaBlock surveyId={surveyId} media={clip} />
                </div>
              ))}
              {item.clipTotal > item.clips.length ? <p className="text-xs text-muted">Pokazano {item.clips.length} z {item.clipTotal}.</p> : null}
            </div>
          ) : null}
          {item.fileTotal ? (
            <div className="mt-4 space-y-2">
              <FileLinks surveyId={surveyId} files={item.files} />
              {item.fileTotal > item.files.length ? <p className="text-xs text-muted">Pokazano {item.files.length} z {item.fileTotal}.</p> : null}
            </div>
          ) : null}
          {item.textTotal ? (
            <div className="mt-4 space-y-2">
              {item.texts.map((entry, index) => (
                <p key={`${item.questionId}-${index}`} className="rounded-xl bg-paper px-3 py-2 text-sm">{entry}</p>
              ))}
              {item.textTotal > item.texts.length ? <p className="text-xs text-muted">Pokazano {item.texts.length} z {item.textTotal}.</p> : null}
            </div>
          ) : null}
          {!item.total ? <p className="mt-3 text-sm text-muted">Brak odpowiedzi na to pytanie.</p> : null}
        </section>
      ))}
      <section className={cardClass}>
        <h2 className="text-lg font-semibold">Pojedyncze odpowiedzi</h2>
        <div className="mt-3 space-y-2">
          {responses.length ? responses.map((response) => (
            <details key={response.id} className="rounded-xl border border-line px-3 py-2">
              <summary className="cursor-pointer text-sm font-medium">
                {formatDate(response.completedAt)} · {response.collectorName}
                {response.recipientEmail ? ` · ${response.recipientEmail}` : ""}
                {response.locale ? ` · ${languageName(response.locale)}` : ""}
              </summary>
              {Object.keys(response.attributes || {}).length ? (
                <dl className="mt-3 space-y-2 border-b border-line pb-3">
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wide text-muted">Atrybuty</dt>
                  </div>
                  {Object.entries(response.attributes).map(([key, value]) => (
                    <div key={`${response.id}-attr-${key}`}>
                      <dt className="text-xs text-muted">{key}</dt>
                      <dd className="text-sm">{value || "—"}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
              {Object.keys(response.params || {}).length ? (
                <dl className="mt-3 space-y-2 border-b border-line pb-3">
                  <div>
                    <dt className="text-xs font-medium uppercase tracking-wide text-muted">Parametry</dt>
                  </div>
                  {Object.entries(response.params).map(([key, value]) => (
                    <div key={`${response.id}-param-${key}`}>
                      <dt className="text-xs text-muted">{key}</dt>
                      <dd className="text-sm">{value || "—"}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
              <dl className="mt-3 space-y-2">
                {response.items.map((item, index) => (
                  <div key={`${response.id}-${index}`}>
                    <dt className="text-xs text-muted">{item.title}</dt>
                    <dd className="text-sm">
                      {item.probe ? (
                        <ProbeThread probe={item.probe} />
                      ) : item.media ? (
                        <>
                          <span>{item.value || "—"}</span>
                          <div className="mt-2">
                            <MediaBlock surveyId={surveyId} media={item.media} />
                          </div>
                        </>
                      ) : item.files?.length ? (
                        <FileLinks surveyId={surveyId} files={item.files} />
                      ) : (
                        item.value || "—"
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </details>
          )) : <p className="text-sm text-muted">Brak odpowiedzi dla tego filtra.</p>}
        </div>
        {total > responses.length ? <p className="mt-3 text-xs text-muted">Na liście jest {responses.length} z {total}. Eksport zawiera do 10 000 odpowiedzi.</p> : null}
      </section>
    </div>
  );
}
