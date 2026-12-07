"use client";

import { useState } from "react";
import { useT } from "@/components/locale";
import { Button, Notice, TextField, api } from "@/components/ui";

export function DashboardCreate({ folderId = "" }) {
  const { t } = useT();
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function create(event) {
    event.preventDefault();
    const title = name.trim();
    if (!title || pending) return;
    setPending(true);
    setError("");
    try {
      const data = await api("/api/dashboards", { method: "POST", body: folderId ? { name: title, folderId } : { name: title } });
      window.location.href = `/dashboards/${data.dashboard.id}`;
    } catch (err) {
      setError(err.message);
      setPending(false);
    }
  }

  return (
    <form className="space-y-3" onSubmit={create}>
      {error ? <Notice>{error}</Notice> : null}
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-64 flex-1">
          <TextField label={t("Name")} value={name} onChange={(event) => setName(event.target.value)} placeholder={t("Example: Branches and sentiment")} />
        </div>
        <Button icon="plus" type="submit" disabled={pending || !name.trim()}>{pending ? t("Creating…") : t("New dashboard")}</Button>
      </div>
    </form>
  );
}