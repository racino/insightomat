"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/components/locale";
import { api, Button, Notice, SelectField, TextField } from "@/components/ui";
import { LOCALES, localeLabel } from "@/lib/locale";
import { cardClass } from "@/lib/styles";

export function AccountSettings({ user }) {
  const { t } = useT();
  const router = useRouter();
  const [name, setName] = useState(user.name || "");
  const [locale, setLocale] = useState(user.locale || "en");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState(false);
  const [pending, setPending] = useState(false);

  async function onSubmit(event) {
    event.preventDefault();
    setPending(true);
    setError("");
    setSaved(false);
    try {
      await api("/api/me", { method: "PATCH", body: { name, locale } });
      setSaved(true);
      router.refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <form className={`${cardClass} max-w-xl space-y-4`} onSubmit={onSubmit}>
      <TextField label={t("First name")} name="name" required minLength={2} maxLength={80} value={name} onChange={(event) => setName(event.target.value)} autoComplete="name" />
      <SelectField label={t("Interface language")} name="locale" value={locale} onChange={(event) => setLocale(event.target.value)}>
        {LOCALES.map((code) => (
          <option key={code} value={code}>{localeLabel(code)}</option>
        ))}
      </SelectField>
      <Notice tone="error">{error}</Notice>
      {saved ? <Notice tone="ok">{t("Saved")}</Notice> : null}
      <Button type="submit" icon="check" disabled={pending}>
        {pending ? t("Saving…") : t("Save")}
      </Button>
    </form>
  );
}
