"use client";

import { useState } from "react";
import { useT } from "@/components/locale";
import { api, Button, CopyButton, Notice, TextField } from "@/components/ui";
import { formatDate } from "@/lib/labels";
import { cardClass } from "@/lib/styles";
import { useServerSync } from "@/components/sync";

export function ApiKeys({ canManage, keys }) {
  const { t, locale } = useT();
  const [items, setItems] = useState(keys);
  const [name, setName] = useState("");
  const [fresh, setFresh] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");
  useServerSync(JSON.stringify(keys), () => setItems(keys));

  async function create(event) {
    event.preventDefault();
    setPending("create");
    setError("");
    setFresh("");
    try {
      const data = await api("/api/keys", { method: "POST", body: { name } });
      const { key, ...item } = data;
      setItems((current) => [item, ...current.filter((entry) => entry.id !== item.id)]);
      setFresh(key || "");
      setName("");
    } catch (err) {
      setError(err.message);
    } finally {
      setPending("");
    }
  }

  async function remove(id) {
    setPending(id);
    setError("");
    try {
      await api(`/api/keys/${id}`, { method: "DELETE" });
      setItems((current) => current.filter((item) => item.id !== id));
    } catch (err) {
      setError(err.message);
    } finally {
      setPending("");
    }
  }

  if (!canManage) {
    return (
      <section className={cardClass}>
        <h2 className="text-lg font-semibold">{t("API keys")}</h2>
        <p className="mt-2 text-sm text-muted">{t("API keys are created by the team owner.")}</p>
      </section>
    );
  }

  return (
    <section className={cardClass}>
      <h2 className="text-lg font-semibold">{t("API keys")}</h2>
      <p className="mt-1 text-sm text-muted">
        {t("A key opens the public API and MCP server. It has the role of whoever created it. The secret is shown only once.")}
      </p>
      <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={create}>
        <div className="min-w-64 flex-1">
          <TextField label={t("Name")} value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required />
        </div>
        <Button type="submit" icon="plus" disabled={Boolean(pending)}>
          {pending === "create" ? t("Creating…") : t("Create API key")}
        </Button>
      </form>
      <div className="mt-3 space-y-2">
        <Notice tone="error">{error}</Notice>
        {fresh ? (
          <div className="space-y-2">
            <Notice tone="ok">{t("Save key now. Later only the prefix is shown.")}</Notice>
            <div className="flex flex-wrap items-center gap-2">
              <code className="min-w-0 flex-1 truncate rounded-lg bg-paper px-3 py-2 text-xs">{fresh}</code>
              <CopyButton value={fresh} />
            </div>
          </div>
        ) : null}
      </div>
      <ul className="mt-4 divide-y divide-line">
        {items.length ? (
          items.map((item) => (
            <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="font-medium">{item.name}</p>
                <p className="text-sm text-muted">
                  {item.prefix}… · {formatDate(item.createdAt, locale)}
                  {item.lastUsedAt ? ` · ${t("used {date}", { date: formatDate(item.lastUsedAt, locale) })}` : ""}
                </p>
              </div>
              <Button
                variant="danger"
                icon="trash"
                disabled={Boolean(pending)}
                onClick={() => {
                  if (window.confirm(t('Delete API key "{name}"?', { name: item.name }))) remove(item.id);
                }}
              >
                {pending === item.id ? t("Removing…") : t("Delete")}
              </Button>
            </li>
          ))
        ) : (
          <li className="py-3 text-sm text-muted">{t("No API keys.")}</li>
        )}
      </ul>
    </section>
  );
}