"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { usePathname } from "next/navigation";
import { AgentPanel } from "@/components/AgentPanel";
import { Logo } from "@/components/brand";
import { Icon } from "@/components/icons";
import { api, Button } from "@/components/ui";
import { roleLabel } from "@/lib/labels";
import { readSurveyReturn } from "@/lib/surveyReturn";

const LAYOUT_KEY = "ankiety-layout";
const SIDEBAR_MIN = 200;
const SIDEBAR_MAX = 360;
const SIDEBAR_DEFAULT = 240;
const SIDEBAR_RAIL = 72;
const HOVER_EXPAND_MS = 2000;
const CONTENT_MIN = 480;
const AGENT_MIN = 320;
const AGENT_DEFAULT = 400;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function readLayout() {
  try {
    const raw = JSON.parse(localStorage.getItem(LAYOUT_KEY) || "");
    const sidebar = Number(raw?.sidebar);
    const agent = Number(raw?.agent);
    return {
      sidebar: Number.isFinite(sidebar) ? clamp(sidebar, SIDEBAR_MIN, SIDEBAR_MAX) : SIDEBAR_DEFAULT,
      agent: Number.isFinite(agent) && agent >= AGENT_MIN ? agent : AGENT_DEFAULT,
      collapsed: raw?.collapsed === true,
    };
  } catch {
    return { sidebar: SIDEBAR_DEFAULT, agent: AGENT_DEFAULT, collapsed: false };
  }
}

const links = [
  { href: "/", label: "Pulpit", icon: "home" },
  { href: "/ankiety", label: "Ankiety", icon: "surveys" },
  { href: "/dashboardy", label: "Dashboardy", icon: "dashboard" },
  { href: "/zespol", label: "Zespół", icon: "team" },
  { href: "/ustawienia/zuzycie", label: "Ustawienia", icon: "settings", match: "/ustawienia" },
];

function NavLink({ href, label, icon, match, iconOnly = false, teamId = "" }) {
  const pathname = usePathname();
  const base = match || href;
  const active = base === "/" ? pathname === "/" : pathname === base || pathname.startsWith(`${base}/`);
  const [target, setTarget] = useState(href);

  useEffect(() => {
    function sync() {
      if (href !== "/ankiety" || !teamId) {
        setTarget(href);
        return;
      }
      const stored = readSurveyReturn(teamId).href || href;
      const here = `${window.location.pathname}${window.location.search}`;
      setTarget(stored !== href && here === stored ? href : stored);
    }
    sync();
    window.addEventListener("ankiety-return", sync);
    return () => window.removeEventListener("ankiety-return", sync);
  }, [href, teamId, pathname]);

  return (
    <Link
      href={target}
      title={iconOnly ? label : undefined}
      className={`flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium ${iconOnly ? "justify-center px-2" : ""} ${active ? "bg-accent-soft text-accent-dark" : "text-muted hover:bg-paper hover:text-ink"}`}
    >
      {icon ? <Icon name={icon} /> : null}
      {iconOnly ? <span className="sr-only">{label}</span> : label}
    </Link>
  );
}

