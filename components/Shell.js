"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Logo } from "@/components/brand";
import { api, Button } from "@/components/ui";
import { roleLabel } from "@/lib/labels";

const links = [
  { href: "/", label: "Pulpit" },
  { href: "/ankiety", label: "Ankiety" },
  { href: "/zespol", label: "Zespół" },
  { href: "/ustawienia", label: "Ustawienia" },
];

function NavLink({ href, label }) {
  const pathname = usePathname();
  const active = href === "/" ? pathname === "/" : pathname.startsWith(href);
  return (
    <Link
      href={href}
      className={`rounded-lg px-3 py-2 text-sm font-medium ${active ? "bg-accent-soft text-accent-dark" : "text-muted hover:bg-paper hover:text-ink"}`}
    >
      {label}
    </Link>
  );
}

export function Shell({ user, teams, activeTeamId, children }) {
  async function logout() {
    await fetch("/api/auth/logout", { method: "POST" });
    window.location.href = "/logowanie";
  }

  async function switchTeam(teamId) {
    try {
      await api("/api/team", { method: "POST", body: { action: "switch", teamId } });
      window.location.href = "/";
    } catch (error) {
      window.alert(error.message);
    }
  }

  const active = teams.find((team) => team.id === activeTeamId);

  return (
    <div className="min-h-screen md:flex">
      <aside className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-line bg-card md:flex">
        <div className="px-5 py-5">
          <Logo />
        </div>
        <nav className="flex flex-1 flex-col gap-1 px-3">
          {links.map((link) => (
            <NavLink key={link.href} {...link} />
          ))}
        </nav>
        <div className="border-t border-line p-4">
          {teams.length > 1 ? (
            <label className="block text-xs text-muted">
              Zespół
              <select
                className="mt-1 w-full rounded-lg border border-line bg-card px-2 py-1.5 text-sm text-ink"
                value={activeTeamId}
                onChange={(event) => switchTeam(event.target.value)}
              >
                {teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name}
                  </option>
                ))}
              </select>
            </label>
          ) : (
            <p className="text-sm font-medium">{active?.name}</p>
          )}
          <p className="mt-3 text-sm font-medium">{user.name}</p>
          <p className="truncate text-xs text-muted">{user.email}</p>
          {active ? <p className="mt-1 text-xs text-muted">{roleLabel(active.role)}</p> : null}
          <button type="button" className="mt-3 text-sm text-muted hover:text-ink" onClick={logout}>
            Wyloguj
          </button>
        </div>
      </aside>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex items-center justify-between border-b border-line bg-card px-4 py-3 md:hidden">
          <Logo />
          <Button variant="ghost" onClick={logout}>
            Wyloguj
          </Button>
        </div>
        <nav className="flex gap-1 overflow-auto border-b border-line bg-card px-3 py-2 md:hidden">
          {links.map((link) => (
            <NavLink key={link.href} {...link} />
          ))}
        </nav>
        <main className="w-full flex-1 px-4 py-6 md:px-8 md:py-8">{children}</main>
      </div>
    </div>
  );
}
