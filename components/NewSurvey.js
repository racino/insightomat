"use client";

import { useState } from "react";
import { api, Button, Notice, TextArea } from "@/components/ui";
import { cardClass } from "@/lib/styles";

export function NewSurvey({ aiEnabled }) {
  const [prompt, setPrompt] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState("");

  async function create(body) {
    setPending(body.prompt ? "ai" : "blank");
    setError("");
    try {
      const data = await api("/api/surveys", { method: "POST", body });
      window.location.href = `/ankiety/${data.id}`;
    } catch (err) {
      setError(err.message);
      setPending("");
    }
  }

  return (
    <section className={cardClass}>
      <h2 className="text-lg font-semibold">Nowa ankieta</h2>
      <p className="mt-1 text-sm text-muted">Zacznij od pustego szkicu albo opisz badanie, a AI ułoży pytania.</p>
      <div className="mt-4">
        <Button onClick={() => create({})} disabled={Boolean(pending)}>
          {pending === "blank" ? "Tworzenie…" : "Pusta ankieta"}
        </Button>
      </div>
      {aiEnabled ? (
        <form
          className="mt-4 space-y-3"
          onSubmit={(event) => {
            event.preventDefault();
            create({ prompt });
          }}
        >
          <TextArea
            label="Opisz badanie"
            rows={4}
            value={prompt}
            maxLength={4000}
            placeholder="Na przykład: krótka ankieta satysfakcji po wizycie w kawiarni, dla gości, z pytaniem NPS i miejscem na komentarz."
            onChange={(event) => setPrompt(event.target.value)}
          />
          <Button type="submit" disabled={Boolean(pending) || prompt.trim().length < 10}>
            {pending === "ai" ? "Układanie…" : "Ułóż ankietę z AI"}
          </Button>
        </form>
      ) : null}
      <div className="mt-3">
        <Notice>{error}</Notice>
      </div>
    </section>
  );
}
