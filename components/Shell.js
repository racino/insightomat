"use client";

import Link from "next/link";
import { useState } from "react";
import { usePathname } from "next/navigation";
import { AgentPanel } from "@/components/AgentPanel";
import { Logo } from "@/components/brand";
import { api, Button } from "@/components/ui";
import { roleLabel } from "@/lib/labels";

const links = [
  { href: "/", label: "Pulpit" },
  { href: "/ankiety", label: "Ankiety" },
  { href: "/zespol", label: "Zespół" },
  { href: "/ustawienia", label: "Ustawienia" },
];

function ChatIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true">
      <path d="M5 16.5 3 21l4.5-2A8 8 0 1 0 5 16.5Z" strokeLinejoin="round" />
    </svg>
  );
}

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

function AgentButton({ open, onClick }) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls="agent-panel"
      onClick={onClick}
      className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium ${open ? "bg-accent-soft text-accent-dark" : "text-muted hover:bg-paper hover:text-ink"}`}
    >
      <ChatIcon />
      AGENT
    </button>
  );
}

export function Shell({ user, teams, activeTeamId, aiEnabled, children }) {
  const [agentOpen, setAgentOpen] = useState(false);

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
          <AgentButton open={agentOpen} onClick={() => setAgentOpen((open) => !open)} />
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
          <AgentButton open={agentOpen} onClick={() => setAgentOpen((open) => !open)} />
        </nav>
        <main className="w-full flex-1 px-4 py-6 md:px-8 md:py-8">{children}</main>
      </div>
      {agentOpen ? (
        <button type="button" className="fixed inset-0 z-30 bg-ink/20" aria-label="Zamknij agenta" onClick={() => setAgentOpen(false)} />
      ) : null}
      <aside
        id="agent-panel"
        inert={!agentOpen}
        aria-hidden={!agentOpen}
        className={`fixed inset-y-0 right-0 z-40 flex w-full max-w-[400px] flex-col border-l border-line bg-card shadow-xl transition-transform ${agentOpen ? "translate-x-0" : "pointer-events-none translate-x-full"}`}
      >
        <AgentPanel aiEnabled={aiEnabled} onClose={() => setAgentOpen(false)} />
      </aside>
    </div>
  );
}
