"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function SettingsTabs() {
  const pathname = usePathname();
  const tabs = [
    { href: "/ustawienia", label: "Poczta i klucze", exact: true },
    { href: "/ustawienia/oddzialy", label: "Oddziały firmy" },
    { href: "/ustawienia/tematy", label: "Tematy AI" },
    { href: "/ustawienia/zuzycie", label: "Zużycie" },
    { href: "/ustawienia/wersjonowanie", label: "Wersjonowanie" },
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
