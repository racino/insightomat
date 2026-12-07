"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "@/components/icons";
import { useT } from "@/components/locale";
import { Button } from "@/components/ui";
import { tokenHint, variableChoices } from "@/lib/pipe";
import { fieldClass } from "@/lib/styles";

function measure(button) {
  const rect = button?.getBoundingClientRect();
  if (!rect?.width) return null;
  const width = 280;
  const height = 320;
  const margin = 8;
  const left = Math.min(Math.max(margin, rect.right - width), Math.max(margin, window.innerWidth - width - margin));
  const below = rect.bottom + 6;
  const top = below + height > window.innerHeight - margin ? Math.max(margin, rect.top - 6 - height) : below;
  return { top, left, width };
}

export function useTokenInsert(value, onChange) {
  const ref = useRef(null);
  const caret = useRef(null);

  function remember() {
    const node = ref.current;
    if (!node || typeof node.selectionStart !== "number") return;
    caret.current = { start: node.selectionStart, end: node.selectionEnd };
  }

  function insert(token) {
    const text = String(value ?? "");
    const start = caret.current?.start ?? text.length;
    const end = caret.current?.end ?? text.length;
    const next = `${text.slice(0, start)}${token}${text.slice(end)}`;
    const cursor = start + token.length;
    caret.current = { start: cursor, end: cursor };
    onChange(next);
    requestAnimationFrame(() => {
      const node = ref.current;
      if (!node) return;
      node.focus();
      node.setSelectionRange(cursor, cursor);
    });
  }

  return { ref, remember, insert };
}

export function VariableInsert({ survey, questionId = "", pageId = "", scope = "question", attributeKeys = [], mail = false, disabled = false, compact = false, onInsert }) {
  const { t, locale } = useT();
  const groups = variableChoices(survey, { questionId, pageId, scope, attributeKeys, mail, locale });
  const [open, setOpen] = useState(false);
  const [box, setBox] = useState(null);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const menuId = useId();

  useEffect(() => {
    if (!open) return undefined;
    function onPointer(event) {
      const target = event.target;
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    }
    function onKey(event) {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    }
    function place() {
      setBox(measure(buttonRef.current));
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  if (disabled || !groups.length || !onInsert) return null;

  function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    const next = measure(buttonRef.current);
    if (!next) return;
    setBox(next);
    setOpen(true);
  }

  function choose(token) {
    setOpen(false);
    onInsert(token);
  }

  return (
    <div ref={rootRef} className="shrink-0">
      <Button ref={buttonRef} variant="secondary" icon="variable" aria-expanded={open} aria-haspopup="menu" aria-controls={menuId} aria-label={t("Insert variable")} className={compact ? "px-2" : ""} onClick={toggle}>
        {compact ? null : t("Insert variable")}
      </Button>
      {open && box
        ? createPortal(
            <div
              ref={menuRef}
              id={menuId}
              role="menu"
              style={{ position: "fixed", zIndex: 40, top: box.top, left: box.left, width: box.width }}
              className="max-h-80 overflow-y-auto rounded-xl border border-line bg-card p-1 shadow-[0_16px_40px_rgba(20,33,43,0.12)]"
            >
              {groups.map((group) => (
                <div key={group.id} className="py-1">
                  <p className="px-2 py-1 text-xs font-medium text-muted">{group.label}</p>
                  {group.items.map((item) => (
                    <button key={item.token} type="button" role="menuitem" className="block w-full truncate rounded-lg px-2 py-1.5 text-left text-sm hover:bg-paper" onClick={() => choose(item.token)}>
                      {item.label}
                    </button>
                  ))}
                </div>
              ))}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

function Hint({ value, survey }) {
  const hint = tokenHint(value, survey);
  if (!hint) return null;
  return <span className="mt-1 block text-xs text-muted">{hint}</span>;
}

export function TokenField({ label, value, onChange, menu, disabled = false, multiline = false, rows = 3, maxLength, placeholder, className = "" }) {
  const { ref, remember, insert } = useTokenInsert(value, onChange);
  const fieldId = useId();
  const field = `${fieldClass} ${className}`.trim();
  const control = {
    id: fieldId,
    ref,
    className: field,
    value: value || "",
    disabled,
    maxLength,
    placeholder,
    onChange: (event) => onChange(event.target.value),
    onSelect: remember,
    onKeyUp: remember,
    onBlur: remember,
  };
  return (
    <div className="block text-sm">
      <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={fieldId} className="font-medium">{label}</label>
        <VariableInsert {...menu} disabled={disabled} onInsert={insert} />
      </div>
      {multiline ? <textarea {...control} rows={rows} /> : <input {...control} />}
      <Hint value={value} survey={menu?.survey} />
    </div>
  );
}

export function TokenInput({ value, onChange, menu, disabled = false, maxLength, placeholder, className, ariaLabel }) {
  const { ref, remember, insert } = useTokenInsert(value, onChange);
  return (
    <div className="min-w-0 flex-1">
      <div className="flex gap-1">
        <input
          ref={ref}
          className={className || fieldClass}
          value={value || ""}
          disabled={disabled}
          maxLength={maxLength}
          placeholder={placeholder}
          aria-label={ariaLabel}
          onChange={(event) => onChange(event.target.value)}
          onSelect={remember}
          onKeyUp={remember}
          onBlur={remember}
        />
        <VariableInsert {...menu} compact disabled={disabled} onInsert={insert} />
      </div>
      <Hint value={value} survey={menu?.survey} />
    </div>
  );
}
