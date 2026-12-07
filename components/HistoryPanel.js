"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CountPill } from "@/components/brand";
import { Icon } from "@/components/icons";
import { useT } from "@/components/locale";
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
  const { t } = useT();
  const [origin, setOrigin] = useState("");
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  async function restore(revision, target) {
    const message = !versioning
      ? t("Restore this version? Respondents will see it immediately.")
      : target === "live"
        ? t("Publish this version? Respondents will see it immediately and the current draft will be replaced.")
        : t("Load this version into the draft? The public link stays on the live version.");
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
        <h2 className="text-lg font-semibold">{t("History of changes")}</h2>
        <p className="mt-1 text-sm text-muted">
          {t("Each edit session is listed here. You can fill out the preview for testing — responses do not count toward results.")}
        </p>
        {versioning ? null : (
          <p className="mt-1 text-sm text-muted">
            {t("Further saves will not create versions. Turn this on in ")}
            <Link href="/settings/versioning" className="font-medium text-accent-dark underline">
              {t("Settings")}
            </Link>
            {t(", under Versioning.")}
          </p>
        )}
      </div>
      {error ? (
        <div className="px-5 pt-4">
          <Notice>{error}</Notice>
        </div>
      ) : null}
      {revisions.length === 0 ? (
        <p className="px-5 py-6 text-sm text-muted">{t("Edit sessions will appear here. Respondents see the current version.")}</p>
      ) : (
        <ul className="divide-y divide-line">
          {revisions.map((revision) => {
            const href = origin ? `${origin}${revision.previewUrl}` : revision.previewUrl;
            const busy = pending.endsWith(revision.id);
            return (
              <li key={revision.id} className="flex flex-wrap items-start justify-between gap-3 px-5 py-4">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-medium">{t("Version {number}", { number: revision.number })}</p>
                    {revision.live ? (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-xs font-medium text-emerald-800">{t("Live")}</span>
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
                  <CopyButton value={href} label={t("Copy link")} />
                  <a className={buttonClass("secondary")} href={revision.previewUrl} target="_blank" rel="noreferrer">
                    <Icon name="external" />
                    {t("Open")}
                  </a>
                  {canWrite ? (
                    <>
                      {versioning ? (
                        <Button variant="secondary" icon="history" disabled={pending !== ""} onClick={() => restore(revision, "draft")}>
                          {busy && pending.startsWith("draft:") ? t("Loading into draft…") : t("Load into draft")}
                        </Button>
                      ) : null}
                      <Button icon="publish" disabled={pending !== ""} onClick={() => restore(revision, "live")}>
                        {busy && pending.startsWith("live:") ? t("Publishing…") : t("Publish this version")}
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