"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { useT } from "@/components/locale";
import { useServerSync } from "@/components/sync";
import { Icon } from "@/components/icons";
import { Button, Notice, SelectField, TextField, api } from "@/components/ui";
import { buttonClass } from "@/lib/styles";

export function DummyDataSettings({ canWrite, surveys, surveyId, collectors, dummyCount, maxCount = 10000 }) {
  const router = useRouter();
  const { t } = useT();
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
    router.push(id ? `/settings/test-data?surveyId=${id}` : "/settings/test-data");
  }

  async function addResponses() {
    const next = Math.round(Number(amount));
    if (!Number.isInteger(next) || next < 1 || next > maxCount) {
      setError(t("Enter a number from 1 to {max}", { max: maxCount }));
      setDone("");
      return;
    }
    if ((from && !to) || (!from && to)) {
      setError(t("Enter both dates or neither"));
      setDone("");
      return;
    }
    if (from && to && from > to) {
      setError(t("The start date cannot be after the end date."));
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
      setDone(t("Added {created} responses.", { created: data.created }));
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
      setDone(t("Removed {deleted} responses.", { deleted: data.deleted }));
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
      {!canWrite ? <Notice tone="info">{t("Only an owner or editor can change this.")}</Notice> : null}
      {surveys.length === 0 ? (
        <p className="text-sm text-muted">{t("No surveys yet.")}</p>
      ) : (
        <SelectField label={t("Survey")} value={surveyId} onChange={chooseSurvey}>
          <option value="">{t("Select a survey")}</option>
          {surveys.map((survey) => (
            <option key={survey.id} value={survey.id}>{survey.title}</option>
          ))}
        </SelectField>
      )}
      {surveyId && collectors.length === 0 ? (
        <div className="space-y-3">
          <Notice tone="info">{t("Add test responses after creating a collector.")}</Notice>
          <Link className={buttonClass("secondary")} href={`/surveys/${surveyId}/collect`}>
            <Icon name="inbox" />
            {t("Collect")}
          </Link>
        </div>
      ) : null}
      {surveyId && collectors.length > 0 ? (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <SelectField label={t("Collect")} value={collectorId} disabled={!canWrite || pending !== ""} onChange={(event) => setCollectorId(event.target.value)}>
              {collectors.map((collector) => (
                <option key={collector.id} value={collector.id}>{collector.name} ({collector.typeLabel})</option>
              ))}
            </SelectField>
            <TextField
              label={t("Number of responses")}
              type="number"
              min={1}
              max={maxCount}
              value={amount}
              disabled={!canWrite || pending !== ""}
              onChange={(event) => setAmount(event.target.value)}
            />
            <TextField
              label={t("Date from")}
              type="date"
              value={from}
              disabled={!canWrite || pending !== ""}
              onChange={(event) => setFrom(event.target.value)}
            />
            <TextField
              label={t("Date to")}
              type="date"
              value={to}
              disabled={!canWrite || pending !== ""}
              onChange={(event) => setTo(event.target.value)}
            />
          </div>
          <p className="text-sm text-muted">
            {t("Empty dates mean the moment of creation. With both filled, completions are spread randomly across the range.")}
          </p>
          <div className="flex flex-wrap gap-2">
            <Button icon="plus" disabled={!canWrite || pending !== ""} onClick={addResponses}>
              {pending === "add" ? t("Saving…") : t("Add responses")}
            </Button>
            <Button variant="secondary" icon="trash" disabled={!canWrite || pending !== "" || count < 1} onClick={removeResponses}>
              {pending === "delete" ? t("Saving…") : t("Delete test data")}
            </Button>
          </div>
          <p className="text-sm text-muted">
            {t("Test data count: {count}. Deleting removes only those responses.", { count })}
          </p>
        </div>
      ) : null}
    </section>
  );
}