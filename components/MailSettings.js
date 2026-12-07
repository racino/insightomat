"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/components/locale";
import { api, Button, Notice, TextField } from "@/components/ui";
import { cardClass } from "@/lib/styles";
import { useServerSync } from "@/components/sync";

function statusCopy(mode, t) {
  if (mode === "smtp") return t("Custom SMTP — messages leave from your team's server.");
  if (mode === "resend") return t("Custom SMTP is not configured, so mail goes through the app (Resend).");
  return t("Mail is not configured. Set SMTP or add RESEND_API_KEY and MAIL_FROM.");
}

export function MailSettings({ canManage, mail, resendReady, testEmail, emailLimitMessage = "" }) {
  const { t } = useT();
  const router = useRouter();
  const [current, setCurrent] = useState(mail);
  const [host, setHost] = useState(mail.host || "");
  const [port, setPort] = useState(String(mail.port || 587));
  const [user, setUser] = useState(mail.user || "");
  const [password, setPassword] = useState("");
  const [from, setFrom] = useState(mail.from || "");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");
  useServerSync(JSON.stringify(mail), () => applyMail(mail));

  function applyMail(next) {
    setCurrent(next);
    setHost(next.host || "");
    setPort(String(next.port || 587));
    setUser(next.user || "");
    setFrom(next.from || "");
    setPassword("");
  }

  async function run(key, options) {
    setPending(key);
    setError("");
    setMessage("");
    try {
      const data = await api("/api/settings/mail", options);
      if (data.mail && key !== "test") applyMail(data.mail);
      if (data.message) setMessage(data.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setPending("");
      router.refresh();
    }
  }

  const tone = current.mode === "none" ? "error" : current.mode === "smtp" ? "ok" : "info";

  return (
    <div className="space-y-6">
      <Notice tone={tone}>{statusCopy(current.mode, t)}</Notice>
      {emailLimitMessage ? <Notice tone="error">{emailLimitMessage}</Notice> : null}
      {!resendReady && current.mode !== "smtp" ? (
        <Notice tone="info">{t("Default Resend delivery needs RESEND_API_KEY and MAIL_FROM (verified sender) on the server.")}</Notice>
      ) : null}
      <Notice tone="error">{error}</Notice>
      {message ? <Notice tone="ok">{message}</Notice> : null}

      {canManage ? (
        <section className={cardClass}>
          <h2 className="text-lg font-semibold">{t("Custom SMTP")}</h2>
          <p className="mt-1 text-sm text-muted">
            {resendReady
              ? t("Invitations use this server while fields are saved. Removing it brings back Resend.")
              : t("Invitations use this server while fields are saved.")}
          </p>
          <form
            className="mt-4 grid gap-4 sm:grid-cols-2"
            onSubmit={(event) => {
              event.preventDefault();
              run("save", {
                method: "PUT",
                body: { host, port: Number(port), user, password, from },
              });
            }}
          >
            <TextField label="Host" value={host} onChange={(event) => setHost(event.target.value)} autoComplete="off" required />
            <TextField label="Port" type="number" min={1} max={65535} value={port} onChange={(event) => setPort(event.target.value)} required />
            <TextField label={t("Username")} value={user} onChange={(event) => setUser(event.target.value)} autoComplete="off" hint={t("Server login optional hint")} />
            <TextField
              label={t("Password")}
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="new-password"
              placeholder={current.hasPassword ? t("Password saved") : ""}
              hint={current.hasPassword ? t("Leave blank to keep the current password.") : t("Password required together with login.")}
            />
            <div className="sm:col-span-2">
              <TextField
                label={t("Sender")}
                value={from}
                onChange={(event) => setFrom(event.target.value)}
                autoComplete="off"
                required
                hint={t("Email or Name <email@company.com>")}
              />
            </div>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <Button type="submit" icon="check" disabled={Boolean(pending)}>
                {pending === "save" ? t("Saving…") : t("Save")}
              </Button>
              <Button
                type="button"
                variant="secondary"
                icon="send"
                disabled={Boolean(pending)}
                onClick={() => run("test", { method: "POST" })}
              >
                {pending === "test" ? t("Sending…") : t("Send test to {email}", { email: testEmail })}
              </Button>
              {current.mode === "smtp" ? (
                <Button
                  type="button"
                  variant="danger"
                  icon="trash"
                  disabled={Boolean(pending)}
                  onClick={() => {
                    const question = resendReady
                      ? t("Delete custom SMTP and switch back to Resend?")
                      : t("Delete custom SMTP?");
                    if (window.confirm(question)) run("clear", { method: "DELETE" });
                  }}
                >
                  {pending === "clear" ? t("Removing…") : t("Remove custom SMTP")}
                </Button>
              ) : null}
            </div>
          </form>
        </section>
      ) : (
        <section className={cardClass}>
          <h2 className="text-lg font-semibold">{t("Custom SMTP")}</h2>
          <p className="mt-2 text-sm text-muted">{t("Mail settings can be changed by the team owner.")}</p>
        </section>
      )}
    </div>
  );
}