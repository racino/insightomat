"use client";

import { useRef, useState } from "react";
import { api, Button, Notice, TextArea } from "@/components/ui";
import { cardClass } from "@/lib/styles";

export function NewSurvey({ aiEnabled }) {
  const fileRef = useRef(null);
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

  async function importFile(file) {
    setPending("import");
    setError("");
    try {
      const text = await file.text();
      let body;
      try {
        body = JSON.parse(text);
      } catch {
        throw new Error("Plik nie jest poprawnym JSON");
      }
      const data = await api("/api/surveys/import", { method: "POST", body });
      window.location.href = `/ankiety/${data.id}`;
    } catch (err) {
      setError(err.message);
      setPending("");
    }
  }

  return (
    <section className={cardClass}>
      <h2 className="text-lg font-semibold">Nowa ankieta</h2>
      <p className="mt-1 text-sm text-muted">
        {aiEnabled
          ? "Zacznij od pustego szkicu, zaimportuj strukturę z pliku albo opisz badanie, a AI ułoży pytania."
          : "Zacznij od pustego szkicu albo zaimportuj strukturę z pliku."}
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <Button icon="plus" onClick={() => create({})} disabled={Boolean(pending)}>
          {pending === "blank" ? "Tworzenie…" : "Pusta ankieta"}
        </Button>
        <Button variant="secondary" icon="upload" onClick={() => fileRef.current?.click()} disabled={Boolean(pending)}>
          {pending === "import" ? "Importowanie…" : "Importuj z JSON"}
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".json,application/json"
          className="sr-only"
          aria-label="Plik JSON ze strukturą ankiety"
          onChange={(event) => {
            const file = event.target.files?.[0];
            event.target.value = "";
            if (file) importFile(file);
          }}
        />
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
          <Button type="submit" icon="sparkles" disabled={Boolean(pending) || prompt.trim().length < 10}>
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
