"use client";

import { useEffect, useId, useRef, useState } from "react";
import { QuestionTypeIcon } from "@/components/QuestionTypeIcon";
import { QUESTION_TYPES, typeLabel } from "@/lib/labels";

function Chevron({ className }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M4 6.2 8 10.2 12 6.2" />
    </svg>
  );
}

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
  const [open, setOpen] = useState(false);
  const [placement, setPlacement] = useState("down");
  const [panelMax, setPanelMax] = useState(448);
  const [activeId, setActiveId] = useState(value);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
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

    function onPointer(event) {
      if (!rootRef.current?.contains(event.target)) setOpen(false);
    }
    function onKey(event) {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus({ preventScroll: true });
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, value]);

  function toggle() {
    if (disabled) return;
    if (open) {
      setOpen(false);
      return;
    }
    const rect = buttonRef.current?.getBoundingClientRect();
    const spaceBelow = rect ? Math.max(0, window.innerHeight - rect.bottom - 16) : 448;
    const spaceAbove = rect ? Math.max(0, rect.top - 16) : 448;
    const up = spaceBelow < 280 && spaceAbove > spaceBelow;
    setPlacement(up ? "up" : "down");
    setPanelMax(Math.max(220, Math.min(448, up ? spaceAbove : spaceBelow)));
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
    if (!next || rootRef.current?.contains(next)) return;
    setOpen(false);
  }

  return (
    <div ref={rootRef} className="relative text-sm" onBlur={onBlur}>
      <span id={labelId} className="mb-1.5 block font-medium">
        Typ pytania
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
        <span id={valueId} className="min-w-0 flex-1 truncate">{current?.label || typeLabel(value)}</span>
        <Chevron className={`h-4 w-4 shrink-0 text-muted transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open ? (
        <div
          id={listId}
          role="listbox"
          aria-labelledby={labelId}
          onKeyDown={onListKeyDown}
          style={{ maxHeight: panelMax }}
          className={`absolute right-0 z-30 w-full overflow-y-auto overscroll-contain rounded-2xl border border-line bg-card p-2 shadow-[0_16px_40px_rgba(20,33,43,0.12)] sm:w-[34rem] ${placement === "up" ? "bottom-full mb-2" : "top-full mt-2"}`}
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
                    <span className="block text-sm font-medium text-ink">{item.label}</span>
                    <span className="mt-0.5 block text-xs leading-snug text-muted">{item.description}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      ) : null}
    </div>
  );
}
