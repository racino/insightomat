"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { useT } from "@/components/locale";
import { api, Button, Notice } from "@/components/ui";
import { formatFileSize } from "@/lib/files";
import { formatDate, typeLabel } from "@/lib/labels";
import { formatSentiment } from "@/lib/recording";
import { cardClass } from "@/lib/styles";
import { useServerSync } from "@/components/sync";

const Bars = dynamic(() => import("@/components/Bars"), { ssr: false });
const SentimentBars = dynamic(() => import("@/components/SentimentBars"), { ssr: false });

function MediaBlock({ surveyId, media, t }) {
  if (!media?.key) return null;
  const src = `/api/surveys/${surveyId}/media?key=${encodeURIComponent(media.key)}`;
  const video = String(media.contentType || "").startsWith("video/");
  return (
    <div className="space-y-2">
      {video ? <video src={src} controls playsInline className="max-h-80 w-full rounded-xl bg-black" /> : <audio src={src} controls className="w-full" />}
      {media.status === "pending" ? <p className="text-xs text-muted">{t("Transcription in progress.")}</p> : null}
      {media.status === "failed" ? <p className="text-xs text-muted">{t("Could not process the recording.")}</p> : null}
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

export function ResultsView({ surveyId, summary, total, limited, aiSummary, aiEnabled, canWrite }) {
  const { t, locale } = useT();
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
      {limited ? <Notice tone="info">{t("Summary covers the 10,000 newest answers for the selected filter.")}</Notice> : null}
      <section className={cardClass}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-semibold">{t("AI summary")}</h2>
          {aiEnabled && canWrite ? (
            <Button icon={text ? "refresh" : "sparkles"} onClick={summarize} disabled={pending || total === 0}>
              {pending ? t("Read responses…") : text ? t("Refresh summary") : t("Summarize results")}
            </Button>
          ) : null}
        </div>
        {stale ? <p className="mt-2 text-sm text-muted">{t("New answers arrived since the last summary.")}</p> : null}
        {text?.text ? <p className="mt-4 whitespace-pre-wrap text-sm leading-6">{text.text}</p> : (
          <p className="mt-3 text-sm text-muted">
            {total ? (canWrite ? t("Summary will appear after you click.") : t("Summary has not been prepared yet.")) : t("No answers to summarize.")}
          </p>
        )}
        {text?.createdAt ? <p className="mt-3 text-xs text-muted">{t("Saved at {date}", { date: formatDate(text.createdAt, locale) })}</p> : null}
        <div className="mt-3"><Notice>{error}</Notice></div>
      </section>
      {summary.map((item) => (
        <section key={item.questionId} className={cardClass}>
          <p className="text-xs font-medium uppercase tracking-wide text-muted">{typeLabel(item.type, locale)}</p>
          <h3 className="mt-1 text-lg font-semibold">{item.title}</h3>
          <p className="mt-1 text-sm text-muted">
            {item.avg != null
              ? t("{count} responses · average {avg}", { count: item.total, avg: item.avg })
              : t("{count} responses", { count: item.total })}
            {item.nps != null ? ` · NPS ${item.nps}` : ""}
          </p>
          {item.total && item.items?.length ? <Bars items={item.items} caption={item.caption} /> : null}
          {item.maxdiff?.length ? (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full border-collapse text-sm">
                <thead>
                  <tr>
                    <th className="p-2 text-left font-medium">{t("Trait")}</th>
                    <th className="p-2 text-center font-medium">{t("Most important")}</th>
                    <th className="p-2 text-center font-medium">{t("Least important")}</th>
                    <th className="p-2 text-center font-medium">{t("Result")}</th>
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
                  <MediaBlock surveyId={surveyId} media={clip} t={t} />
                </div>
              ))}
              {item.clipTotal > item.clips.length ? <p className="text-xs text-muted">{t("Showing {shown} of {total}.", { shown: item.clips.length, total: item.clipTotal })}</p> : null}
            </div>
          ) : null}
          {item.fileTotal ? (
            <div className="mt-4 space-y-2">
              <FileLinks surveyId={surveyId} files={item.files} />
              {item.fileTotal > item.files.length ? <p className="text-xs text-muted">{t("Showing {shown} of {total}.", { shown: item.files.length, total: item.fileTotal })}</p> : null}
            </div>
          ) : null}
          {item.textTotal ? (
            <div className="mt-4 space-y-2">
              {item.texts.map((entry, index) => (
                <p key={`${item.questionId}-${index}`} className="rounded-xl bg-paper px-3 py-2 text-sm">{entry}</p>
              ))}
              {item.textTotal > item.texts.length ? <p className="text-xs text-muted">{t("Showing {shown} of {total}.", { shown: item.texts.length, total: item.textTotal })}</p> : null}
            </div>
          ) : null}
          {!item.total ? <p className="mt-3 text-sm text-muted">{t("No answers for this question.")}</p> : null}
        </section>
      ))}
    </div>
  );
}
