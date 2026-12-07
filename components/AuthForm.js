"use client";

import Link from "next/link";
import { useState } from "react";
import { useT } from "@/components/locale";
import { api, Button, Notice, TextField } from "@/components/ui";

export function AuthForm({ mode, nextPath = "/surveys", inviteToken = "", email = "", teamName = "" }) {
  const { t } = useT();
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
      setError(t("Passwords do not match"));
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
      const target = nextPath.startsWith("/") && !nextPath.startsWith("//") ? nextPath : "/surveys";
      window.location.href = target;
    } catch (err) {
      setError(err.message);
      setPending(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={onSubmit}>
      {login ? null : <TextField label={t("First name")} name="name" required minLength={2} maxLength={80} autoComplete="name" />}
      <TextField label={t("Email")} name="email" type="email" required defaultValue={email} readOnly={Boolean(email)} autoComplete="email" />
      <TextField label={t("Password")} name="password" type="password" required minLength={8} autoComplete={login ? "current-password" : "new-password"} />
      {login ? null : (
        <>
          <TextField label={t("Repeat password")} name="repeat" type="password" required minLength={8} autoComplete="new-password" />
          {joining ? (
            teamName ? <p className="text-sm text-muted">{t("You will join {team}.", { team: teamName })}</p> : null
          ) : (
            <TextField label={t("Team name")} name="teamName" maxLength={80} placeholder={t("For example Research team")} />
          )}
        </>
      )}
      <Notice>{error}</Notice>
      <Button type="submit" icon={login ? "login" : "user-plus"} className="w-full" disabled={pending}>
        {pending ? t("Just a moment…") : login ? t("Log in") : t("Create account")}
      </Button>
      <p className="text-sm text-muted">
        {login ? t("No account yet? ") : t("Already have an account? ")}
        <Link className="font-medium text-accent-dark" href={login ? `/register${inviteToken ? `?invite=${inviteToken}` : ""}` : `/login?next=${encodeURIComponent(nextPath)}`}>
          {login ? t("Sign up") : t("Log in")}
        </Link>
      </p>
    </form>
  );
}
