"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Icon } from "@/components/icons";
import { buttonClass, fieldClass } from "@/lib/styles";

function keptFilters(searchParams) {
  const query = new URLSearchParams();
  for (const key of ["collector", "from", "to"]) {
    const value = searchParams.get(key);
    if (value) query.set(key, value);
  }
  return query;
}

export function AnalysisBar({ surveyId, collectors }) {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();
  const filters = keptFilters(searchParams);
  const suffix = filters.toString();
  const tabs = [
    { href: `/ankiety/${surveyId}/wyniki`, label: "Wypełnienia", exact: true },
    { href: `/ankiety/${surveyId}/wyniki/wykresy`, label: "Wykresy" },
  ];

  return (
    <div className="space-y-4">
      <nav className="flex gap-1 overflow-auto border-b border-line">
        {tabs.map((tab) => {
          const active = tab.exact ? pathname === tab.href : pathname.startsWith(tab.href);
          const href = suffix ? `${tab.href}?${suffix}` : tab.href;
          return (
            <Link
              key={tab.href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={`border-b-2 px-3 py-2 text-sm font-medium ${active ? "border-accent text-accent-dark" : "border-transparent text-muted hover:text-ink"}`}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>
      <form
        key={`${pathname}?${suffix}`}
        className="flex flex-wrap items-end gap-3 rounded-2xl border border-line bg-card p-4"
        method="get"
        action={pathname}
        onSubmit={(event) => {
          event.preventDefault();
          const data = new FormData(event.currentTarget);
          const query = new URLSearchParams();
          for (const key of ["collector", "from", "to"]) {
            const value = String(data.get(key) || "").trim();
            if (value) query.set(key, value);
          }
          const next = query.toString();
          router.push(next ? `${pathname}?${next}` : pathname);
        }}
      >
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">Kolektor</span>
          <select className={fieldClass} name="collector" defaultValue={searchParams.get("collector") || ""}>
            <option value="">Wszystkie</option>
            {collectors.map((collector) => (
              <option key={collector.id} value={collector.id}>{collector.name}</option>
            ))}
          </select>
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">Od</span>
          <input className={fieldClass} type="date" name="from" defaultValue={searchParams.get("from") || ""} />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">Do</span>
          <input className={fieldClass} type="date" name="to" defaultValue={searchParams.get("to") || ""} />
        </label>
        <button className={buttonClass()} type="submit"><Icon name="filter" />Filtruj</button>
        <Link className={buttonClass("secondary")} href={pathname}><Icon name="eraser" />Wyczyść</Link>
      </form>
    </div>
  );
}
