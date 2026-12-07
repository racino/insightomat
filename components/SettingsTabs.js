"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/components/locale";

export function SettingsTabs() {
  const pathname = usePathname();
  const { t } = useT();
  const tabs = [
    { href: "/settings/account", label: "Account" },
    { href: "/settings/usage", label: "Usage" },
    { href: "/settings/mail", label: "Mail and keys" },
    { href: "/settings/branches", label: "Branches" },
    { href: "/settings/topics", label: "AI topics" },
    { href: "/settings/filters", label: "Filters" },
    { href: "/settings/versioning", label: "Versioning" },
    { href: "/settings/test-data", label: "Test data" },
  ];
  return (
    <nav className="flex gap-1 overflow-auto border-b border-line">
      {tabs.map((tab) => {
        const active = pathname === tab.href || pathname.startsWith(`${tab.href}/`);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            className={`border-b-2 px-3 py-2 text-sm font-medium ${active ? "border-accent text-accent-dark" : "border-transparent text-muted hover:text-ink"}`}
          >
            {t(tab.label)}
          </Link>
        );
      })}
    </nav>
  );
}
