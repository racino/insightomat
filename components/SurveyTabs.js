"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function SurveyTabs({ id, count }) {
  const pathname = usePathname();
  const tabs = [
    { href: `/ankiety/${id}`, label: "Edytuj", exact: true },
    { href: `/ankiety/${id}/przejscia`, label: "Pokaż reguły przejścia" },
    { href: `/ankiety/${id}/wyglad`, label: "Wygląd" },
    { href: `/ankiety/${id}/jezyki`, label: "Języki" },
    { href: `/ankiety/${id}/zbieranie`, label: "Zbieranie" },
    { href: `/ankiety/${id}/historia`, label: "Historia" },
    { href: `/ankiety/${id}/wyniki`, label: count ? `Wyniki (${count})` : "Wyniki" },
  ];
  return (
    <nav className="flex gap-1 overflow-auto border-b border-line">
      {tabs.map((tab) => {
        const active = tab.exact ? pathname === tab.href : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`border-b-2 px-3 py-2 text-sm font-medium ${active ? "border-accent text-accent-dark" : "border-transparent text-muted hover:text-ink"}`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
