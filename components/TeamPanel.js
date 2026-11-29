"use client";

import { useState } from "react";
import { api, Button, CopyButton, Notice, SelectField, TextField } from "@/components/ui";
import { roleLabel } from "@/lib/labels";
import { cardClass } from "@/lib/styles";
import { useServerSync } from "@/components/sync";

export function AcceptInvite({ token }) {
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function accept() {
    setPending(true);
    setError("");
    try {
      await api("/api/invites/accept", { method: "POST", body: { token } });
      window.location.href = "/";
    } catch (err) {
      setError(err.message);
      setPending(false);
    }
  }

  return (
    <div className="space-y-3">
      <Notice>{error}</Notice>
      <Button icon="check" onClick={accept} disabled={pending}>
        {pending ? "Dołączanie…" : "Dołącz do zespołu"}
      </Button>
    </div>
  );
}

export function TeamPanel({ team, members, invites, canManage, currentUserId }) {
  const [name, setName] = useState(team.name);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState("editor");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [link, setLink] = useState("");
  const [pending, setPending] = useState(false);
  useServerSync(team.name, () => setName(team.name));

  async function run(body) {
    setPending(true);
    setError("");
    setMessage("");
    setLink("");
    try {
      const data = await api("/api/team", { method: "POST", body });
      if (data.warning) setError(data.warning);
      if (data.link) setLink(data.link);
      if (data.message) setMessage(data.message);
      if (body.action === "invite" && data.warning) {
        setPending(false);
        return;
      }
      window.location.reload();
    } catch (err) {
      setError(err.message);
      setPending(false);
    }
  }

  return (
    <div className="space-y-6">
      <section className={cardClass}>
        <h2 className="text-lg font-semibold">Zespół</h2>
        {canManage ? (
          <form
            className="mt-4 flex flex-wrap items-end gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              run({ action: "rename", name });
            }}
          >
            <div className="min-w-64 flex-1">
              <TextField label="Nazwa" value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required />
            </div>
            <Button type="submit" icon="check" disabled={pending}>
              Zapisz nazwę
            </Button>
          </form>
        ) : (
          <p className="mt-2 text-sm text-muted">{team.name}</p>
        )}
      </section>

      <section className={cardClass}>
        <h2 className="text-lg font-semibold">Osoby</h2>
        <ul className="mt-4 divide-y divide-line">
          {members.map((member) => (
            <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div>
                <p className="font-medium">{member.name}</p>
                <p className="text-sm text-muted">{member.email}</p>
              </div>
              {canManage && member.role !== "owner" ? (
                <div className="flex items-center gap-2">
                  <select
                    className="rounded-lg border border-line bg-card px-2 py-2 text-sm"
                    value={member.role}
                    onChange={(event) => run({ action: "role", userId: member.id, role: event.target.value })}
                  >
                    <option value="editor">Edytor</option>
                    <option value="viewer">Obserwator</option>
                  </select>
                  <Button
                    variant="danger"
                    icon="trash"
                    onClick={() => {
                      if (window.confirm(`Usunąć ${member.name} z zespołu?`)) run({ action: "remove", userId: member.id });
                    }}
                  >
                    Usuń
                  </Button>
                </div>
              ) : (
                <span className="text-sm text-muted">
                  {roleLabel(member.role)}
                  {member.id === currentUserId ? " · to Ty" : ""}
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>

      {canManage ? (
        <section className={cardClass}>
          <h2 className="text-lg font-semibold">Zaproszenia</h2>
          <form
            className="mt-4 grid gap-3 sm:grid-cols-[1fr_180px_auto] sm:items-end"
            onSubmit={(event) => {
              event.preventDefault();
              run({ action: "invite", email, role });
            }}
          >
            <TextField label="E-mail" type="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
            <SelectField label="Rola" value={role} onChange={(event) => setRole(event.target.value)}>
              <option value="editor">Edytor</option>
              <option value="viewer">Obserwator</option>
            </SelectField>
            <Button type="submit" icon="send" disabled={pending}>
              Zaproś
            </Button>
          </form>
          <div className="mt-3 space-y-2">
            <Notice>{error}</Notice>
            {message ? <Notice tone="ok">{message}</Notice> : null}
            {link ? (
              <div className="flex flex-wrap items-center gap-2">
                <code className="min-w-0 flex-1 truncate rounded-lg bg-paper px-3 py-2 text-xs">{link}</code>
                <CopyButton value={link} />
              </div>
            ) : null}
          </div>
          <ul className="mt-4 divide-y divide-line">
            {invites.length ? (
              invites.map((invite) => (
                <li key={invite.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div>
                    <p className="font-medium">{invite.email}</p>
                    <p className="text-sm text-muted">{roleLabel(invite.role)} · oczekuje</p>
                  </div>
                  <div className="flex gap-2">
                    <CopyButton value={invite.url} label="Kopiuj link" />
                    <Button variant="danger" icon="undo" onClick={() => run({ action: "revoke", inviteId: invite.id })}>
                      Cofnij
                    </Button>
                  </div>
                </li>
              ))
            ) : (
              <li className="py-3 text-sm text-muted">Nie ma oczekujących zaproszeń.</li>
            )}
          </ul>
        </section>
      ) : null}
    </div>
  );
}
