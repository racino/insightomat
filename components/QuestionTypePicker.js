"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/icons";
import { QuestionTypeIcon } from "@/components/QuestionTypeIcon";
import { useT } from "@/components/locale";
import { Button } from "@/components/ui";
import { QUESTION_TYPES, typeLabel } from "@/lib/labels";

function revealOption(node) {
  const panel = node?.closest("[role=listbox]");
  if (!node || !panel) return;
  const nodeRect = node.getBoundingClientRect();
  const panelRect = panel.getBoundingClientRect();
  if (nodeRect.top < panelRect.top) panel.scrollTop -= panelRect.top - nodeRect.top;
  else if (nodeRect.bottom > panelRect.bottom) panel.scrollTop += nodeRect.bottom - panelRect.bottom;
}

function columnCount(grid) {
  if (!grid) return 1;
  const template = getComputedStyle(grid).gridTemplateColumns;
  const count = template.split(" ").filter(Boolean).length;
  return count || 1;
}

function sameBox(current, next) {
  if (!current || !next) return current === next;
  return current.left === next.left
    && current.width === next.width
    && current.maxHeight === next.maxHeight
    && current.top === next.top
    && current.bottom === next.bottom;
}

function measureBox(button) {
  const rect = button?.getBoundingClientRect();
  if (!rect || !rect.width) return null;
  const spaceBelow = Math.max(0, window.innerHeight - rect.bottom - 16);
  const spaceAbove = Math.max(0, rect.top - 16);
  const up = spaceBelow < 280 && spaceAbove > spaceBelow;
  const maxHeight = Math.max(220, Math.min(448, up ? spaceAbove : spaceBelow));
  const margin = 8;
  const rem = Number.parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const available = Math.max(0, rect.right - margin);
  const preferred = window.innerWidth >= 640 ? Math.min(34 * rem, window.innerWidth - margin * 2) : rect.width;
  const width = Math.min(preferred, available);
  const left = Math.max(margin, rect.right - width);
  return {
    left,
    width,
    maxHeight,
    ...(up ? { bottom: window.innerHeight - rect.top + 8 } : { top: rect.bottom + 8 }),
  };
}

function nextIndex(index, key, columns) {
  const last = QUESTION_TYPES.length - 1;
  if (key === "ArrowRight") return Math.min(last, index + 1);
  if (key === "ArrowLeft") return Math.max(0, index - 1);
  if (key === "ArrowDown") return index + columns <= last ? index + columns : index;
  if (key === "ArrowUp") return Math.max(0, index - columns);
  if (key === "Home") return 0;
  if (key === "End") return last;
  return index;
}

