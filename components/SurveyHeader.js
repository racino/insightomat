"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { api, Notice } from "@/components/ui";

export function SurveyHeader({ survey, canWrite }) {
  const router = useRouter();
  const [enabled, setEnabled] = useState(survey.status === "open");
  const [message, setMessage] = useState("");

  useEffect(() => {
    setEnabled(survey.status === "open");
  }, [survey.id, survey.status]);

  async function saveStatus(next) {
    if (!canWrite || next === enabled) return;
    setEnabled(next);
    setMessage("");
    try {
      await api(`/api/surveys/${survey.id}`, { method: "PATCH", body: { status: next ? "open" : "closed" } });
      router.refresh();
    } catch (error) {
      setEnabled(!next);
      setMessage(error.message);
    }
  }

  return (
    <section className="rounded-2xl border border-line bg-card p-5">
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="font-medium">Zbieranie</p>
          <p className="mt-0.5 text-sm text-muted">{enabled ? "Włączone" : "Wyłączone"}</p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={enabled}
          aria-label="Zbieranie"
          disabled={!canWrite}
          onClick={() => saveStatus(!enabled)}
          className={`relative h-[31px] w-[51px] shrink-0 rounded-full p-0.5 transition-colors duration-200 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60 ${enabled ? "bg-accent" : "bg-[#e3e5e8]"}`}
        >
          <span className={`block h-[27px] w-[27px] rounded-full bg-white shadow-[0_2px_6px_rgba(20,33,43,0.25)] transition-transform duration-200 ${enabled ? "translate-x-5" : "translate-x-0"}`} />
        </button>
      </div>
      <p className="mt-3 text-xs text-muted">Zmiana działa od razu.</p>
      {message ? <div className="mt-3"><Notice>{message}</Notice></div> : null}
    </section>
  );
}
