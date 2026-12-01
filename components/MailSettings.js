"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { api, Button, Notice, TextField } from "@/components/ui";
import { cardClass } from "@/lib/styles";
import { useServerSync } from "@/components/sync";

function statusCopy(mode) {
  if (mode === "smtp") return "Własny SMTP — wiadomości wychodzą z serwera zespołu.";
  if (mode === "resend") return "Resend — własny SMTP nie jest ustawiony, więc wysyłka idzie przez aplikację.";
  return "Poczta nie jest skonfigurowana. Ustaw SMTP albo uzupełnij RESEND_API_KEY i MAIL_FROM.";
}

export function MailSettings({ canManage, mail, resendReady, testEmail, emailLimitMessage = "" }) {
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
      <Notice tone={tone}>{statusCopy(current.mode)}</Notice>
      {emailLimitMessage ? <Notice tone="error">{emailLimitMessage}</Notice> : null}
      {!resendReady && current.mode !== "smtp" ? (
        <Notice tone="info">Domyślna wysyłka Resend wymaga RESEND_API_KEY i MAIL_FROM (zweryfikowany nadawca) w środowisku serwera.</Notice>
      ) : null}
      <Notice tone="error">{error}</Notice>
      {message ? <Notice tone="ok">{message}</Notice> : null}

      {canManage ? (
        <section className={cardClass}>
          <h2 className="text-lg font-semibold">Własny SMTP</h2>
          <p className="mt-1 text-sm text-muted">
            {resendReady
              ? "Gdy pola są zapisane, zaproszenia idą przez ten serwer. Po usunięciu wraca wysyłka Resend."
              : "Gdy pola są zapisane, zaproszenia idą przez ten serwer."}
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
            <TextField label="Login" value={user} onChange={(event) => setUser(event.target.value)} autoComplete="off" hint="Zostaw puste, gdy serwer nie wymaga logowania." />
            <TextField
              label="Hasło"
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="new-password"
              placeholder={current.hasPassword ? "Hasło zapisane" : ""}
              hint={current.hasPassword ? "Zostaw puste, żeby nie zmieniać hasła." : "Wymagane razem z loginem."}
            />
            <div className="sm:col-span-2">
              <TextField
                label="Nadawca"
                value={from}
                onChange={(event) => setFrom(event.target.value)}
                autoComplete="off"
                required
                hint="E-mail albo Nazwa <email@firma.pl>"
              />
            </div>
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              <Button type="submit" icon="check" disabled={Boolean(pending)}>
                {pending === "save" ? "Zapisywanie…" : "Zapisz"}
              </Button>
              <Button
                type="button"
                variant="secondary"
                icon="send"
                disabled={Boolean(pending)}
                onClick={() => run("test", { method: "POST" })}
              >
                {pending === "test" ? "Wysyłanie…" : `Wyślij test na ${testEmail}`}
              </Button>
              {current.mode === "smtp" ? (
                <Button
                  type="button"
                  variant="danger"
                  icon="trash"
                  disabled={Boolean(pending)}
                  onClick={() => {
                    const question = resendReady
                      ? "Usunąć własny SMTP i wrócić do wysyłki Resend?"
                      : "Usunąć własny SMTP?";
                    if (window.confirm(question)) run("clear", { method: "DELETE" });
                  }}
                >
                  {pending === "clear" ? "Usuwanie…" : "Usuń SMTP"}
                </Button>
              ) : null}
            </div>
          </form>
        </section>
      ) : (
        <section className={cardClass}>
          <h2 className="text-lg font-semibold">Własny SMTP</h2>
          <p className="mt-2 text-sm text-muted">Ustawienia poczty zmienia właściciel zespołu.</p>
        </section>
      )}
    </div>
  );
}
