"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import { CountPill } from "@/components/brand";
import { Icon } from "@/components/icons";
import { useT } from "@/components/locale";
import { buttonClass } from "@/lib/styles";

function tabClass(active) {
  return `inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium ${active ? "border-accent text-accent-dark" : "border-transparent text-muted hover:text-ink"}`;
}

function measureMenu(button) {
  const rect = button?.getBoundingClientRect();
  if (!rect?.width) return null;
  const width = 224;
  const margin = 8;
  const left = Math.min(Math.max(margin, rect.left), Math.max(margin, window.innerWidth - width - margin));
  return { top: rect.bottom + 6, left, width };
}

function MoreTabs({ items }) {
  const pathname = usePathname();
  const { t } = useT();
  const [open, setOpen] = useState(false);
  const [box, setBox] = useState(null);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const menuId = useId();
  const active = items.some((item) => !item.download && pathname.startsWith(item.href));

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
    <div ref={rootRef} className="shrink-0">
      <button
        ref={buttonRef}
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls={menuId}
        className={tabClass(active)}
        onClick={toggle}
      >
        <Icon name="more" />
        {t("More")}
        <Icon name="chevron-down" className={`h-4 w-4 transition ${open ? "rotate-180" : ""}`} />
      </button>
      {open && box
        ? createPortal(
          <div
            ref={menuRef}
            id={menuId}
            role="menu"
            style={{ position: "fixed", zIndex: 40, top: box.top, left: box.left, width: box.width }}
            className="rounded-xl border border-line bg-card p-1 shadow-[0_16px_40px_rgba(20,33,43,0.12)]"
          >
            {items.map((item) => {
              const itemActive = !item.download && pathname.startsWith(item.href);
              const className = `flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${itemActive ? "bg-accent-soft text-accent-dark" : "text-ink hover:bg-paper"}`;
              const content = (
                <>
                  <Icon name={item.icon} />
                  {t(item.label)}
                </>
              );
              if (item.download) {
                return (
                  <a key={item.href} href={item.href} role="menuitem" className={className} onClick={() => setOpen(false)}>
                    {content}
                  </a>
                );
              }
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  role="menuitem"
                  aria-current={itemActive ? "page" : undefined}
                  className={className}
                  onClick={() => setOpen(false)}
                >
                  {content}
                </Link>
              );
            })}
          </div>,
          document.body,
        )
        : null}
    </div>
  );
}

export function SurveyTabs({ id, count, publicUrl = "" }) {
  const pathname = usePathname();
  const { t } = useT();
  const tabs = [
    { href: `/surveys/${id}`, label: "Questions", icon: "pencil", exact: true },
    { href: `/surveys/${id}/design`, label: "Design", icon: "palette" },
    { href: `/surveys/${id}/collect`, label: "Collect", icon: "inbox" },
    { href: `/surveys/${id}/results`, label: "Analysis", icon: "chart", count },
  ];
  const more = [
    { href: `/surveys/${id}/languages`, label: "Languages", icon: "languages" },
    { href: `/surveys/${id}/history`, label: "History", icon: "history" },
    { href: `/surveys/${id}/logic`, label: "Logic", icon: "logic" },
    { href: `/api/surveys/${id}/structure`, label: "Export questions", icon: "download", download: true },
  ];

  return (
    <nav className="flex items-end gap-2 border-b border-line">
      <div className="flex min-w-0 gap-1 overflow-x-auto">
        {tabs.map((tab) => {
          const active = tab.exact ? pathname === tab.href : pathname.startsWith(tab.href);
          return (
            <Link key={tab.href} href={tab.href} className={tabClass(active)}>
              <Icon name={tab.icon} />
              {t(tab.label)}
              <CountPill count={tab.count} active={active} />
            </Link>
          );
        })}
      </div>
      <MoreTabs items={more} />
      {publicUrl ? (
        <a className={`${buttonClass("secondary")} mb-1.5 ml-auto shrink-0`} href={publicUrl} target="_blank" rel="noreferrer">
          <Icon name="external" />
          {t("Open")}
        </a>
      ) : null}
    </nav>
  );
}