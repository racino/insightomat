"use client";

import { useEffect, useState } from "react";
import { api, Button, CopyButton, Notice, SelectField, TextField } from "@/components/ui";
import { formatDate, roleLabel } from "@/lib/labels";
import { cardClass } from "@/lib/styles";
import { useServerSync } from "@/components/sync";

const numberFormat = new Intl.NumberFormat("pl-PL");

const USAGE_FIELDS = [
  ["apiOperations", "Operacje API"],
  ["tokens", "Tokeny"],
  ["surveysSent", "Wysłane ankiety"],
  ["emailsSent", "Wysłane e-maile"],
];

const TYPE_LABEL = { folder: "Folder", survey: "Ankieta", dashboard: "Dashboard" };
const MODE_LABEL = { edit: "edycja", view: "podgląd" };
const REASON_LABEL = {
  owner: "właściciel",
  author: "autor",
  user: "udostępnione tej osobie",
  team: "cały zespół",
  viewer: "rola obserwatora",
};

function MemberAccess({ userId }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    api(`/api/team/members/${userId}`)
      .then((payload) => {
        if (!cancelled) setData(payload);
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  return (
    <div className="mt-3 space-y-4 rounded-xl border border-line bg-paper p-4" aria-live="polite">
      <Notice>{error}</Notice>
      {!data && !error ? <p className="text-sm text-muted">Wczytywanie…</p> : null}
      {data ? (
        <>
          <div>
            <h3 className="font-medium">Aktywność</h3>
            <p className="mt-1 text-sm text-muted">{roleLabel(data.member.role)}</p>
            <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted">Ostatnio w panelu</dt>
                <dd>{data.activity.lastSeenAt ? formatDate(data.activity.lastSeenAt) : "Brak odnotowanego wejścia"}</dd>
              </div>
              <div>
                <dt className="text-muted">Ostatnia wersja ankiety</dt>
                <dd>
                  {data.activity.lastEdit
                    ? `${data.activity.lastEdit.title} · ${formatDate(data.activity.lastEdit.at)}`
                    : "Brak zapisanej wersji"}
                </dd>
              </div>
            </dl>
            <p className="mt-4 text-sm font-medium">Zużycie, ostatnie 30 dni</p>
            <p className="mt-1 text-sm text-muted">
              Liczniki osobowe liczą się od wdrożenia tego widoku. Wcześniejsze dni są tylko w zużyciu zespołu.
            </p>
            <dl className="mt-3 grid gap-3 sm:grid-cols-4">
              {USAGE_FIELDS.map(([key, label]) => (
                <div key={key}>
                  <dt className="text-sm text-muted">{label}</dt>
                  <dd className="text-lg font-semibold tabular-nums">{numberFormat.format(data.activity.usage[key] || 0)}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-sm font-medium">Klucze API</p>
            {data.activity.apiKeys.length ? (
              <ul className="mt-2 divide-y divide-line text-sm">
                {data.activity.apiKeys.map((key) => (
                  <li key={`${key.prefix}:${key.name}:${key.lastUsedAt || ""}`} className="py-2">
                    <span className="font-medium">{key.name}</span>
                    <span className="text-muted">
                      {" "}
                      · {key.prefix}
                      {key.lastUsedAt ? ` · użyty ${formatDate(key.lastUsedAt)}` : " · nieużyty"}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-muted">Brak kluczy API.</p>
            )}
          </div>
          <div>
            <h3 className="font-medium">Dostęp</h3>
            {data.access.length ? (
              <ul className="mt-2 max-h-96 divide-y divide-line overflow-y-auto">
                {data.access.map((item) => (
                  <li
                    key={`${item.type}:${item.id}`}
                    className="flex items-center justify-between gap-3 py-2"
                    style={{ paddingLeft: item.depth * 16 }}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium">{item.name}</p>
                      <p className="text-xs text-muted">
                        {TYPE_LABEL[item.type] || item.type}
                        {REASON_LABEL[item.reason] ? ` · ${REASON_LABEL[item.reason]}` : ""}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm text-muted">{MODE_LABEL[item.mode] || item.mode}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-muted">Ta osoba nie ma dostępu do żadnego elementu.</p>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}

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
  const [openId, setOpenId] = useState("");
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
            <li key={member.id} className="py-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="font-medium">{member.name}</p>
                  <p className="text-sm text-muted">{member.email}</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {canManage ? (
                    <Button
                      variant="secondary"
                      icon="eye"
                      aria-expanded={openId === member.id}
                      onClick={() => setOpenId((current) => (current === member.id ? "" : member.id))}
                    >
                      Dostęp
                    </Button>
                  ) : null}
                  {canManage && member.role !== "owner" ? (
                    <>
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
                    </>
                  ) : (
                    <span className="text-sm text-muted">
                      {roleLabel(member.role)}
                      {member.id === currentUserId ? " · to Ty" : ""}
                    </span>
                  )}
                </div>
              </div>
              {canManage && openId === member.id ? <MemberAccess userId={member.id} /> : null}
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
                  <div className="flex flex-wrap gap-2">
                    {invite.activated ? null : (
                      <Button
                        variant="secondary"
                        icon="send"
                        disabled={pending}
                        onClick={() => run({ action: "invite", email: invite.email, role: invite.role })}
                      >
                        Zaproś ponownie
                      </Button>
                    )}
                    <CopyButton value={invite.url} label="Kopiuj link" />
                    <Button variant="danger" icon="undo" disabled={pending} onClick={() => run({ action: "revoke", inviteId: invite.id })}>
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
