"use client";

import { useState } from "react";
import { useT } from "@/components/locale";
import { TopicEditor } from "@/components/TopicEditor";
import { useServerSync } from "@/components/sync";
import { api, Button, Notice, TextField } from "@/components/ui";
import { cardClass } from "@/lib/styles";

function sortLists(lists) {
  return [...lists].sort((left, right) => left.name.localeCompare(right.name, "pl"));
}

function ListCard({ list, canManage, pending, onSave, onDelete, t }) {
  const [name, setName] = useState(list.name);
  const [topics, setTopics] = useState(list.topics || []);
  useServerSync(JSON.stringify(list), () => {
    setName(list.name);
    setTopics(list.topics || []);
  });
  const busy = pending === list.id;
  return (
    <form
      className={`${cardClass} space-y-3`}
      onSubmit={(event) => {
        event.preventDefault();
        onSave(list.id, { name, topics });
      }}
    >
      <TextField label={t("Name")} maxLength={80} disabled={!canManage || busy} value={name} onChange={(event) => setName(event.target.value)} />
      <TopicEditor topics={topics} disabled={!canManage || busy} onChange={setTopics} />
      {canManage ? (
        <div className="flex flex-wrap gap-2">
          <Button icon="check" type="submit" disabled={busy || pending !== "" || !name.trim()}>
            {busy ? t("Saving…") : t("Save")}
          </Button>
          <Button
            variant="danger"
            icon="trash"
            type="button"
            disabled={pending !== ""}
            onClick={() => {
              if (window.confirm(t('Delete list "{name}"?', { name: list.name }))) onDelete(list.id);
            }}
          >
            {t("Delete")}
          </Button>
        </div>
      ) : null}
    </form>
  );
}

export function TopicListsPanel({ canManage, lists }) {
  const { t } = useT();
  const [items, setItems] = useState(lists);
  const [draftName, setDraftName] = useState("");
  const [draftTopics, setDraftTopics] = useState([]);
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");
  useServerSync(JSON.stringify(lists), () => setItems(lists));

  async function create(event) {
    event.preventDefault();
    setPending("create");
    setError("");
    try {
      const data = await api("/api/settings/topic-lists", { method: "POST", body: { name: draftName, topics: draftTopics } });
      setItems((current) => sortLists([...current.filter((item) => item.id !== data.list.id), data.list]));
      setDraftName("");
      setDraftTopics([]);
    } catch (err) {
      setError(err.message);
    } finally {
      setPending("");
    }
  }

  async function save(id, body) {
    setPending(id);
    setError("");
    try {
      const data = await api(`/api/settings/topic-lists/${id}`, { method: "PATCH", body });
      setItems((current) => sortLists(current.map((item) => (item.id === id ? data.list : item))));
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
      await api(`/api/settings/topic-lists/${id}`, { method: "DELETE" });
      setItems((current) => current.filter((item) => item.id !== id));
    } catch (err) {
      setError(err.message);
    } finally {
      setPending("");
    }
  }

  return (
    <div className="space-y-4">
      <Notice>{error}</Notice>
      {items.length ? items.map((list) => (
        <ListCard key={list.id} list={list} canManage={canManage} pending={pending} onSave={save} onDelete={remove} t={t} />
      )) : <p className="text-sm text-muted">{t("No lists yet. A new list will be available in audio, video, and AI follow-up questions.")}</p>}
      {canManage ? (
        <form className={`${cardClass} space-y-3`} onSubmit={create}>
          <h2 className="text-lg font-semibold">{t("New list")}</h2>
          <TextField label={t("Name")} maxLength={80} disabled={pending !== ""} value={draftName} onChange={(event) => setDraftName(event.target.value)} />
          <TopicEditor topics={draftTopics} disabled={pending !== ""} onChange={setDraftTopics} />
          <p className="text-xs text-muted">{t("Map to results as a sentiment chart, for example customer service: 0.9.")}</p>
          <Button icon="plus" type="submit" disabled={pending !== "" || !draftName.trim()}>
            {pending === "create" ? t("Saving…") : t("Add list")}
          </Button>
        </form>
      ) : null}
    </div>
  );
}