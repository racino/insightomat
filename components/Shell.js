"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { AgentPanel } from "@/components/AgentPanel";
import { Logo } from "@/components/brand";
import { api, Button } from "@/components/ui";
import { roleLabel } from "@/lib/labels";

const LAYOUT_KEY = "ankiety-layout";
const SIDEBAR_MIN = 200;
const SIDEBAR_MAX = 360;
const SIDEBAR_DEFAULT = 240;
const CONTENT_MIN = 480;
const CONTENT_DEFAULT = 720;
const AGENT_MIN = 320;

const links = [
  { href: "/", label: "Pulpit" },
  { href: "/ankiety", label: "Ankiety" },
  { href: "/zespol", label: "Zespół" },
  { href: "/ustawienia", label: "Ustawienia" },
];

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function readLayout() {
  try {
    const raw = JSON.parse(localStorage.getItem(LAYOUT_KEY) || "");
    const sidebar = Number(raw?.sidebar);
    const content = Number(raw?.content);
    return {
      sidebar: Number.isFinite(sidebar) ? clamp(sidebar, SIDEBAR_MIN, SIDEBAR_MAX) : SIDEBAR_DEFAULT,
      content: Number.isFinite(content) && content >= CONTENT_MIN ? content : CONTENT_DEFAULT,
    };
  } catch {
    return { sidebar: SIDEBAR_DEFAULT, content: CONTENT_DEFAULT };
  }
}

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
      Agent AI
    </button>
  );
}

function ResizeHandle({ label, value, min, max, className = "", onChange }) {
  function onPointerDown(event) {
    if (event.button !== 0) return;
    event.preventDefault();
    const startX = event.clientX;
    const start = value;
    const previousUserSelect = document.body.style.userSelect;
    document.body.style.userSelect = "none";
    function move(moveEvent) {
      onChange(start, moveEvent.clientX - startX);
    }
    function up() {
      document.body.style.userSelect = previousUserSelect;
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    }
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuemin={min}
      aria-valuemax={max}
      aria-valuenow={Math.round(value)}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onKeyDown={(event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        const step = event.shiftKey ? 32 : 16;
        onChange(value, (event.key === "ArrowRight" ? 1 : -1) * step);
      }}
      className={`absolute inset-y-0 z-30 w-2 cursor-col-resize touch-none hover:bg-accent/30 ${className}`}
    />
  );
}

export function Shell({ user, teams, activeTeamId, aiEnabled, children }) {
  const [agentOpen, setAgentOpen] = useState(false);
  const [sidebar, setSidebar] = useState(SIDEBAR_DEFAULT);
  const [content, setContent] = useState(CONTENT_DEFAULT);
  const [ready, setReady] = useState(false);
  const [viewport, setViewport] = useState(0);

  useEffect(() => {
    const stored = readLayout();
    setSidebar(stored.sidebar);
    setContent(stored.content);
    setReady(true);
    const measure = () => setViewport(document.documentElement.clientWidth);
    measure();
    window.addEventListener("resize", measure);
    return () => window.removeEventListener("resize", measure);
  }, []);

  useEffect(() => {
    if (!ready) return;
    localStorage.setItem(LAYOUT_KEY, JSON.stringify({ sidebar, content }));
  }, [ready, sidebar, content]);

  const wide = viewport >= 768;
  const room = viewport - sidebar - AGENT_MIN;
  const contentShown = agentOpen && wide ? Math.min(content, Math.max(room, 0)) : content;

  function resizeSidebar(start, delta) {
    setSidebar(clamp(start + delta, SIDEBAR_MIN, SIDEBAR_MAX));
  }

  function resizeContent(start, delta) {
    if (!wide) return;
    const available = viewport - sidebar - AGENT_MIN;
    if (available < CONTENT_MIN) return;
    setContent(clamp(start - delta, CONTENT_MIN, available));
  }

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
    <div className="flex h-screen min-h-0 flex-col overflow-hidden md:flex-row">
      <div className="shrink-0 md:hidden">
        <div className="flex items-center justify-between border-b border-line bg-card px-4 py-3">
          <Logo />
          <Button variant="ghost" onClick={logout}>
            Wyloguj
          </Button>
        </div>
        <nav className="flex gap-1 overflow-auto border-b border-line bg-card px-3 py-2">
          {links.map((link) => (
            <NavLink key={link.href} {...link} />
          ))}
          <AgentButton open={agentOpen} onClick={() => setAgentOpen((open) => !open)} />
        </nav>
      </div>
      <aside
        className="relative z-20 hidden h-full shrink-0 flex-col overflow-hidden border-r border-line bg-card md:flex"
        style={{ width: sidebar }}
      >
        <div className="shrink-0 px-5 py-5">
          <Logo />
        </div>
        <nav className="flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-3">
          {links.map((link) => (
            <NavLink key={link.href} {...link} />
          ))}
          <AgentButton open={agentOpen} onClick={() => setAgentOpen((open) => !open)} />
        </nav>
        <div className="shrink-0 border-t border-line p-4">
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
        <ResizeHandle
          label="Szerokość menu"
          value={sidebar}
          min={SIDEBAR_MIN}
          max={SIDEBAR_MAX}
          className="right-0 hidden md:block"
          onChange={resizeSidebar}
        />
      </aside>
      <section
        id="agent-panel"
        aria-hidden={!agentOpen}
        className={`${agentOpen ? "flex" : "hidden"} z-10 min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden border-b border-line bg-card md:w-auto md:min-w-[320px] md:border-b-0 md:border-r`}
      >
        <AgentPanel aiEnabled={aiEnabled} teamId={activeTeamId} onClose={() => setAgentOpen(false)} />
      </section>
      <div
        className={`relative z-20 flex min-h-0 min-w-0 flex-1 flex-col ${agentOpen ? "md:flex-none" : ""}`}
        style={agentOpen && wide ? { width: contentShown } : undefined}
      >
        {agentOpen ? (
          <ResizeHandle
            label="Szerokość treści"
            value={contentShown}
            min={CONTENT_MIN}
            max={Math.max(CONTENT_MIN, room)}
            className="left-0 hidden md:block"
            onChange={resizeContent}
          />
        ) : null}
        <main className="min-h-0 w-full flex-1 overflow-auto px-4 py-6 md:px-8 md:py-8">{children}</main>
      </div>
    </div>
  );
}
