"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { Icon } from "@/components/icons";
import { useT } from "@/components/locale";
import { api, Button, Notice } from "@/components/ui";
import { clearDraftSession } from "@/lib/draftSession";
import { buttonClass } from "@/lib/styles";

export function DraftBar({ survey, canWrite }) {
  const { t } = useT();
  const barRef = useRef(null);
  const [dirty, setDirty] = useState(Boolean(survey.hasUnpublishedChanges));
  const [previewUrl, setPreviewUrl] = useState(survey.previewUrl || "");
  const [pending, setPending] = useState("");
  const [message, setMessage] = useState("");
  const [autoSave, setAutoSave] = useState(false);
  const shown = Boolean(dirty || message);

  useEffect(() => {
    setDirty(Boolean(survey.hasUnpublishedChanges));
    setPreviewUrl(survey.previewUrl || "");
  }, [survey.id, survey.hasUnpublishedChanges, survey.previewUrl]);

  useEffect(() => {
    function onDraft(event) {
      if (event.detail?.id !== survey.id) return;
      setDirty(Boolean(event.detail.dirty));
      if (event.detail.previewUrl) setPreviewUrl(event.detail.previewUrl);
    }
    window.addEventListener("survey-draft", onDraft);
    return () => window.removeEventListener("survey-draft", onDraft);
  }, [survey.id]);

  useEffect(() => {
    const root = document.documentElement;
    if (!shown) {
      root.style.setProperty("--draft-sticky", "0px");
      return undefined;
    }
    const node = barRef.current;
    if (!node) {
      root.style.setProperty("--draft-sticky", "0px");
      return undefined;
    }
    function measure() {
      root.style.setProperty("--draft-sticky", `${node.offsetHeight}px`);
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    window.addEventListener("resize", measure);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", measure);
      root.style.setProperty("--draft-sticky", "0px");
    };
  }, [shown, dirty, message, pending, previewUrl, canWrite, survey.versioning, autoSave]);

  async function publish() {
    if (!window.confirm(t("Publish draft? Respondents will see these questions, logic, design, and languages."))) return;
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
    if (!window.confirm(t("Discard unpublished changes? The editor will return to the live version. This session will stay in the history list."))) return;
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

  async function disableVersioning() {
    setAutoSave(true);
    setPending("versioning");
    setMessage("");
    try {
      await api(`/api/surveys/${survey.id}/versioning`, { method: "PATCH", body: { versioning: false } });
      clearDraftSession(survey.id);
      window.location.reload();
    } catch (error) {
      setAutoSave(false);
      setMessage(error.message);
      setPending("");
    }
  }

  if (!shown) return null;

  return (
    <div ref={barRef} className="sticky top-0 z-20 bg-paper">
      <section className="rounded-xl border border-line bg-accent-soft px-4 py-3 text-sm">
        {dirty ? (
          <>
            <p>{t("Changes to questions, logic, title, design, and languages are in a draft. Respondents see the last published version.")}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {canWrite ? (
                <>
                  <Button icon="publish" onClick={publish} disabled={pending !== ""}>
                    {pending === "publish" ? t("Publishing…") : t("Publish")}
                  </Button>
                  <Button variant="secondary" icon="undo" onClick={discard} disabled={pending !== ""}>
                    {pending === "discard" ? t("Discarding…") : t("Discard")}
                  </Button>
                </>
              ) : null}
              {previewUrl ? (
                <a className={buttonClass("secondary")} href={previewUrl} target="_blank" rel="noreferrer">
                  <Icon name="external" />
                  {t("Open preview")}
                </a>
              ) : null}
            </div>
            {canWrite && survey.versioning !== false ? (
              <div className="mt-3">
                <label className="flex items-start gap-2">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    checked={autoSave}
                    disabled={pending !== ""}
                    onChange={(event) => {
                      if (event.target.checked) disableVersioning();
                    }}
                  />
                  <span>{t("Automatically save changes without versioning")}</span>
                </label>
                <p className="mt-1 pl-6 text-xs text-muted">
                  {t("Turn versioning back on in ")}
                  <Link href="/settings/versioning" className="font-medium text-accent-dark underline">
                    {t("Settings")}
                  </Link>
                  {t(", under Versioning.")}
                </p>
              </div>
            ) : null}
          </>
        ) : null}
        {message ? <div className={dirty ? "mt-3" : ""}><Notice>{message}</Notice></div> : null}
      </section>
    </div>
  );
}