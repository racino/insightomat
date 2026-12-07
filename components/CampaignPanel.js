"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { MailingEditor } from "@/components/MailingEditor";
import { RecipientList } from "@/components/RecipientList";
import { useT } from "@/components/locale";
import { api, Button, Notice, SelectField, TextField } from "@/components/ui";
import { campaignPhaseLabel } from "@/lib/labels";
import { followupHtml, isPlainFollowup } from "@/lib/invitationHtml";
import { embeddedQuestionHtml, ensureSurveyLink, firstAnswerQuestion, hasSurveyLink, questionSupportsEmbed } from "@/lib/mailQuestion";
import { cardClass } from "@/lib/styles";

function blankFollowup(index, title, invitationHtml, theme, t) {
  return {
    id: crypto.randomUUID(),
    delayDays: 3,
    subject: t("Reminder {index}: {title}", { index, title }).slice(0, 200),
    html: followupHtml(invitationHtml, theme),
    design: null,
    generated: true,
  };
}

function readDesign(value) {
  if (!value) return null;
  if (typeof value === "object" && !Array.isArray(value)) return value;
  try {
    const parsed = JSON.parse(value);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function formOf(collector, title, theme, t) {
  const invitation = collector.emailHtmlDraft || "";
  const followups = (collector.followups || []).map((item) => {
    const html = item.html || "";
    const generated = !html || isPlainFollowup(html) || html.trim() === followupHtml(invitation, theme).trim();
    return {
      id: item.id,
      delayDays: item.delayDays || 3,
      subject: item.subject || "",
      html: generated ? followupHtml(invitation, theme) : html,
      design: generated ? null : readDesign(item.design),
      generated,
    };
  });
  return {
    name: collector.name || "",
    status: collector.status || "active",
    responseLimit: collector.responseLimit || "",
    closeAt: collector.closeAt || "",
    accessMode: collector.accessMode === "once" ? "once" : "resume",
    schedule: collector.sendAtLocal ? "at" : "now",
    sendAt: collector.sendAtLocal || "",
    embeddedQuestion: Boolean(collector.embeddedQuestion),
    followupsEnabled: Boolean(collector.followupsEnabled),
    followups: followups.length ? followups : [blankFollowup(1, title, invitation, theme, t)],
  };
}

export function CampaignPanel({ surveyId, surveyTitle, collectors, canWrite, mailReady, attributeKeys = [], accountEmail = "", pages = [], theme = null, captchaReady = false, initialCampaign = "", initialView = "", emailLimitMessage = "" }) {
  const { t, locale } = useT();
  const steps = [t("Recipients"), t("Deadline and code"), t("Content"), "Follow-up", t("Summary")];
  const linkNote = t("There was no survey link in the content. A “Fill in the survey” button was added.");
  const router = useRouter();
  const selected = collectors.find((item) => item.id === initialCampaign) || null;
  const [step, setStep] = useState(1);
  const mailingRef = useRef(null);
  const invitationHtmlRef = useRef(selected?.emailHtmlDraft || "");
  const [form, setForm] = useState(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [sources, setSources] = useState([]);
  const [sourceId, setSourceId] = useState("");
  const [editingFollowup, setEditingFollowup] = useState("");
  const [testEmail, setTestEmail] = useState(accountEmail);
  const mailQuestion = firstAnswerQuestion({ title: surveyTitle, pages });
  const embeddable = questionSupportsEmbed(mailQuestion);
  const mailQuestionHtml = embeddedQuestionHtml(mailQuestion, "{{link}}", theme);

  const campaignId = selected?.id || "";
  useEffect(() => {
    invitationHtmlRef.current = selected?.emailHtmlDraft || "";
    setForm(selected ? formOf(selected, surveyTitle, theme, t) : null);
    setStep(1);
    setEditingFollowup("");
    setMessage("");
    setError("");
  }, [campaignId, surveyTitle, t]);

  useEffect(() => {
    if (!selected) return undefined;
    let alive = true;
    api(`/api/surveys/${surveyId}/recipient-sources?collectorId=${selected.id}`)
      .then((data) => {
        if (alive) setSources(data.sources || []);
      })
      .catch(() => {
        if (alive) setSources([]);
      });
    return () => {
      alive = false;
    };
  }, [selected, surveyId]);

  function open(id, view) {
    const params = new URLSearchParams();
    if (id) params.set("campaign", id);
    if (view) params.set("widok", view);
    const query = params.toString();
    router.push(`/surveys/${surveyId}/collect${query ? `?${query}` : ""}`);
  }

  function patch(next) {
    setForm((current) => ({ ...current, ...next }));
  }

  async function run(key, action) {
    setBusy(key);
    setError("");
    setMessage("");
    try {
      const result = await action();
      if (result?.message) setMessage(result.message);
      router.refresh();
      return result;
    } catch (err) {
      setError(err.message);
      return null;
    } finally {
      setBusy("");
    }
  }

  async function createCampaign() {
    const created = await run("create", () => api(`/api/surveys/${surveyId}/collectors`, { method: "POST", body: { type: "email" } }));
    if (created?.id) open(created.id);
  }

  function campaignBody(includeFollowups) {
    const body = {
      name: form.name,
      status: form.status,
      responseLimit: form.responseLimit,
      closeAt: form.closeAt,
      embeddedQuestion: Boolean(form.embeddedQuestion && embeddable),
    };
    if (includeFollowups) {
      body.followupsEnabled = Boolean(form.followupsEnabled);
      body.followups = form.followupsEnabled ? form.followups : [];
    }
    if (!selected?.launchLocked) {
      body.accessMode = form.accessMode;
      body.schedule = form.schedule;
      body.sendAt = form.schedule === "at" ? form.sendAt : "";
    }
    return body;
  }

  async function saveCampaign(includeFollowups, followups = null) {
    const body = campaignBody(includeFollowups);
    if (includeFollowups) {
      const source = followups || body.followups || [];
      body.followups = source.map((item) => ({ ...item, html: ensureSurveyLink(item.html || "") }));
    }
    return run("save", () => api(`/api/surveys/${surveyId}/collectors/${selected.id}/campaign`, { method: "POST", body }));
  }

  function linkedFollowups() {
    let added = false;
    const followups = form.followups.map((item) => {
      if (hasSurveyLink(item.html)) return item;
      added = true;
      return { ...item, html: ensureSurveyLink(item.html) };
    });
    return { followups, added };
  }

  async function persistMailing() {
    if (!canWrite) return { ok: true, addedLink: false };
    const content = mailingRef.current?.collect?.();
    if (!content?.subject?.trim() || !String(content.html || "").trim()) {
      setError(t("Please enter mailing subject and body."));
      return { ok: false, addedLink: false };
    }
    const html = ensureSurveyLink(content.html);
    invitationHtmlRef.current = html;
    const addedLink = !hasSurveyLink(content.html);
    const saved = Boolean(await run("save", () => api(`/api/surveys/${surveyId}/collectors/${selected.id}/mailing/draft`, {
      method: "POST",
      body: { ...content, html, publish: true },
    })));
    return { ok: saved, addedLink: saved && addedLink };
  }

  async function goNext() {
    let addedLink = false;
    let followups = null;
    if (step === 4 && form.followupsEnabled) {
      const incomplete = form.followups.some((item) => !item.subject.trim() || !String(item.html || "").trim());
      if (incomplete) {
        setError(t("Each follow-up needs a subject and body."));
        return;
      }
      const linked = linkedFollowups();
      followups = linked.followups;
      addedLink = linked.added;
      if (linked.added) patch({ followups: linked.followups });
    }
    if (step === 3) {
      const mailed = await persistMailing();
      if (!mailed.ok) return;
      addedLink = mailed.addedLink;
    }
    if (step === 2 || step === 3 || step === 4) {
      const saved = await saveCampaign(step === 4, followups);
      if (!saved) {
        if (addedLink) setMessage(linkNote);
        return;
      }
    }
    if (addedLink) setMessage(linkNote);
    openStep(Math.min(5, step + 1));
  }

  function currentInvitation() {
    return invitationHtmlRef.current || selected?.emailHtmlDraft || "";
  }

  function styledFollowups(items) {
    const invitation = currentInvitation();
    const source = items?.length ? items : [blankFollowup(1, surveyTitle, invitation, theme, t)];
    return source.map((item) => {
      const html = String(item.html || "");
      const refresh = item.generated !== false && (item.generated || !html.trim() || isPlainFollowup(html) || html.trim() === followupHtml(invitation, theme).trim());
      if (!refresh) return item;
      return { ...item, html: followupHtml(invitation, theme), design: null, generated: true };
    });
  }

  function openStep(next) {
    if (next === 4 && form) patch({ followups: styledFollowups(form.followups) });
    setStep(next);
  }

  async function goTo(next) {
    if (next === step || next < 1 || next > steps.length) return;
    if (step === 3 && next !== 3) {
      const mailed = await persistMailing();
      if (!mailed.ok) return;
      const saved = await saveCampaign(false);
      if (!saved) {
        if (mailed.addedLink) setMessage(linkNote);
        return;
      }
      if (mailed.addedLink) setMessage(linkNote);
    }
    openStep(next);
  }

  async function arm() {
    const saved = await saveCampaign(true);
    if (!saved) return;
    const armed = await run("arm", () => api(`/api/surveys/${surveyId}/collectors/${selected.id}/campaign/arm`, { method: "POST" }));
    if (armed) setMessage(armed.message || t("Campaign armed."));
  }

  if (!selected) {
    return (
      <div className="space-y-4">
        <Notice tone="error">{error}</Notice>
        {message ? <Notice tone="ok">{message}</Notice> : null}
        {emailLimitMessage ? <Notice tone="error">{emailLimitMessage}</Notice> : null}
        {!mailReady ? <Notice tone="info">{t("Mail is not configured. You can set up the campaign; sending will show a configuration error.")}</Notice> : null}
        {!captchaReady ? <Notice tone="info">{t("Captcha is off because Turnstile keys are missing in this environment.")}</Notice> : null}
        {canWrite ? (
          <Button icon="plus" disabled={Boolean(busy)} onClick={createCampaign}>
            {busy === "create" ? t("Creating…") : t("Add campaign")}
          </Button>
        ) : null}
        {collectors.length ? (
          <div className="space-y-3">
            {collectors.map((campaign) => (
              <article key={campaign.id} className={cardClass}>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <p className="font-medium">{campaign.name}</p>
                    <p className="mt-1 text-sm text-muted">
                      {campaignPhaseLabel(campaign.phase, locale)}
                      {campaign.sendAtLocal ? ` · ${campaign.sendAtLocal.replace("T", " ")}` : ` · ${t("Immediately")}`}
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      {t("Recipients {recipients} · sent {sent} · rejected {rejected} · started {started} · completed {completed}", {
                        recipients: campaign.recipientCount || 0,
                        sent: campaign.sentCount || 0,
                        rejected: campaign.rejectedCount || 0,
                        started: campaign.startedCount || 0,
                        completed: campaign.completedCount || 0,
                      })}
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button variant="secondary" icon="pencil" onClick={() => open(campaign.id)}>{t("Edit")}</Button>
                    <Button variant="secondary" icon="inbox" onClick={() => open(campaign.id, "odbiorcy")}>{t("Recipients")}</Button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : <p className="text-sm text-muted">{t("No email campaigns.")}</p>}
      </div>
    );
  }

  if (!form) return null;

  const locked = Boolean(selected.launchLocked);
  const editing = form.followups.find((item) => item.id === editingFollowup) || null;

  if (initialView === "odbiorcy") {
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-medium">{selected.name}</p>
            <p className="text-sm text-muted">{campaignPhaseLabel(selected.phase, locale)}</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="secondary" icon="arrow-left" onClick={() => open("")}>{t("Campaign list")}</Button>
            <Button variant="secondary" icon="pencil" onClick={() => open(selected.id)}>{t("Edit")}</Button>
          </div>
        </div>
        <Notice tone="error">{error}</Notice>
        {message ? <Notice tone="ok">{message}</Notice> : null}
        {emailLimitMessage ? <Notice tone="error">{emailLimitMessage}</Notice> : null}
        {canWrite && sources.length ? (
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-64 flex-1">
              <SelectField label={t("Copy recipients from another campaign")} value={sourceId} onChange={(event) => setSourceId(event.target.value)}>
                <option value="">{t("Choose a list")}</option>
                {sources.map((source) => (
                  <option key={source.id} value={source.id}>{`${source.surveyTitle} · ${source.name} (${source.recipients})`}</option>
                ))}
              </SelectField>
            </div>
            <Button
              variant="secondary"
              icon="plus"
              disabled={!sourceId || Boolean(busy)}
              onClick={() => run("copy", () => api(`/api/surveys/${surveyId}/collectors/${selected.id}/recipients/copy`, { method: "POST", body: { sourceCollectorId: sourceId } }))}
            >
              {busy === "copy" ? t("Copying…") : t("Copy list")}
            </Button>
          </div>
        ) : null}
        <RecipientList
          surveyId={surveyId}
          collectorId={selected.id}
          attributeKeys={attributeKeys}
          canWrite={canWrite}
          followups={selected.followupsEnabled ? selected.followups || [] : []}
          onChanged={() => router.refresh()}
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="font-medium">{form.name || selected.name}</p>
          <p className="text-sm text-muted">{campaignPhaseLabel(selected.phase, locale)}</p>
        </div>
        <Button variant="secondary" icon="arrow-left" onClick={() => open("")}>{t("Campaign list")}</Button>
      </div>
      <Notice tone="error">{error}</Notice>
      {message ? <Notice tone="ok">{message}</Notice> : null}
      {emailLimitMessage ? <Notice tone="error">{emailLimitMessage}</Notice> : null}
      {!captchaReady ? <Notice tone="info">{t("Captcha is off because Turnstile keys are missing in this environment.")}</Notice> : null}
      <nav className="flex gap-1 overflow-auto border-b border-line">
        {steps.map((label, index) => (
          <button
            key={label}
            type="button"
            className={`border-b-2 px-3 py-2 text-sm font-medium ${step === index + 1 ? "border-accent text-accent-dark" : "border-transparent text-muted hover:text-ink"}`}
            disabled={Boolean(busy)}
            onClick={() => goTo(index + 1)}
          >
            {`${index + 1}. ${label}`}
          </button>
        ))}
      </nav>
      {step === 1 ? (
        <div className="space-y-4">
          {canWrite && sources.length ? (
            <div className="flex flex-wrap items-end gap-2">
              <div className="min-w-64 flex-1">
                <SelectField label={t("Copy recipients from another campaign")} value={sourceId} onChange={(event) => setSourceId(event.target.value)}>
                  <option value="">{t("Choose a list")}</option>
                  {sources.map((source) => (
                    <option key={source.id} value={source.id}>{`${source.surveyTitle} · ${source.name} (${source.recipients})`}</option>
                  ))}
                </SelectField>
              </div>
              <Button
                variant="secondary"
                icon="plus"
                disabled={!sourceId || Boolean(busy)}
                onClick={() => run("copy", () => api(`/api/surveys/${surveyId}/collectors/${selected.id}/recipients/copy`, { method: "POST", body: { sourceCollectorId: sourceId } }))}
              >
                {busy === "copy" ? t("Copying…") : t("Copy list")}
              </Button>
            </div>
          ) : null}
          <RecipientList
            surveyId={surveyId}
            collectorId={selected.id}
            attributeKeys={attributeKeys}
            canWrite={canWrite}
            canSend={false}
            followups={[]}
            onChanged={() => router.refresh()}
          />
        </div>
      ) : null}
      {step === 2 ? (
        <div className="grid gap-3 md:grid-cols-2">
          <TextField label={t("Campaign name")} maxLength={80} disabled={!canWrite} value={form.name} onChange={(event) => patch({ name: event.target.value })} />
          <SelectField label={t("Collect status")} disabled={!canWrite} value={form.status} onChange={(event) => patch({ status: event.target.value })}>
            <option value="active">{t("On")}</option>
            <option value="closed">{t("Collect paused")}</option>
          </SelectField>
          <SelectField label={t("Invitation code")} disabled={!canWrite || locked} value={form.accessMode} onChange={(event) => patch({ accessMode: event.target.value })}>
            <option value="resume">{t("Invite code stays reusable")}</option>
            <option value="once">{t("Invite code single-use on first field click")}</option>
          </SelectField>
          <SelectField label={t("Schedule send")} disabled={!canWrite || locked} value={form.schedule} onChange={(event) => patch({ schedule: event.target.value })}>
            <option value="now">{t("Immediately after finishing the wizard")}</option>
            <option value="at">{t("Specific date and time")}</option>
          </SelectField>
          {form.schedule === "at" ? (
            <TextField label={t("Date and time, Poland time")} type="datetime-local" disabled={!canWrite || locked} value={form.sendAt} onChange={(event) => patch({ sendAt: event.target.value })} />
          ) : null}
          <TextField label={t("Limit responses")} type="number" min="1" disabled={!canWrite} value={form.responseLimit} placeholder={t("No limit")} onChange={(event) => patch({ responseLimit: event.target.value })} />
          <TextField label={t("Close on")} type="datetime-local" disabled={!canWrite} value={form.closeAt} onChange={(event) => patch({ closeAt: event.target.value })} />
          {locked ? <p className="text-sm text-muted md:col-span-2">{t("After first send, schedule and code type stay locked.")}</p> : null}
        </div>
      ) : null}
      {step === 3 ? (
        <div className="space-y-3">
          <label className="flex items-start gap-2 text-sm">
            <input
              type="checkbox"
              className="mt-0.5"
              disabled={!canWrite || !embeddable}
              checked={Boolean(form.embeddedQuestion && embeddable)}
              onChange={(event) => patch({ embeddedQuestion: event.target.checked })}
            />
            <span>{t("First question in email. Skips the survey title paragraph and embeds the next element when it is a choice, list, NPS, or rating.")}</span>
          </label>
          <MailingEditor
            surveyId={surveyId}
            surveyTitle={surveyTitle}
            collector={selected}
            canWrite={canWrite}
            attributeKeys={attributeKeys}
            questionHtml={mailQuestionHtml}
            includeQuestion={Boolean(form.embeddedQuestion)}
            bindRef={mailingRef}
          />
          {canWrite ? (
            <div className="space-y-2">
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-64 flex-1">
                  <TextField
                    label={t("Test address")}
                    type="email"
                    value={testEmail}
                    disabled={Boolean(busy)}
                    onChange={(event) => setTestEmail(event.target.value)}
                  />
                </div>
                <Button
                  variant="secondary"
                  icon="mail"
                  disabled={Boolean(busy)}
                  onClick={() => {
                    const content = mailingRef.current?.collect?.() || {};
                    return run("test", () => api(`/api/surveys/${surveyId}/collectors/${selected.id}/send/test`, {
                      method: "POST",
                      body: { email: testEmail.trim(), subject: content.subject, html: content.html },
                    }));
                  }}
                >
                  {busy === "test" ? t("Sending…") : t("Send test")}
                </Button>
              </div>
              <p className="text-xs text-muted">{t("Test sends editor content and does not save it to the campaign. Defaults to this account address.")}</p>
            </div>
          ) : null}
        </div>
      ) : null}
      {step === 4 ? (
        <div className="space-y-4">
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5" disabled={!canWrite} checked={form.followupsEnabled} onChange={(event) => patch({ followupsEnabled: event.target.checked })} />
            <span>{t("Send follow-ups automatically to people who got the previous message and did not complete the survey.")}</span>
          </label>
          {form.followupsEnabled ? (
            <>
              <SelectField
                label={t("Follow-up count")}
                disabled={!canWrite}
                value={String(form.followups.length)}
                onChange={(event) => {
                  const count = Number(event.target.value);
                  patch({
                    followups: Array.from({ length: count }, (_, index) => form.followups[index] || blankFollowup(index + 1, surveyTitle, currentInvitation(), theme, t)),
                  });
                }}
              >
                {[1, 2, 3, 4, 5].map((count) => <option key={count} value={count}>{count}</option>)}
              </SelectField>
              {form.followups.map((item, index) => (
                <div key={item.id} className="space-y-3 rounded-xl border border-line p-3">
                  <div className="grid gap-3 md:grid-cols-2">
                    <TextField
                      label={t("Subject {index}", { index: index + 1 })}
                      maxLength={200}
                      disabled={!canWrite}
                      value={item.subject}
                      onChange={(event) => patch({ followups: form.followups.map((row) => (row.id === item.id ? { ...row, subject: event.target.value } : row)) })}
                    />
                    <TextField
                      label={t("Days after previous message")}
                      type="number"
                      min="1"
                      max="90"
                      disabled={!canWrite}
                      value={item.delayDays}
                      onChange={(event) => patch({ followups: form.followups.map((row) => (row.id === item.id ? { ...row, delayDays: Number(event.target.value) } : row)) })}
                    />
                  </div>
                  <Button variant="secondary" icon="pencil" onClick={() => setEditingFollowup(editingFollowup === item.id ? "" : item.id)}>
                    {editingFollowup === item.id ? t("Collapse content") : t("Edit content")}
                  </Button>
                  {editing?.id === item.id ? (
                    <MailingEditor
                      key={item.id}
                      surveyId={surveyId}
                      surveyTitle={surveyTitle}
                      collector={selected}
                      canWrite={canWrite}
                      attributeKeys={attributeKeys}
                      local={{ subject: item.subject, html: item.html, design: item.design }}
                      onLocalSave={(next) => {
                        patch({
                          followups: form.followups.map((row) => (row.id === item.id ? { ...row, subject: next.subject, html: next.html, design: next.design, generated: false } : row)),
                        });
                        setMessage(t("Follow-up content is in the wizard. Next saves the campaign."));
                      }}
                    />
                  ) : null}
                </div>
              ))}
            </>
          ) : null}
        </div>
      ) : null}
      {step === 5 ? (
        <div className="space-y-3">
          <p className="text-sm">
            {t("Sent: {sent}. Rejected: {rejected}. Started: {started}. Completed: {completed}. Pending: {pending}.", {
              pending: selected.pendingCount,
              sent: selected.sentCount,
              rejected: selected.rejectedCount,
              started: selected.startedCount,
              completed: selected.completedCount || 0,
            })}
          </p>
          <p className="text-sm">
            {t("Schedule: {when}.", {
              when: form.schedule === "at" && form.sendAt ? form.sendAt.replace("T", " ") : t("Immediately after arming"),
            })}
          </p>
          <p className="text-sm">{t("Code: {mode}.", { mode: form.accessMode === "once" ? t("One-time") : t("Reusable") })}</p>
          <p className="text-sm">
            {form.followupsEnabled
              ? t("Follow-ups: {count}.", { count: form.followups.length })
              : t("Follow-ups: disabled.")}
          </p>
          <p className="text-sm text-muted">{t("If you leave the draft unfinished, nothing is sent. A new batch invites only addresses with status “not sent”.")}</p>
          {canWrite ? (
            <Button icon="send" disabled={Boolean(busy)} onClick={arm}>
              {busy === "arm" || busy === "save" ? t("Saving…") : t("End and arm")}
            </Button>
          ) : null}
        </div>
      ) : null}
      {step < 5 ? (
        <div className="flex flex-wrap gap-2">
          {step > 1 ? <Button variant="secondary" icon="arrow-left" disabled={Boolean(busy)} onClick={() => goTo(step - 1)}>{t("Back")}</Button> : null}
          <Button icon="arrow-right" disabled={Boolean(busy) || !canWrite && step !== 1} onClick={goNext}>
            {busy === "save" ? t("Saving…") : t("Continue")}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
