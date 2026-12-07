"use client";

import { useEffect, useState } from "react";
import { useT } from "@/components/locale";
import { api, Button, CopyButton, Notice, SelectField, TextField } from "@/components/ui";
import { formatDate, roleLabel } from "@/lib/labels";
import { cardClass } from "@/lib/styles";
import { useServerSync } from "@/components/sync";

function MemberAccess({ userId }) {
  const { t, locale } = useT();
  const numberFormat = new Intl.NumberFormat(locale === "pl" ? "pl-PL" : "en-GB");
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  const usageFields = [
    ["apiOperations", t("API operations")],
    ["tokens", t("Tokens")],
    ["surveysSent", t("Surveys sent")],
    ["emailsSent", t("Emails sent")],
  ];

  const typeLabel = (type) => {
    if (type === "folder") return t("Folder");
    if (type === "survey") return t("Survey");
    if (type === "dashboard") return t("Dashboard");
    return type;
  };

  const reasonLabel = (reason) => {
    if (reason === "owner") return t("team owner");
    if (reason === "author") return t("author");
    if (reason === "user") return t("shared with this person");
    if (reason === "team") return t("whole team");
    if (reason === "viewer") return t("viewer role");
    return "";
  };

  const modeLabel = (mode) => {
    if (mode === "edit") return t("Edit access");
    if (mode === "view") return t("View access");
    return t("No access mode");
  };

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
      {!data && !error ? <p className="text-sm text-muted">{t("Loading…")}</p> : null}
      {data ? (
        <>
          <div>
            <h3 className="font-medium">{t("Activity")}</h3>
            <p className="mt-1 text-sm text-muted">{roleLabel(data.member.role, locale)}</p>
            <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-muted">{t("Last edit in panel")}</dt>
                <dd>{data.activity.lastSeenAt ? formatDate(data.activity.lastSeenAt, locale) : t("No logged visit")}</dd>
              </div>
              <div>
                <dt className="text-muted">{t("Last survey version")}</dt>
                <dd>
                  {data.activity.lastEdit
                    ? `${data.activity.lastEdit.title} · ${formatDate(data.activity.lastEdit.at, locale)}`
                    : t("No saved version")}
                </dd>
              </div>
            </dl>
            <p className="mt-4 text-sm font-medium">{t("Usage, last 30 days")}</p>
            <p className="mt-1 text-sm text-muted">
              {t("Personal counters start from when this view shipped. Earlier days appear only in team usage.")}
            </p>
            <dl className="mt-3 grid gap-3 sm:grid-cols-4">
              {usageFields.map(([key, label]) => (
                <div key={key}>
                  <dt className="text-sm text-muted">{label}</dt>
                  <dd className="text-lg font-semibold tabular-nums">{numberFormat.format(data.activity.usage[key] || 0)}</dd>
                </div>
              ))}
            </dl>
            <p className="mt-4 text-sm font-medium">{t("API keys")}</p>
            {data.activity.apiKeys.length ? (
              <ul className="mt-2 divide-y divide-line text-sm">
                {data.activity.apiKeys.map((key) => (
                  <li key={`${key.prefix}:${key.name}:${key.lastUsedAt || ""}`} className="py-2">
                    <span className="font-medium">{key.name}</span>
                    <span className="text-muted">
                      {" "}
                      · {key.prefix}
                      {key.lastUsedAt ? ` · ${t("used {date}", { date: formatDate(key.lastUsedAt, locale) })}` : ` · ${t("unused")}`}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-muted">{t("No API keys.")}</p>
            )}
          </div>
          <div>
            <h3 className="font-medium">{t("Access")}</h3>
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
                        {typeLabel(item.type)}
                        {reasonLabel(item.reason) ? ` · ${reasonLabel(item.reason)}` : ""}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm text-muted">{modeLabel(item.mode) || item.mode}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-sm text-muted">{t("This person has no access to any item.")}</p>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}

export function AcceptInvite({ token }) {
  const { t } = useT();
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  async function accept() {
    setPending(true);
    setError("");
    try {
      await api("/api/invites/accept", { method: "POST", body: { token } });
      window.location.href = "/surveys";
    } catch (err) {
      setError(err.message);
      setPending(false);
    }
  }

  return (
    <div className="space-y-3">
      <Notice>{error}</Notice>
      <Button icon="check" onClick={accept} disabled={pending}>
        {pending ? t("Joining…") : t("Join the team")}
      </Button>
    </div>
  );
}

export function TeamPanel({ team, members, invites, canManage, currentUserId }) {
  const { t, locale } = useT();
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
        <h2 className="text-lg font-semibold">{t("Team")}</h2>
        {canManage ? (
          <form
            className="mt-4 flex flex-wrap items-end gap-3"
            onSubmit={(event) => {
              event.preventDefault();
              run({ action: "rename", name });
            }}
          >
            <div className="min-w-64 flex-1">
              <TextField label={t("Name")} value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required />
            </div>
            <Button type="submit" icon="check" disabled={pending}>
              {t("Save team name")}
            </Button>
          </form>
        ) : (
          <p className="mt-2 text-sm text-muted">{team.name}</p>
        )}
      </section>

      <section className={cardClass}>
        <h2 className="text-lg font-semibold">{t("Members")}</h2>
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
                      {t("Access")}
                    </Button>
                  ) : null}
                  {canManage && member.role !== "owner" ? (
                    <>
                      <select
                        className="rounded-lg border border-line bg-card px-2 py-2 text-sm"
                        value={member.role}
                        onChange={(event) => run({ action: "role", userId: member.id, role: event.target.value })}
                      >
                        <option value="editor">{t("Editor")}</option>
                        <option value="viewer">{t("Viewer")}</option>
                      </select>
                      <Button
                        variant="danger"
                        icon="trash"
                        onClick={() => {
                          if (window.confirm(t("Remove {name} from the team?", { name: member.name }))) {
                            run({ action: "remove", userId: member.id });
                          }
                        }}
                      >
                        {t("Delete")}
                      </Button>
                    </>
                  ) : (
                    <span className="text-sm text-muted">
                      {roleLabel(member.role, locale)}
                      {member.id === currentUserId ? t("· that's you") : ""}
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
          <h2 className="text-lg font-semibold">{t("Invitations")}</h2>
          <form
            className="mt-4 grid gap-3 sm:grid-cols-[1fr_180px_auto] sm:items-end"
            onSubmit={(event) => {
              event.preventDefault();
              run({ action: "invite", email, role });
            }}
          >
            <TextField label={t("Email")} type="email" required value={email} onChange={(event) => setEmail(event.target.value)} />
            <SelectField label={t("Role")} value={role} onChange={(event) => setRole(event.target.value)}>
              <option value="editor">{t("Editor")}</option>
              <option value="viewer">{t("Viewer")}</option>
            </SelectField>
            <Button type="submit" icon="send" disabled={pending}>
              {t("Invite")}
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
                    <p className="text-sm text-muted">{roleLabel(invite.role, locale)} · {t("Pending")}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {invite.activated ? null : (
                      <Button
                        variant="secondary"
                        icon="send"
                        disabled={pending}
                        onClick={() => run({ action: "invite", email: invite.email, role: invite.role })}
                      >
                        {t("Invite again")}
                      </Button>
                    )}
                    <CopyButton value={invite.url} label={t("Copy link")} />
                    <Button variant="danger" icon="undo" disabled={pending} onClick={() => run({ action: "revoke", inviteId: invite.id })}>
                      {t("Revoke")}
                    </Button>
                  </div>
                </li>
              ))
            ) : (
              <li className="py-3 text-sm text-muted">{t("No pending invitations.")}</li>
            )}
          </ul>
        </section>
      ) : null}
    </div>
  );
}