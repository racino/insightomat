"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { EmptyState, PageIntro, linkButton } from "@/components/brand";
import { DashboardBuilder } from "@/components/DashboardBuilder";
import { DashboardChart } from "@/components/DashboardChart";
import { Icon } from "@/components/icons";
import { Button, Notice, TextArea, TextField, api } from "@/components/ui";
import { buttonClass, cardClass } from "@/lib/styles";

const PRESETS = [
  { id: "30d", label: "30 dni" },
  { id: "90d", label: "90 dni" },
  { id: "12m", label: "12 miesięcy" },
  { id: "all", label: "Całość" },
  { id: "custom", label: "Zakres" },
];

const SPANS = {
  sm: "md:col-span-6 xl:col-span-4",
  md: "md:col-span-6 xl:col-span-6",
  lg: "md:col-span-12",
};

function storedRange(range) {
  return { preset: range?.preset || "30d", from: range?.from || "", to: range?.to || "" };
}

function sameRange(left, right) {
  return storedRange(left).preset === storedRange(right).preset && storedRange(left).from === storedRange(right).from && storedRange(left).to === storedRange(right).to;
}

function definition(widget) {
  return { id: widget.id || "", title: widget.title, size: widget.size, viz: widget.viz, query: widget.query };
}

export function DashboardView({ dashboard, widgets, properties, canWrite, truncated, limit, viewRange, editing = "" }) {
  const router = useRouter();
  const [items, setItems] = useState(widgets);
  const [range, setRange] = useState(storedRange(dashboard.range));
  const [name, setName] = useState(dashboard.name);
  const [description, setDescription] = useState(dashboard.description || "");
  const [renaming, setRenaming] = useState(false);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [loading, setLoading] = useState(false);
  const [label, setLabel] = useState(viewRange?.label || "");
  const editingWidget = editing && editing !== "nowy" ? items.find((item) => item.id === editing) : null;
  const showBuilder = canWrite && (editing === "nowy" || Boolean(editingWidget) || (editing && editing !== "nowy" && !editingWidget));

  useEffect(() => {
    setItems(widgets);
    setRange(storedRange(dashboard.range));
    setName(dashboard.name);
    setDescription(dashboard.description || "");
    setLabel(viewRange?.label || "");
  }, [dashboard.updatedAt, dashboard.name, dashboard.description, widgets, dashboard.range, viewRange?.label]);

  async function applyRange(next) {
    setRange(next);
    if (next.preset === "custom" && (!/^\d{4}-\d{2}-\d{2}$/.test(next.from || "") || !/^\d{4}-\d{2}-\d{2}$/.test(next.to || "") || next.from > next.to)) return;
    setLoading(true);
    setError("");
    try {
      const data = await api("/api/dashboards/query", { method: "POST", body: { range: next, widgets: items.map(definition) } });
      setItems(data.widgets || []);
      if (data.range?.label) setLabel(data.range.label);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  async function save(body, closeBuilder = false) {
    setPending(true);
    setError("");
    try {
      await api(`/api/dashboards/${dashboard.id}`, { method: "PATCH", body });
      if (closeBuilder) router.replace(`/dashboardy/${dashboard.id}`);
      router.refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setPending(false);
    }
  }

  async function removeDashboard() {
    if (!window.confirm(`Usunąć dashboard „${dashboard.name}”?`)) return;
    setPending(true);
    try {
      await api(`/api/dashboards/${dashboard.id}`, { method: "DELETE" });
      window.location.href = "/ankiety";
    } catch (err) {
      setError(err.message);
      setPending(false);
    }
  }

  function move(index, direction) {
    const next = [...items];
    const target = index + direction;
    if (target < 0 || target >= next.length) return;
    const [item] = next.splice(index, 1);
    next.splice(target, 0, item);
    setItems(next);
    save({ widgets: next.map(definition) });
  }

  function removeWidget(widget) {
    if (!window.confirm(`Usunąć kafelek „${widget.title}”?`)) return;
    save({ widgets: items.filter((item) => item.id !== widget.id).map(definition) });
  }

  return (
    <div className="space-y-6">
      <PageIntro title={dashboard.name} text={description || "Dashboard zespołu"}>
        <Link className={linkButton("secondary")} href="/ankiety">
          <Icon name="arrow-left" />
          Biblioteka
        </Link>
        {canWrite && !showBuilder ? (
          <Link className={linkButton()} href={`/dashboardy/${dashboard.id}?widget=nowy`}>
            <Icon name="plus" />
            Dodaj kafelek
          </Link>
        ) : null}
      </PageIntro>
      {canWrite ? (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" icon="pencil" onClick={() => setRenaming((value) => !value)}>Nazwa</Button>
          <Button variant="danger" icon="trash" disabled={pending} onClick={removeDashboard}>Usuń dashboard</Button>
        </div>
      ) : null}
      {renaming ? (
        <form
          className={`${cardClass} space-y-3`}
          onSubmit={(event) => {
            event.preventDefault();
            save({ name, description });
            setRenaming(false);
          }}
        >
          <TextField label="Nazwa" value={name} onChange={(event) => setName(event.target.value)} />
          <TextArea label="Opis" rows={2} value={description} onChange={(event) => setDescription(event.target.value)} />
          <Button icon="check" disabled={pending || !name.trim()}>{pending ? "Zapisywanie…" : "Zapisz nazwę"}</Button>
        </form>
      ) : null}
      {error ? <Notice>{error}</Notice> : null}
      {truncated ? <Notice tone="info">Liczby obejmują najnowsze {new Intl.NumberFormat("pl-PL").format(limit || 20000)} odpowiedzi w wybranym zakresie.</Notice> : null}
      <div className="flex flex-wrap items-end gap-2">
        {PRESETS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={buttonClass(range.preset === item.id ? "primary" : "secondary")}
            onClick={() => {
              if (item.id === "custom") {
                applyRange({ preset: "custom", from: range.from || viewRange?.start || "", to: range.to || viewRange?.end || "" });
                return;
              }
              applyRange({ preset: item.id, from: "", to: "" });
            }}
          >
            <Icon name={item.id === "custom" ? "filter" : "history"} />
            {item.label}
          </button>
        ))}
        {range.preset === "custom" ? (
          <>
            <label className="text-sm">
              <span className="mb-1 block text-muted">Od</span>
              <input className="rounded-lg border border-line bg-card px-3 py-2" type="date" value={range.from} onChange={(event) => applyRange({ ...range, preset: "custom", from: event.target.value })} />
            </label>
            <label className="text-sm">
              <span className="mb-1 block text-muted">Do</span>
              <input className="rounded-lg border border-line bg-card px-3 py-2" type="date" value={range.to} onChange={(event) => applyRange({ ...range, preset: "custom", to: event.target.value })} />
            </label>
          </>
        ) : null}
        {canWrite && !sameRange(range, dashboard.range) ? (
          <Button icon="check" disabled={pending} onClick={() => save({ range })}>{pending ? "Zapisywanie…" : "Zapisz zakres"}</Button>
        ) : null}
        {loading ? <span className="pb-2 text-sm text-muted">Liczenie…</span> : null}
        {label ? <span className="pb-2 text-sm text-muted">{label}</span> : null}
      </div>
      {showBuilder ? (
        editing && editing !== "nowy" && !editingWidget ? (
          <Notice>Nie ma takiego kafelka.</Notice>
        ) : (
          <DashboardBuilder
            properties={properties}
            range={range}
            widget={editingWidget}
            pending={pending}
            onCancel={() => router.push(`/dashboardy/${dashboard.id}`)}
            onSave={(widget) => {
              const next = editingWidget ? items.map((item) => item.id === editingWidget.id ? { ...item, ...widget, id: editingWidget.id } : item) : [...items, { ...widget, id: "" }];
              save({ widgets: next.map(definition) }, true);
            }}
          />
        )
      ) : items.length ? (
        <div className={`grid grid-cols-1 gap-4 md:grid-cols-12 ${loading ? "opacity-70" : ""}`}>
          {items.map((widget, index) => (
            <article key={widget.id || index} className={`${cardClass} ${SPANS[widget.size] || SPANS.md} flex min-w-0 flex-col`}>
              <header className="mb-3 flex items-start justify-between gap-2">
                <h2 className="font-medium">{widget.title}</h2>
                {canWrite ? (
                  <div className="flex shrink-0">
                    <button type="button" className={buttonClass("ghost", "px-2")} aria-label="Przesuń wcześniej" onClick={() => move(index, -1)} disabled={index === 0 || pending}>
                      <Icon name="arrow-up" />
                    </button>
                    <button type="button" className={buttonClass("ghost", "px-2")} aria-label="Przesuń później" onClick={() => move(index, 1)} disabled={index === items.length - 1 || pending}>
                      <Icon name="arrow-down" />
                    </button>
                    <Link className={buttonClass("ghost", "px-2")} href={`/dashboardy/${dashboard.id}?widget=${widget.id}`} aria-label="Edytuj">
                      <Icon name="pencil" />
                    </Link>
                    <button type="button" className={buttonClass("ghost", "px-2")} aria-label="Usuń" onClick={() => removeWidget(widget)}>
                      <Icon name="trash" />
                    </button>
                  </div>
                ) : null}
              </header>
              <DashboardChart viz={widget.viz} result={widget.result} />
            </article>
          ))}
        </div>
      ) : (
        <EmptyState
          title="Dashboard jest pusty"
          text={canWrite ? "Dodaj kafelek i wybierz miarę, przecięcie oraz sposób prezentacji." : "Nie ma jeszcze kafelków do pokazania."}
        >
          {canWrite ? (
            <Link className={linkButton()} href={`/dashboardy/${dashboard.id}?widget=nowy`}>
              <Icon name="plus" />
              Dodaj kafelek
            </Link>
          ) : null}
        </EmptyState>
      )}
    </div>
  );
}
