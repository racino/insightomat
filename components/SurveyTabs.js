"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { CountPill } from "@/components/brand";
import { Icon } from "@/components/icons";

export function SurveyTabs({ id, count }) {
  const pathname = usePathname();
  const tabs = [
    { href: `/ankiety/${id}`, label: "Edytuj", icon: "pencil", exact: true },

    { href: `/ankiety/${id}/wyglad`, label: "Wygląd", icon: "palette" },
    { href: `/ankiety/${id}/jezyki`, label: "Języki", icon: "languages" },
    { href: `/ankiety/${id}/zbieranie`, label: "Zbieranie", icon: "inbox" },
    { href: `/ankiety/${id}/historia`, label: "Historia", icon: "history" },
    { href: `/ankiety/${id}/wyniki`, label: "Wyniki", icon: "chart", count },
    {
      href: `/ankiety/${id}/przejscia`,
      label: "Reguły przejścia",
      icon: "logic",
    },
  ];
  return (
    <nav className="flex gap-1 overflow-auto border-b border-line">
      {tabs.map((tab) => {
        const active = tab.exact
          ? pathname === tab.href
          : pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`inline-flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-medium ${active ? "border-accent text-accent-dark" : "border-transparent text-muted hover:text-ink"}`}
          >
            <Icon name={tab.icon} />
            {tab.label}
            <CountPill count={tab.count} active={active} />
          </Link>
        );
      })}
    </nav>
  );
}
