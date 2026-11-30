"use client";

import Link from "next/link";
import { Suspense, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname, useSearchParams } from "next/navigation";
import { StatusBadge } from "@/components/brand";
import { Icon } from "@/components/icons";
import { switchSurveyHref, writeSurveyReturn } from "@/lib/surveyReturn";

function measureMenu(button) {
  const rect = button?.getBoundingClientRect();
  if (!rect?.width) return null;
  const margin = 8;
  const width = Math.min(360, window.innerWidth - margin * 2);
  const left = Math.min(Math.max(margin, rect.left), Math.max(margin, window.innerWidth - width - margin));
  const room = Math.max(220, window.innerHeight - rect.bottom - margin - 6);
  return { top: rect.bottom + 6, left, width, room };
}

function SurveyReturnTracker({ teamId, surveyId }) {
  const pathname = usePathname();
  const search = useSearchParams().toString();

  useEffect(() => {
    writeSurveyReturn(teamId, surveyId, pathname, search);
  }, [teamId, surveyId, pathname, search]);

  return null;
}

export function SurveySwitcher({ teamId, surveyId, title, surveys }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [box, setBox] = useState(null);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const menuId = useId();
  const label = title || "Ankieta";
  const items = surveys.map((item) => (item.id === surveyId ? { ...item, title: label } : item));

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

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
      setBox(measureMenu(buttonRef.current));
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    menuRef.current?.querySelector("[aria-current='page']")?.scrollIntoView({ block: "nearest" });
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    const next = measureMenu(buttonRef.current);
    if (!next) return;
    setBox(next);
    setOpen(true);
  }

  return (
    <>
      <Suspense fallback={null}>
        <SurveyReturnTracker teamId={teamId} surveyId={surveyId} />
      </Suspense>
      <div ref={rootRef} className="min-w-0">
        <button
          ref={buttonRef}
          type="button"
          aria-expanded={open}
          aria-haspopup="menu"
          aria-controls={menuId}
          aria-label={`Ankieta ${label}`}
          className="inline-flex max-w-full items-center gap-2 rounded-lg py-1 pr-2 text-left text-2xl font-semibold tracking-tight text-ink hover:bg-paper"
          onClick={toggle}
        >
          <span className="min-w-0 truncate">{label}</span>
          <Icon name="chevron-down" className={`h-5 w-5 text-muted transition ${open ? "rotate-180" : ""}`} />
        </button>
        {open && box
          ? createPortal(
            <div
              ref={menuRef}
              id={menuId}
              role="menu"
              aria-label="Ankiety"
              style={{ position: "fixed", zIndex: 40, top: box.top, left: box.left, width: box.width, maxHeight: box.room }}
              className="flex flex-col overflow-hidden rounded-xl border border-line bg-card shadow-[0_16px_40px_rgba(20,33,43,0.12)]"
            >
              <div className="overflow-y-auto p-1" style={{ maxHeight: Math.max(120, box.room - 49) }}>
                {items.map((item) => {
                  const current = item.id === surveyId;
                  const className = `flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-left text-sm font-medium ${current ? "bg-accent-soft text-accent-dark" : "text-ink hover:bg-paper"}`;
                  const content = (
                    <>
                      <span className="min-w-0 truncate">{item.title}</span>
                      <span className="shrink-0">
                        <StatusBadge status={item.status} />
                      </span>
                    </>
                  );
                  if (current) {
                    return (
                      <button
                        key={item.id}
                        type="button"
                        role="menuitem"
                        aria-current="page"
                        className={`${className} w-full`}
                        onClick={() => setOpen(false)}
                      >
                        {content}
                      </button>
                    );
                  }
                  return (
                    <Link
                      key={item.id}
                      href={switchSurveyHref(pathname, surveyId, item.id)}
                      role="menuitem"
                      className={className}
                      onClick={() => setOpen(false)}
                    >
                      {content}
                    </Link>
                  );
                })}
              </div>
              <div className="border-t border-line p-1">
                <Link
                  href="/ankiety"
                  role="menuitem"
                  className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-ink hover:bg-paper"
                  onClick={() => setOpen(false)}
                >
                  <Icon name="surveys" />
                  Wszystkie ankiety
                </Link>
              </div>
            </div>,
            document.body,
          )
          : null}
      </div>
    </>
  );
}