export function QuestionTypePicker({ value, onChange, disabled = false }) {
  const { t, locale } = useT();
  const [open, setOpen] = useState(false);
  const [box, setBox] = useState(null);
  const [activeId, setActiveId] = useState(value);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const listRef = useRef(null);
  const gridRef = useRef(null);
  const optionRefs = useRef([]);
  const labelId = useId();
  const valueId = useId();
  const listId = useId();
  const current = QUESTION_TYPES.find((item) => item.id === value);

  useEffect(() => {
    setOpen(false);
  }, [value]);

  useEffect(() => {
    if (!open) return undefined;
    const index = Math.max(0, QUESTION_TYPES.findIndex((item) => item.id === value));
    setActiveId(QUESTION_TYPES[index].id);
    const selected = optionRefs.current[index];
    selected?.focus({ preventScroll: true });
    revealOption(selected);

    function place() {
      const next = measureBox(buttonRef.current);
      setBox((current) => (sameBox(current, next) ? current : next));
    }
    place();
    function onPointer(event) {
      const target = event.target;
      if (rootRef.current?.contains(target) || listRef.current?.contains(target)) return;
      setOpen(false);
    }
    function onKey(event) {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus({ preventScroll: true });
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", place);
    document.addEventListener("scroll", place, true);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", place);
      document.removeEventListener("scroll", place, true);
    };
  }, [open, value]);

  function toggle() {
    if (disabled) return;
    if (open) {
      setOpen(false);
      return;
    }
    const next = measureBox(buttonRef.current);
    if (!next) return;
    setBox(next);
    setOpen(true);
  }

  function choose(id) {
    if (id !== value) onChange(id);
    setOpen(false);
    buttonRef.current?.focus({ preventScroll: true });
  }

  function onListKeyDown(event) {
    const keys = ["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp", "Home", "End"];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const index = QUESTION_TYPES.findIndex((item) => item.id === activeId);
    if (index < 0) return;
    const next = nextIndex(index, event.key, columnCount(gridRef.current));
    if (next === index) return;
    const option = optionRefs.current[next];
    setActiveId(QUESTION_TYPES[next].id);
    option?.focus({ preventScroll: true });
    revealOption(option);
  }

  function onBlur(event) {
    const next = event.relatedTarget;
    if (!next || rootRef.current?.contains(next) || listRef.current?.contains(next)) return;
    setOpen(false);
  }

  return (
    <div ref={rootRef} className="relative text-sm" onBlur={onBlur}>
      <span id={labelId} className="mb-1.5 block font-medium">
        {t("Question type")}
      </span>
      <button
        ref={buttonRef}
        type="button"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-labelledby={`${labelId} ${valueId}`}
        className="flex w-full items-center gap-2.5 rounded-lg border border-line bg-card px-3 py-2 text-left text-sm text-ink outline-none transition focus:border-accent disabled:cursor-not-allowed disabled:opacity-50"
        onClick={toggle}
      >
        <QuestionTypeIcon type={value} className="h-5 w-5 shrink-0 text-accent" />
        <span id={valueId} className="min-w-0 flex-1 truncate">{current ? t(current.label) : typeLabel(value, locale)}</span>
        <Icon name="chevron-down" className={`h-4 w-4 text-muted transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && box
        ? createPortal(
          <div
            ref={listRef}
            id={listId}
            role="listbox"
            aria-labelledby={labelId}
            onKeyDown={onListKeyDown}
            style={{ position: "fixed", zIndex: 40, ...box }}
            className="overflow-y-auto overscroll-contain rounded-2xl border border-line bg-card p-2 shadow-[0_16px_40px_rgba(20,33,43,0.12)]"
          >
            <div ref={gridRef} className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
            {QUESTION_TYPES.map((item, index) => {
              const selected = item.id === value;
              return (
                <button
                  key={item.id}
                  ref={(node) => {
                    optionRefs.current[index] = node;
                  }}
                  type="button"
                  role="option"
                  aria-selected={selected}
                  tabIndex={item.id === activeId ? 0 : -1}
                  className={`flex items-start gap-2.5 rounded-xl border px-2.5 py-2 text-left transition ${selected ? "border-accent bg-accent-soft" : "border-transparent hover:bg-paper"}`}
                  onClick={() => choose(item.id)}
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-line bg-card text-accent">
                    <QuestionTypeIcon type={item.id} className="h-7 w-7" />
                  </span>
                  <span className="min-w-0 pt-0.5">
                    <span className="block text-sm font-medium text-ink">{t(item.label)}</span>
                    <span className="mt-0.5 block text-xs leading-snug text-muted">{t(item.description)}</span>
                  </span>
                </button>
              );
            })}
            </div>
          </div>,
          document.body,
        )
        : null}
    </div>
  );
}

export function QuestionTypeOverlay({ open, onClose, onSelect }) {
  const { t } = useT();
  const titleId = useId();
  const dialogRef = useRef(null);
  const gridRef = useRef(null);
  const closeRef = useRef(null);
  const optionRefs = useRef([]);
  const onCloseRef = useRef(onClose);
  const activeIdRef = useRef(QUESTION_TYPES[0]?.id || "");
  const [activeId, setActiveId] = useState(QUESTION_TYPES[0]?.id || "");
  onCloseRef.current = onClose;
  activeIdRef.current = activeId;

  useEffect(() => {
    if (!open) return undefined;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const opener = document.activeElement;
    setActiveId(QUESTION_TYPES[0]?.id || "");
    const frame = requestAnimationFrame(() => {
      optionRefs.current[0]?.focus({ preventScroll: true });
    });

    function onKey(event) {
      if (event.key === "Escape") {
        event.preventDefault();
        onCloseRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      event.preventDefault();
      const close = closeRef.current;
      const activeIndex = Math.max(0, QUESTION_TYPES.findIndex((item) => item.id === activeIdRef.current));
      const option = optionRefs.current[activeIndex];
      if (document.activeElement === close) option?.focus({ preventScroll: true });
      else close?.focus({ preventScroll: true });
    }

    document.addEventListener("keydown", onKey);
    return () => {
      cancelAnimationFrame(frame);
      document.body.style.overflow = previous;
      document.removeEventListener("keydown", onKey);
      if (opener instanceof HTMLElement) opener.focus({ preventScroll: true });
    };
  }, [open]);

  function onListKeyDown(event) {
    const keys = ["ArrowRight", "ArrowLeft", "ArrowDown", "ArrowUp", "Home", "End"];
    if (!keys.includes(event.key)) return;
    event.preventDefault();
    const index = QUESTION_TYPES.findIndex((item) => item.id === activeId);
    if (index < 0) return;
    const next = nextIndex(index, event.key, columnCount(gridRef.current));
    if (next === index) return;
    const option = optionRefs.current[next];
    setActiveId(QUESTION_TYPES[next].id);
    option?.focus({ preventScroll: true });
    revealOption(option);
  }

  if (!open) return null;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4" role="presentation" onClick={onClose}>
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-[min(40rem,calc(100dvh-2rem))] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-line bg-card shadow-[0_16px_40px_rgba(20,33,43,0.12)]"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div>
            <h2 id={titleId} className="text-base font-semibold">
              {t("Add question")}
            </h2>
            <p className="mt-1 text-sm text-muted">{t("Pick a type. The question will appear on this page.")}</p>
          </div>
          <Button ref={closeRef} variant="ghost" icon="x" aria-label={t("Close")} onClick={onClose}>
            {t("Close")}
          </Button>
        </div>
        <div className="overflow-y-auto p-3" role="listbox" aria-labelledby={titleId} onKeyDown={onListKeyDown}>
          <div ref={gridRef} className="grid grid-cols-1 gap-1.5 sm:grid-cols-2 lg:grid-cols-3">
            {QUESTION_TYPES.map((item, index) => {
              const active = item.id === activeId;
              return (
                <button
                  key={item.id}
                  ref={(node) => {
                    optionRefs.current[index] = node;
                  }}
                  type="button"
                  role="option"
                  aria-selected={active}
                  tabIndex={active ? 0 : -1}
                  className={`flex items-start gap-2.5 rounded-xl border px-2.5 py-2 text-left outline-none transition ${active ? "border-accent bg-accent-soft" : "border-transparent hover:bg-paper"}`}
                  onFocus={() => setActiveId(item.id)}
                  onClick={() => onSelect(item.id)}
                >
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border border-line bg-card text-accent">
                    <QuestionTypeIcon type={item.id} className="h-7 w-7" />
                  </span>
                  <span className="min-w-0 pt-0.5">
                    <span className="block text-sm font-medium text-ink">{t(item.label)}</span>
                    <span className="mt-0.5 block text-xs leading-snug text-muted">{t(item.description)}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
