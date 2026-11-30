"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useServerSync } from "@/components/sync";
import { Icon } from "@/components/icons";
import { Button, Notice, SelectField, TextField, api } from "@/components/ui";
import { buttonClass } from "@/lib/styles";

export function DummyDataSettings({ canWrite, surveys, surveyId, collectors, dummyCount, maxCount = 10000 }) {
  const router = useRouter();
  const [count, setCount] = useState(dummyCount);
  const [amount, setAmount] = useState("20");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [collectorId, setCollectorId] = useState(collectors[0]?.id || "");
  const [pending, setPending] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  useServerSync(`${surveyId}:${dummyCount}:${collectors.map((item) => item.id).join(",")}`, () => {
    setCount(dummyCount);
    setCollectorId((current) => (collectors.some((item) => item.id === current) ? current : collectors[0]?.id || ""));
  });

  function chooseSurvey(event) {
    const id = event.target.value;
    setError("");
    setDone("");
    router.push(id ? `/ustawienia/dane-testowe?surveyId=${id}` : "/ustawienia/dane-testowe");
  }

  async function addResponses() {
    const next = Math.round(Number(amount));
    if (!Number.isInteger(next) || next < 1 || next > maxCount) {
      setError(`Podaj liczbę od 1 do ${maxCount}`);
      setDone("");
      return;
    }
    if ((from && !to) || (!from && to)) {
      setError("Podaj obie daty albo żadnej");
      setDone("");
      return;
    }
    if (from && to && from > to) {
      setError("Data od nie może być późniejsza niż data do");
      setDone("");
      return;
    }
    setPending("add");
    setError("");
    setDone("");
    try {
      const data = await api(`/api/surveys/${surveyId}/dummy-responses`, {
        method: "POST",
        body: { collectorId, count: next, from, to },
      });
      setCount(data.dummyCount);
      setDone(`Dodano ${data.created} wypełnień.`);
      router.refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setPending("");
    }
  }

  async function removeResponses() {
    setPending("delete");
    setError("");
    setDone("");
    try {
      const data = await api(`/api/surveys/${surveyId}/dummy-responses`, { method: "DELETE" });
      setCount(data.dummyCount || 0);
      setDone(`Usunięto ${data.deleted} wypełnień.`);
      router.refresh();
    } catch (err) {
      setError(err.message);
    } finally {
      setPending("");
    }
  }

  return (
    <section className="max-w-3xl space-y-4 rounded-2xl border border-line bg-card p-5">
      {error ? <Notice>{error}</Notice> : null}
      {done ? <Notice tone="ok">{done}</Notice> : null}
      {!canWrite ? <Notice tone="info">Zmieniać dane może właściciel lub edytor.</Notice> : null}
      {surveys.length === 0 ? (
        <p className="text-sm text-muted">Nie ma jeszcze ankiet.</p>
      ) : (
        <SelectField label="Ankieta" value={surveyId} onChange={chooseSurvey}>
          <option value="">Wybierz ankietę</option>
          {surveys.map((survey) => (
            <option key={survey.id} value={survey.id}>{survey.title}</option>
          ))}
        </SelectField>
      )}
      {surveyId && collectors.length === 0 ? (
        <div className="space-y-3">
          <Notice tone="info">Ta ankieta nie ma jeszcze zbierania. Dodaj je, zanim wylosujesz wypełnienia.</Notice>
          <Link className={buttonClass("secondary")} href={`/ankiety/${surveyId}/zbieranie`}>
            <Icon name="inbox" />
            Zbieranie
          </Link>
        </div>
      ) : null}
      {surveyId && collectors.length > 0 ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField label="Zbieranie" value={collectorId} disabled={!canWrite || pending !== ""} onChange={(event) => setCollectorId(event.target.value)}>
              {collectors.map((collector) => (
                <option key={collector.id} value={collector.id}>{collector.name} ({collector.typeLabel})</option>
              ))}
            </SelectField>
            <TextField
              label="Liczba wypełnień"
              type="number"
              min={1}
              max={maxCount}
              value={amount}
              disabled={!canWrite || pending !== ""}
              onChange={(event) => setAmount(event.target.value)}
            />
            <TextField
              label="Data od"
              type="date"
              value={from}
              disabled={!canWrite || pending !== ""}
              onChange={(event) => setFrom(event.target.value)}
            />
            <TextField
              label="Data do"
              type="date"
              value={to}
              disabled={!canWrite || pending !== ""}
              onChange={(event) => setTo(event.target.value)}
            />
          </div>
          <p className="text-sm text-muted">
            Puste daty oznaczają chwilę dodania. Wypełnione rozkładają zakończenie odpowiedzi losowo w tym przedziale.
          </p>
          <div className="flex flex-wrap gap-2">
            <Button icon="plus" disabled={!canWrite || pending !== ""} onClick={addResponses}>
              {pending === "add" ? "Zapisywanie…" : "Dodaj wypełnienia"}
            </Button>
            <Button variant="secondary" icon="trash" disabled={!canWrite || pending !== "" || count < 1} onClick={removeResponses}>
              {pending === "delete" ? "Zapisywanie…" : "Usuń dane testowe"}
            </Button>
          </div>
          <p className="text-sm text-muted">
            Danych testowych: {count}. Usunięcie kasuje tylko te wypełnienia.
          </p>
        </div>
      ) : null}
    </section>
  );
}
