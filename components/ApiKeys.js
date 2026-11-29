"use client";

import { useState } from "react";
import { api, Button, CopyButton, Notice, TextField } from "@/components/ui";
import { formatDate } from "@/lib/labels";
import { cardClass } from "@/lib/styles";
import { useServerSync } from "@/components/sync";

export function ApiKeys({ canManage, keys }) {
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
        <h2 className="text-lg font-semibold">Klucze API</h2>
        <p className="mt-2 text-sm text-muted">Klucze API tworzy właściciel zespołu.</p>
      </section>
    );
  }

  return (
    <section className={cardClass}>
      <h2 className="text-lg font-semibold">Klucze API</h2>
      <p className="mt-1 text-sm text-muted">
        Klucz otwiera publiczne API i serwer MCP. Ma rolę osoby, która go utworzyła. Sekret widać tylko raz.
      </p>
      <form className="mt-4 flex flex-wrap items-end gap-3" onSubmit={create}>
        <div className="min-w-64 flex-1">
          <TextField label="Nazwa" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required />
        </div>
        <Button type="submit" icon="plus" disabled={Boolean(pending)}>
          {pending === "create" ? "Tworzenie…" : "Utwórz klucz"}
        </Button>
      </form>
      <div className="mt-3 space-y-2">
        <Notice tone="error">{error}</Notice>
        {fresh ? (
          <div className="space-y-2">
            <Notice tone="ok">Zapisz klucz teraz. Później będzie widać tylko początek.</Notice>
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
                  {item.prefix}… · {formatDate(item.createdAt)}
                  {item.lastUsedAt ? ` · użyty ${formatDate(item.lastUsedAt)}` : ""}
                </p>
              </div>
              <Button
                variant="danger"
                icon="trash"
                disabled={Boolean(pending)}
                onClick={() => {
                  if (window.confirm(`Usunąć klucz „${item.name}”?`)) remove(item.id);
                }}
              >
                {pending === item.id ? "Usuwanie…" : "Usuń"}
              </Button>
            </li>
          ))
        ) : (
          <li className="py-3 text-sm text-muted">Nie ma jeszcze kluczy.</li>
        )}
      </ul>
    </section>
  );
}
