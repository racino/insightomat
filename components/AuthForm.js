"use client";

import Link from "next/link";
import { useState } from "react";
import { api, Button, Notice, TextField } from "@/components/ui";

export function AuthForm({ mode, nextPath = "/", inviteToken = "", email = "", teamName = "" }) {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const login = mode === "login";
  const joining = Boolean(inviteToken);

  async function onSubmit(event) {
    event.preventDefault();
    setError("");
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") || "");
    if (!login && password !== String(form.get("repeat") || "")) {
      setError("Hasła nie są takie same");
      return;
    }
    setPending(true);
    try {
      await api(login ? "/api/auth/login" : "/api/auth/register", {
        method: "POST",
        body: login
          ? { email: form.get("email"), password }
          : {
              name: form.get("name"),
              email: form.get("email"),
              password,
              ...(joining ? { inviteToken } : { teamName: form.get("teamName") }),
            },
      });
      const target = nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/";
      window.location.href = target;
    } catch (err) {
      setError(err.message);
      setPending(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={onSubmit}>
      {login ? null : <TextField label="Imię" name="name" required minLength={2} maxLength={80} autoComplete="name" />}
      <TextField label="E-mail" name="email" type="email" required defaultValue={email} readOnly={Boolean(email)} autoComplete="email" />
      <TextField label="Hasło" name="password" type="password" required minLength={8} autoComplete={login ? "current-password" : "new-password"} />
      {login ? null : (
        <>
          <TextField label="Powtórz hasło" name="repeat" type="password" required minLength={8} autoComplete="new-password" />
          {joining ? (
            teamName ? <p className="text-sm text-muted">Dołączysz do zespołu {teamName}.</p> : null
          ) : (
            <TextField label="Nazwa zespołu" name="teamName" maxLength={80} placeholder="Na przykład Zespół badań" />
          )}
        </>
      )}
      <Notice>{error}</Notice>
      <Button type="submit" icon={login ? "login" : "user-plus"} className="w-full" disabled={pending}>
        {pending ? "Chwileczkę…" : login ? "Zaloguj się" : "Załóż konto"}
      </Button>
      <p className="text-sm text-muted">
        {login ? "Nie masz konta? " : "Masz już konto? "}
        <Link className="font-medium text-accent-dark" href={login ? `/rejestracja${inviteToken ? `?invite=${inviteToken}` : ""}` : `/logowanie?next=${encodeURIComponent(nextPath)}`}>
          {login ? "Zarejestruj się" : "Zaloguj się"}
        </Link>
      </p>
    </form>
  );
}