function AgentButton({ open, onClick, iconOnly = false }) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls="agent-panel"
      title={iconOnly ? "Agent AI" : undefined}
      onClick={onClick}
      className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-left text-sm font-medium ${iconOnly ? "justify-center px-2" : ""} ${open ? "bg-accent-soft text-accent-dark" : "text-muted hover:bg-paper hover:text-ink"}`}
    >
      <Icon name="chat" />
      {iconOnly ? <span className="sr-only">Agent AI</span> : "Agent AI"}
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
  const [agent, setAgent] = useState(AGENT_DEFAULT);
  const [collapsed, setCollapsed] = useState(false);
  const [peek, setPeek] = useState(false);
  const [ready, setReady] = useState(false);
  const [viewport, setViewport] = useState(0);
  const hoverTimer = useRef(null);
  const pointerInside = useRef(false);
  const focusInside = useRef(false);
  const keyboardNav = useRef(false);

  useEffect(() => {
    const stored = readLayout();
    setSidebar(stored.sidebar);
    setAgent(stored.agent);
    setCollapsed(stored.collapsed);
    setReady(true);
    const measure = () => setViewport(document.documentElement.clientWidth);
    measure();
    const onKeyDown = () => {
      keyboardNav.current = true;
    };
    const onPointerDown = () => {
      keyboardNav.current = false;
    };
    window.addEventListener("resize", measure);
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.removeEventListener("resize", measure);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", onPointerDown);
    };
  }, []);

  useEffect(() => {
    if (!ready) return;
    localStorage.setItem(LAYOUT_KEY, JSON.stringify({ sidebar, agent, collapsed }));
  }, [ready, sidebar, agent, collapsed]);

  useEffect(() => () => clearTimeout(hoverTimer.current), []);

  const wide = viewport >= 768;
  const iconOnly = collapsed && !peek;
  const layoutWidth = collapsed ? SIDEBAR_RAIL : sidebar;
  const room = viewport - layoutWidth - CONTENT_MIN;
  const agentShown = agentOpen && wide ? Math.min(agent, Math.max(room, 0)) : agent;

  function clearHoverTimer() {
    clearTimeout(hoverTimer.current);
    hoverTimer.current = null;
  }

  function onSidebarEnter() {
    pointerInside.current = true;
    if (!collapsed || peek) return;
    if (focusInside.current && keyboardNav.current) return;
    clearHoverTimer();
    hoverTimer.current = setTimeout(() => {
      hoverTimer.current = null;
      setPeek(true);
    }, HOVER_EXPAND_MS);
  }

  function onSidebarLeave() {
    pointerInside.current = false;
    clearHoverTimer();
    if (focusInside.current && keyboardNav.current) return;
    setPeek(false);
  }

  function onSidebarFocus() {
    focusInside.current = true;
    if (!collapsed || !keyboardNav.current) return;
    clearHoverTimer();
    setPeek(true);
  }

  function onSidebarBlur(event) {
    const next = event.relatedTarget;
    if (next && event.currentTarget.contains(next)) return;
    focusInside.current = false;
    if (pointerInside.current) return;
    clearHoverTimer();
    setPeek(false);
  }

  function toggleCollapsed() {
    clearHoverTimer();
    setPeek(false);
    const collapsing = !collapsed;
    if (collapsing && keyboardNav.current) setPeek(true);
    setCollapsed(collapsing);
  }

  function resizeSidebar(start, delta) {
    setSidebar(clamp(start + delta, SIDEBAR_MIN, SIDEBAR_MAX));
  }

  function resizeAgent(start, delta) {
    if (!wide) return;
    const available = viewport - layoutWidth - CONTENT_MIN;
    if (available < AGENT_MIN) return;
    setAgent(clamp(start + delta, AGENT_MIN, available));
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
          <Button variant="ghost" icon="logout" onClick={logout}>
            Wyloguj
          </Button>
        </div>
        <nav className="flex gap-1 overflow-auto border-b border-line bg-card px-3 py-2">
          {links.map((link) => (
            <NavLink key={link.href} href={link.href} label={link.label} icon={link.icon} match={link.match} teamId={activeTeamId} />
          ))}
          <AgentButton open={agentOpen} onClick={() => setAgentOpen((open) => !open)} />
        </nav>
      </div>
      <div
        className={`relative hidden h-full shrink-0 md:block ${collapsed && peek ? "z-40" : "z-20"}`}
        style={{ width: layoutWidth }}
      >
        <aside
          onMouseEnter={onSidebarEnter}
          onMouseLeave={onSidebarLeave}
          onFocus={onSidebarFocus}
          onBlur={onSidebarBlur}
          className={`flex h-full min-h-0 flex-col border-r border-line bg-card ${collapsed && peek ? "absolute inset-y-0 left-0 shadow-xl" : "relative"}`}
          style={{ width: iconOnly ? SIDEBAR_RAIL : sidebar }}
        >
          <div className={`flex shrink-0 items-center ${iconOnly ? "flex-col gap-2 px-2 py-4" : "justify-between gap-2 px-5 py-5"}`}>
            <Logo compact={iconOnly} />
            <button
              type="button"
              aria-expanded={!collapsed}
              aria-label={collapsed ? "Rozwiń menu" : "Zwiń menu"}
              title={collapsed ? "Rozwiń menu" : "Zwiń menu"}
              onClick={toggleCollapsed}
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-paper hover:text-ink"
            >
              <Icon name={collapsed ? "chevron-right" : "chevron-left"} />
            </button>
          </div>
          <nav className={`flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto ${iconOnly ? "px-2" : "px-3"}`}>
            {links.map((link) => (
              <NavLink key={link.href} href={link.href} label={link.label} icon={link.icon} match={link.match} iconOnly={iconOnly} teamId={activeTeamId} />
            ))}
            <AgentButton open={agentOpen} onClick={() => setAgentOpen((open) => !open)} iconOnly={iconOnly} />
          </nav>
          <div className={`shrink-0 border-t border-line ${iconOnly ? "flex justify-center p-2" : "p-4"}`}>
            {iconOnly ? (
              <button
                type="button"
                aria-label="Wyloguj"
                title="Wyloguj"
                onClick={logout}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-paper hover:text-ink"
              >
                <Icon name="logout" />
              </button>
            ) : (
              <>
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
                <button type="button" className="mt-3 inline-flex items-center gap-2 text-sm text-muted hover:text-ink" onClick={logout}>
                  <Icon name="logout" />
                  Wyloguj
                </button>
              </>
            )}
          </div>
          {collapsed ? null : (
            <ResizeHandle
              label="Szerokość menu"
              value={sidebar}
              min={SIDEBAR_MIN}
              max={SIDEBAR_MAX}
              className="right-0"
              onChange={resizeSidebar}
            />
          )}
        </aside>
      </div>
      <section
        id="agent-panel"
        aria-hidden={!agentOpen}
        className={`${agentOpen ? "flex" : "hidden"} z-10 min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden border-b border-line bg-card md:border-b-0 md:border-r`}
        style={agentOpen && wide ? { width: agentShown, flex: "none" } : undefined}
      >
        <AgentPanel aiEnabled={aiEnabled} teamId={activeTeamId} onClose={() => setAgentOpen(false)} />
      </section>
      <div className="relative z-20 flex min-h-0 min-w-0 flex-1 flex-col">
        {agentOpen ? (
          <ResizeHandle
            label="Szerokość agenta"
            value={agentShown}
            min={AGENT_MIN}
            max={Math.max(AGENT_MIN, room)}
            className="left-0 hidden md:block"
            onChange={resizeAgent}
          />
        ) : null}
        <main className="min-h-0 w-full flex-1 overflow-auto">
          <div className="px-4 py-6 md:px-8 md:py-8">{children}</div>
        </main>
      </div>
    </div>
  );
}
