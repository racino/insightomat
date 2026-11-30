"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createPortal } from "react-dom";
import { EmptyState, PageIntro, StatusBadge } from "@/components/brand";
import { DashboardCreate } from "@/components/DashboardCreate";
import { Icon } from "@/components/icons";
import { NewSurvey } from "@/components/NewSurvey";
import { Button, Notice, SelectField, TextField, api } from "@/components/ui";
import { formatDate } from "@/lib/labels";
import { readSurveyReturn } from "@/lib/surveyReturn";
import { cardClass, fieldClass } from "@/lib/styles";

const FILTERS = [
  { id: "all", label: "Wszystko" },
  { id: "survey", label: "Ankiety" },
  { id: "dashboard", label: "Dashboardy" },
];

function tileCount(count) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (count === 1) return "1 kafelek";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} kafelki`;
  return `${count} kafelków`;
}

function modeLabel(mode) {
  if (mode === "edit") return "edycja";
  if (mode === "view") return "podgląd";
  return "brak";
}

function personName(person) {
  return person.self ? "Ty" : person.name;
}

function foldName(value) {
  return String(value || "").toLocaleLowerCase("pl");
}

function compareItems(sort) {
  return (left, right) => {
    if (sort === "name") {
      const byName = left.name.localeCompare(right.name, "pl", { sensitivity: "base" });
      if (byName) return byName;
    } else if (sort === "order") {
      const byPosition = (left.position || 0) - (right.position || 0);
      if (byPosition) return byPosition;
    } else {
      const byDate = Date.parse(right.createdAt || 0) - Date.parse(left.createdAt || 0);
      if (byDate) return byDate;
    }
    return left.name.localeCompare(right.name, "pl", { sensitivity: "base" }) || left.id.localeCompare(right.id);
  };
}

function hrefFor(item, sections) {
  if (item.type === "folder") return `/ankiety?folder=${item.id}`;
  if (item.type === "dashboard") return `/dashboardy/${item.id}`;
  return sections?.[item.id] || `/ankiety/${item.id}`;
}

function rowWhere(event, item) {
  const rect = event.currentTarget.getBoundingClientRect();
  const ratio = rect.height ? (event.clientY - rect.top) / rect.height : 0.5;
  if (item.type === "folder" && ratio > 0.28 && ratio < 0.72) return "inside";
  return ratio < 0.5 ? "before" : "after";
}

function Dialog({ title, text, onClose, wide = false, children }) {
  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4" role="presentation" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`max-h-[min(40rem,calc(100dvh-2rem))] w-full overflow-y-auto rounded-2xl border border-line bg-card p-5 shadow-[0_16px_40px_rgba(20,33,43,0.12)] ${wide ? "max-w-2xl" : "max-w-lg"}`}
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold">{title}</h2>
            {text ? <p className="mt-1 text-sm text-muted">{text}</p> : null}
          </div>
          <Button variant="ghost" icon="x" aria-label="Zamknij" onClick={onClose}>
            Zamknij
          </Button>
        </div>
        <div className="mt-4">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

export function Library({ library, aiEnabled, teamId }) {
  const router = useRouter();
  const folderId = library.folder?.id || "";
  const [sections, setSections] = useState(null);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState("added");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [folderName, setFolderName] = useState("");
  const [renaming, setRenaming] = useState(null);
  const [shareId, setShareId] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [composer, setComposer] = useState("");
  const [over, setOver] = useState("");
  const drag = useRef(null);
  useEffect(() => {
    setSections(readSurveyReturn(teamId).sections);
  }, [teamId]);
  useEffect(() => {
    setQuery("");
  }, [folderId]);
  const needle = foldName(query.trim());
  const items = library.items
    .filter((item) => item.type === "folder" || filter === "all" || item.type === filter)
    .filter((item) => !needle || foldName(item.name).includes(needle))
    .sort(compareItems(sort));
  const current = library.breadcrumbs[library.breadcrumbs.length - 1];

  async function run(action) {
    setPending(true);
    setError("");
    try {
      await action();
      router.refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setPending(false);
    }
  }

  async function createFolderNow(event) {
    event.preventDefault();
    const name = folderName.trim();
    if (!name) return;
    await run(async () => {
      await api("/api/folders", { method: "POST", body: { name, ...(folderId ? { parentId: folderId } : {}) } });
      setFolderName("");
      setComposer("");
    });
  }

  async function renameFolder(event) {
    event.preventDefault();
    const name = renaming?.name?.trim();
    if (!renaming || !name) return;
    await run(async () => {
      await api(`/api/folders/${renaming.id}`, { method: "PATCH", body: { name } });
      setRenaming(null);
    });
  }

  async function removeFolder(item) {
    if (!window.confirm(`Usunąć pusty folder „${item.name}”?`)) return;
    await run(() => api(`/api/folders/${item.id}`, { method: "DELETE" }));
  }

  async function move(body) {
    setPending(true);
    setError("");
    try {
      const data = await api("/api/library/move", { method: "POST", body });
      if (data.needsConfirm) {
        setConfirm({ ...data, body });
        return;
      }
      setConfirm(null);
      router.refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setPending(false);
    }
  }

  function beginDrag(event, item) {
    drag.current = { type: item.type, id: item.id };
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", item.id);
  }

  function finishDrag() {
    drag.current = null;
    setOver("");
  }

  function dropOnCrumb(event, crumbId) {
    event.preventDefault();
    const source = drag.current;
    finishDrag();
    if (!source || (source.type === "folder" && source.id === crumbId)) return;
    move({ type: source.type, id: source.id, folderId: crumbId, beforeId: "" });
  }

  function dropOnRow(event, item) {
    event.preventDefault();
    event.stopPropagation();
    const source = drag.current;
    const where = rowWhere(event, item);
    finishDrag();
    if (!source || (source.type === item.type && source.id === item.id)) return;
    if (where !== "inside" && sort !== "order") return;
    if (where === "inside") {
      if (item.access !== "edit") {
        setError("Do tego folderu możesz tylko zaglądać.");
        return;
      }
      if (source.type === "folder" && source.id === item.id) return;
      move({ type: source.type, id: source.id, folderId: item.id, beforeId: "" });
      return;
    }
    const index = items.findIndex((row) => row.id === item.id);
    const beforeId = where === "before" ? item.id : items[index + 1]?.id || "";
    if (beforeId === source.id) return;
    move({ type: source.type, id: source.id, folderId, beforeId });
  }

  function markRow(event, item) {
    if (!drag.current) return;
    event.preventDefault();
    const where = rowWhere(event, item);
    if (where !== "inside" && sort !== "order") return;
    setOver(`${item.id}:${where}`);
  }

  return (
    <div className="space-y-6">
      <nav className="flex flex-wrap items-center gap-1 text-sm" aria-label="Ścieżka folderu">
        {library.breadcrumbs.map((crumb, index) => {
          const last = index === library.breadcrumbs.length - 1;
          const active = over === `crumb:${crumb.id}`;
          return (
            <span key={crumb.id || "root"} className="flex items-center gap-1">
              {index ? <Icon name="chevron-right" className="h-4 w-4 text-muted" /> : null}
              {last ? (
                <span className="font-medium">{crumb.name}</span>
              ) : (
                <Link
                  href={crumb.id ? `/ankiety?folder=${crumb.id}` : "/ankiety"}
                  className={`rounded-lg px-2 py-1 hover:bg-paper ${active ? "bg-accent-soft text-accent-dark" : ""}`}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setOver(`crumb:${crumb.id}`);
                  }}
                  onDragLeave={() => setOver((value) => (value === `crumb:${crumb.id}` ? "" : value))}
                  onDrop={(event) => dropOnCrumb(event, crumb.id)}
                >
                  {crumb.name}
                </Link>
              )}
            </span>
          );
        })}
      </nav>
      <PageIntro title={current?.name || "Biblioteka"} text={library.folder ? "Ankiety i dashboardy w tym folderze dziedziczą jego dostęp." : "Na wierzchu każda rzecz ma własne udziały."}>
        {library.canEdit ? (
          <>
            <Button icon="plus" onClick={() => { setError(""); setComposer("survey"); }}>Nowa ankieta</Button>
            <Button icon="plus" variant="secondary" onClick={() => { setError(""); setComposer("dashboard"); }}>Nowy dashboard</Button>
          </>
        ) : null}
        {library.folder && library.access !== "none" ? (
          <Button variant="secondary" icon="share" onClick={() => setShareId({ type: "folder", id: library.folder.id, name: library.folder.name })}>
            Udostępnij
          </Button>
        ) : null}
      </PageIntro>
      {error ? <Notice>{error}</Notice> : null}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
          {FILTERS.map((item) => (
            <Button
              key={item.id}
              icon={item.id === "survey" ? "surveys" : item.id === "dashboard" ? "dashboard" : "folder"}
              variant={filter === item.id ? "primary" : "secondary"}
              onClick={() => setFilter(item.id)}
            >
              {item.label}
            </Button>
          ))}
          <div className="w-full min-w-48 max-w-xs sm:w-64">
            <input
              type="search"
              value={query}
              placeholder="Szukaj po nazwie"
              aria-label="Szukaj po nazwie"
              className={fieldClass}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
          <div className="w-44">
            <select aria-label="Sortowanie" className={fieldClass} value={sort} onChange={(event) => setSort(event.target.value)}>
              <option value="added">Data dodania</option>
              <option value="name">Nazwa</option>
              <option value="order">Kolejność</option>
            </select>
          </div>
        </div>
        {library.canEdit ? (
          <Button icon="folder" variant="secondary" onClick={() => { setError(""); setComposer("folder"); }}>Nowy folder</Button>
        ) : null}
      </div>
      {items.length ? (
        <div className="space-y-3">
          {items.map((item) => {
            const where = over.startsWith(`${item.id}:`) ? over.slice(item.id.length + 1) : "";
            const renamingThis = renaming?.id === item.id;
            return (
              <div
                key={`${item.type}:${item.id}`}
                className={`${cardClass} flex items-center gap-3 hover:border-accent ${where === "inside" ? "border-accent bg-accent-soft" : ""} ${where === "before" ? "shadow-[inset_0_2px_0_0_#5d16cd]" : ""} ${where === "after" ? "shadow-[inset_0_-2px_0_0_#5d16cd]" : ""}`}
                onDragOver={(event) => markRow(event, item)}
                onDragLeave={() => setOver((value) => (value.startsWith(`${item.id}:`) ? "" : value))}
                onDrop={(event) => dropOnRow(event, item)}
              >
                {item.access === "edit" ? (
                  <button
                    type="button"
                    className="cursor-grab text-muted active:cursor-grabbing"
                    aria-label="Przenieś"
                    draggable
                    onDragStart={(event) => beginDrag(event, item)}
                    onDragEnd={finishDrag}
                  >
                    <Icon name="grip" />
                  </button>
                ) : (
                  <span className="w-6" />
                )}
                <Icon name={item.type === "folder" ? "folder" : item.type === "dashboard" ? "dashboard" : "surveys"} className="h-5 w-5" />
                <div className="min-w-0 flex-1">
                  {renamingThis ? (
                    <form className="flex flex-wrap items-center gap-2" onSubmit={renameFolder}>
                      <input
                        className="min-w-40 flex-1 rounded-lg border border-line bg-card px-3 py-2 text-sm"
                        value={renaming.name}
                        maxLength={80}
                        aria-label="Nazwa folderu"
                        onChange={(event) => setRenaming({ ...renaming, name: event.target.value })}
                      />
                      <Button icon="check" type="submit" disabled={pending || !renaming.name.trim()}>Zapisz</Button>
                      <Button variant="ghost" icon="x" type="button" onClick={() => setRenaming(null)}>Anuluj</Button>
                    </form>
                  ) : (
                    <Link href={hrefFor(item, sections)} className="block min-w-0 hover:text-accent-dark">
                      <span className="block truncate font-medium">{item.name}</span>
                      <span className="mt-1 block truncate text-sm text-muted">
                        {item.type === "folder" ? `Folder · ${formatDate(item.createdAt)}` : null}
                        {item.type === "survey" ? `${item.responses} odpowiedzi · ${formatDate(item.createdAt)}` : null}
                        {item.type === "dashboard" ? `${tileCount(item.widgets)}${item.description ? ` · ${item.description}` : ""} · ${formatDate(item.createdAt)}` : null}
                      </span>
                    </Link>
                  )}
                </div>
                {item.type === "survey" ? <StatusBadge status={item.status} /> : null}
                <Button variant="ghost" icon="share" aria-label={`Udostępnij ${item.name}`} onClick={() => setShareId({ type: item.type, id: item.id, name: item.name })} />
                {item.type === "folder" && item.access === "edit" ? (
                  <>
                    <Button variant="ghost" icon="pencil" aria-label="Zmień nazwę" onClick={() => setRenaming({ id: item.id, name: item.name })} />
                    <Button variant="ghost" icon="trash" aria-label="Usuń folder" onClick={() => removeFolder(item)} />
                  </>
                ) : null}
              </div>
            );
          })}
        </div>
      ) : (
        <EmptyState
          title={library.items.length ? "Nic nie pasuje" : "Nic tu nie ma"}
          text={library.items.length ? "Zmień szukaną nazwę albo filtr." : "Folder, ankieta albo dashboard pojawi się w tym miejscu."}
        />
      )}
      {composer === "survey" ? (
        <Dialog wide title="Nowa ankieta" onClose={() => setComposer("")}>
          <NewSurvey embedded aiEnabled={aiEnabled} folderId={folderId} />
        </Dialog>
      ) : null}
      {composer === "dashboard" ? (
        <Dialog title="Nowy dashboard" onClose={() => setComposer("")}>
          <DashboardCreate folderId={folderId} />
        </Dialog>
      ) : null}
      {composer === "folder" ? (
        <Dialog title="Nowy folder" onClose={() => { setComposer(""); setFolderName(""); }}>
          <form className="space-y-4" onSubmit={createFolderNow}>
            {error ? <Notice>{error}</Notice> : null}
            <TextField label="Nazwa" value={folderName} maxLength={80} placeholder="Nazwa folderu" onChange={(event) => setFolderName(event.target.value)} />
            <Button icon="folder" type="submit" disabled={pending || !folderName.trim()}>{pending ? "Zapisywanie…" : "Utwórz folder"}</Button>
          </form>
        </Dialog>
      ) : null}
      {confirm ? (
        <Dialog title="Zmienią się prawa" text={confirm.effect === "folder" ? `Po przeniesieniu obowiązują prawa folderu „${confirm.sourceName}”.` : "Po przeniesieniu wracają własne udziały tego elementu."} onClose={() => setConfirm(null)}>
          <ConfirmList title="Stracą dostęp" people={confirm.lost} />
          <ConfirmList title="Zyskają dostęp" people={confirm.gained} withMode />
          <ConfirmList title="Zmieni się tryb" people={confirm.changed} changed />
          <div className="mt-4 flex flex-wrap gap-2">
            <Button icon="check" disabled={pending} onClick={() => move({ ...confirm.body, confirm: true })}>Przenieś</Button>
            <Button variant="secondary" icon="x" onClick={() => setConfirm(null)}>Anuluj</Button>
          </div>
        </Dialog>
      ) : null}
      {shareId ? <ShareDialog key={`${shareId.type}:${shareId.id}`} target={shareId} onClose={() => setShareId(null)} /> : null}
    </div>
  );
}

function ConfirmList({ title, people, withMode = false, changed = false }) {
  if (!people?.length) return null;
  return (
    <p className="mt-3 text-sm">
      <span className="font-medium">{title}: </span>
      {people.map((person) => personName(person)).join(", ")}
      {withMode ? ` (${people.map((person) => modeLabel(person.after)).join(", ")})` : ""}
      {changed ? ` (${people.map((person) => `${modeLabel(person.before)} → ${modeLabel(person.after)}`).join(", ")})` : ""}
    </p>
  );
}

function ShareDialog({ target, onClose }) {
  const router = useRouter();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [teamMode, setTeamMode] = useState("");
  const [modes, setModes] = useState({});

  useEffect(() => {
    let active = true;
    setData(null);
    setError("");
    api(`/api/access?type=${target.type}&id=${target.id}`)
      .then((next) => {
        if (!active) return;
        setData(next);
        setTeamMode(next.teamMode || "");
        setModes(Object.fromEntries(next.members.map((member) => [member.id, member.mode || ""])));
      })
      .catch((err) => {
        if (active) setError(err.message);
      });
    return () => {
      active = false;
    };
  }, [target.type, target.id]);

  async function save(event) {
    event.preventDefault();
    if (!data?.canEdit) return;
    setPending(true);
    setError("");
    const grants = [];
    if (teamMode) grants.push({ subjectType: "team", mode: teamMode });
    for (const member of data.members) {
      if (member.role === "owner" || member.id === data.author?.id) continue;
      const mode = modes[member.id];
      if (mode) grants.push({ subjectType: "user", subjectId: member.id, mode: member.role === "viewer" ? "view" : mode });
    }
    try {
      await api("/api/access", { method: "PUT", body: { type: target.type, id: target.id, grants } });
      router.refresh();
      onClose();
    } catch (err) {
      setError(err.message);
      setPending(false);
    }
  }

  const authorMode = data?.author?.role === "viewer" ? "view" : "edit";
  return (
    <Dialog
      title={`Udostępnij „${target.name}”`}
      text={data?.inherited ? `Dostęp ustala folder „${data.source.name}”. Zapis zmienia całe to drzewo.` : "Te osoby widzą ten element, gdy leży na wierzchu."}
      onClose={onClose}
    >
      {error ? <Notice>{error}</Notice> : null}
      {!data && !error ? <p className="text-sm text-muted">Wczytywanie…</p> : null}
      {data ? (
        <form className="space-y-4" onSubmit={save}>
          {data.inherited && data.suspended ? (
            <p className="text-sm text-muted">Własne udziały tego elementu ({data.suspended}) wrócą po wyniesieniu na wierzch.</p>
          ) : null}
          <p className="text-sm text-muted">Właściciel zespołu zawsze ma edycję.</p>
          {data.author ? (
            <p className="text-sm"><span className="font-medium">{data.author.name}</span> · autor · {modeLabel(authorMode)}</p>
          ) : null}
          <SelectField label="Cały zespół" value={teamMode} disabled={!data.canEdit || pending} onChange={(event) => setTeamMode(event.target.value)}>
            <option value="">Brak</option>
            <option value="view">Podgląd</option>
            <option value="edit">Edycja</option>
          </SelectField>
          <p className="text-xs text-muted">Obserwatorzy zespołu i tak mają najwyżej podgląd.</p>
          <div className="space-y-3">
            {data.members.filter((member) => member.role !== "owner" && member.id !== data.author?.id).map((member) => (
              <SelectField
                key={member.id}
                label={`${member.name} · ${member.email}`}
                value={member.role === "viewer" && modes[member.id] === "edit" ? "view" : modes[member.id] || ""}
                disabled={!data.canEdit || pending}
                onChange={(event) => setModes({ ...modes, [member.id]: event.target.value })}
              >
                <option value="">Brak</option>
                <option value="view">Podgląd</option>
                {member.role === "viewer" ? null : <option value="edit">Edycja</option>}
              </SelectField>
            ))}
          </div>
          {data.canEdit ? <Button icon="check" type="submit" disabled={pending}>{pending ? "Zapisywanie…" : "Zapisz udziały"}</Button> : null}
        </form>
      ) : null}
    </Dialog>
  );
}
