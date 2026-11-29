"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { HtmlSourceEditor } from "@/components/HtmlBlock";
import { QuestionTypePicker } from "@/components/QuestionTypePicker";
import { SurveyRunner } from "@/components/SurveyRunner";
import { api, Button, Notice } from "@/components/ui";
import { useServerSync } from "@/components/sync";
import { BRANCH_LABEL_PARTS, branchLabel, labelPartsOf } from "@/lib/branchList";
import { CHOICE_TYPES, typeLabel } from "@/lib/labels";
import { operatorsFor } from "@/lib/logic";
import { maxDiffDesign, maxDiffPerSet } from "@/lib/maxdiff";
import { noteDraftSave } from "@/lib/draftSession";
import { blankRecordingSettings } from "@/lib/recording";
import { blankOption, blankPage, blankQuestion, leadParagraph } from "@/lib/shape";
import { buttonClass, fieldClass } from "@/lib/styles";

function missingMaxDiffFeatures(question) {
  const shown = new Set(maxDiffDesign(question).sets.flat());
  return (question.options || []).some((option) => option.id && !shown.has(option.id));
}

function recordingSettingsOf(question) {
  const settings = question.settings || {};
  return {
    maxDurationSec: Number(settings.maxDurationSec) || 120,
    transcript: settings.transcript !== false,
    summary: Boolean(settings.summary),
    topicsEnabled: Boolean(settings.topicsEnabled),
    topics: Array.isArray(settings.topics) ? settings.topics : [],
  };
}

function RecordingSettings({ question, disabled, onChange }) {
  const settings = recordingSettingsOf(question);
  function patch(next) {
    onChange({ ...settings, ...next });
  }
  return (
    <div className="space-y-3">
      <label className="block text-sm">
        <span className="mb-1.5 block font-medium">Maksymalny czas (sekundy)</span>
        <input
          className={fieldClass}
          type="number"
          min={15}
          max={180}
          disabled={disabled}
          value={settings.maxDurationSec}
          onChange={(event) => patch({ maxDurationSec: Math.min(180, Math.max(15, Number(event.target.value) || 120)) })}
        />
      </label>
      <p className="text-xs text-muted">Po wysłaniu odpowiedzi nagranie trafia do magazynu. Zaznaczone analizy uruchamiają się same.</p>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5" disabled={disabled} checked={settings.transcript} onChange={(event) => patch({ transcript: event.target.checked })} />
        <span>Transkrypcja</span>
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5" disabled={disabled} checked={settings.summary} onChange={(event) => patch({ summary: event.target.checked })} />
        <span>Podsumowanie AI</span>
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5" disabled={disabled} checked={settings.topicsEnabled} onChange={(event) => patch({ topicsEnabled: event.target.checked })} />
        <span>Szukaj tematów</span>
      </label>
      {settings.topicsEnabled ? (
        <div className="space-y-2">
          {settings.topics.map((topic) => (
            <div key={topic.id} className="space-y-2 rounded-xl bg-paper p-3">
              <input
                className={fieldClass}
                disabled={disabled}
                maxLength={80}
                placeholder="Obsługa klienta"
                value={topic.name}
                onChange={(event) => patch({ topics: settings.topics.map((item) => (item.id === topic.id ? { ...item, name: event.target.value } : item)) })}
              />
              <textarea
                className={fieldClass}
                rows={2}
                disabled={disabled}
                maxLength={400}
                placeholder="Jak klient ocenia kontakt z pracownikiem"
                value={topic.description || ""}
                onChange={(event) => patch({ topics: settings.topics.map((item) => (item.id === topic.id ? { ...item, description: event.target.value } : item)) })}
              />
              {disabled ? null : (
                <Button variant="danger" onClick={() => patch({ topics: settings.topics.filter((item) => item.id !== topic.id) })}>
                  Usuń temat
                </Button>
              )}
            </div>
          ))}
          {disabled || settings.topics.length >= 8 ? null : (
            <Button
              variant="ghost"
              onClick={() => patch({ topics: [...settings.topics, { id: crypto.randomUUID(), name: "", description: "" }] })}
            >
              Dodaj temat
            </Button>
          )}
          <p className="text-xs text-muted">Na wynikach pojawi się wykres sentymentu, na przykład obsługa klienta: 0,9.</p>
        </div>
      ) : null}
    </div>
  );
}

function setsPhrase(count) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (count === 1) return "1 zestaw";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} zestawy`;
  return `${count} zestawów`;
}

function swap(list, index, direction) {
  const target = index + direction;
  if (target < 0 || target >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(index, 1);
  next.splice(target, 0, item);
  return next;
}

const nudgeClass =
  "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-sm text-muted transition hover:bg-black/5 disabled:cursor-not-allowed disabled:opacity-40";

function questionMoveState(pages, pageId, questionId) {
  const pageIndex = pages.findIndex((item) => item.id === pageId);
  const page = pages[pageIndex];
  const questionIndex = page?.questions?.findIndex((item) => item.id === questionId) ?? -1;
  if (!page || questionIndex < 0) return null;
  const atTop = questionIndex === 0;
  const atBottom = questionIndex === page.questions.length - 1;
  const hasPrev = pageIndex > 0;
  const hasNext = pageIndex < pages.length - 1;
  return {
    canUp: !atTop || hasPrev,
    canDown: !atBottom || hasNext,
    upLabel: atTop && hasPrev ? "Na poprzednią stronę" : "Wyżej",
    downLabel: atBottom && hasNext ? "Na następną stronę" : "Niżej",
    upAria: atTop && hasPrev ? "Przenieś pytanie na poprzednią stronę" : "Przesuń pytanie wyżej",
    downAria: atBottom && hasNext ? "Przenieś pytanie na następną stronę" : "Przesuń pytanie niżej",
  };
}

function moveQuestionTo(pages, questionId, targetPageId, targetIndex) {
  const sourcePageIndex = pages.findIndex((page) => page.questions.some((entry) => entry.id === questionId));
  if (sourcePageIndex < 0) return pages;
  const targetPageIndex = pages.findIndex((page) => page.id === targetPageId);
  if (targetPageIndex < 0) return pages;
  const sourceIndex = pages[sourcePageIndex].questions.findIndex((entry) => entry.id === questionId);
  if (sourcePageIndex === targetPageIndex && (targetIndex === sourceIndex || targetIndex === sourceIndex + 1)) return pages;

  const question = pages[sourcePageIndex].questions[sourceIndex];
  const insertAt = sourcePageIndex === targetPageIndex && sourceIndex < targetIndex ? targetIndex - 1 : targetIndex;
  const next = pages.map((page, index) => {
    if (index !== sourcePageIndex && index !== targetPageIndex) return page;
    const questions = page.questions.filter((entry) => entry.id !== questionId);
    if (index === targetPageIndex) questions.splice(Math.max(0, Math.min(insertAt, questions.length)), 0, question);
    return { ...page, questions };
  });
  const kept = next.filter((page) => page.questions.length > 0);
  return kept.length ? kept : pages;
}

function dropIndex(container, clientY) {
  const rows = container.querySelectorAll("[data-question-id]");
  for (let index = 0; index < rows.length; index += 1) {
    const rect = rows[index].getBoundingClientRect();
    if (clientY < rect.top + rect.height / 2) return index;
  }
  return rows.length;
}

function ExportIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" className="shrink-0">
      <path d="M12 3v12" strokeLinecap="round" />
      <path d="m7 11 5 5 5-5" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M4 21h16" strokeLinecap="round" />
    </svg>
  );
}

function GripIcon() {
  return (
    <svg width="10" height="16" viewBox="0 0 10 16" aria-hidden="true" className="shrink-0">
      <circle cx="2" cy="2.5" r="1.15" fill="currentColor" />
      <circle cx="8" cy="2.5" r="1.15" fill="currentColor" />
      <circle cx="2" cy="8" r="1.15" fill="currentColor" />
      <circle cx="8" cy="8" r="1.15" fill="currentColor" />
      <circle cx="2" cy="13.5" r="1.15" fill="currentColor" />
      <circle cx="8" cy="13.5" r="1.15" fill="currentColor" />
    </svg>
  );
}

function ItemEditor({ items, onChange, addLabel, min = 2, disabled = false }) {
  return (
    <div className="space-y-2">
      {items.map((item, index) => (
        <div key={item.id} className="flex gap-1">
          <input
            className={fieldClass}
            value={item.label}
            maxLength={300}
            disabled={disabled}
            aria-label={`${addLabel} ${index + 1}`}
            onChange={(event) => onChange(items.map((entry, itemIndex) => (itemIndex === index ? { ...entry, label: event.target.value } : entry)))}
          />
          <Button variant="ghost" aria-label="Przesuń wyżej" disabled={disabled || index === 0} onClick={() => onChange(swap(items, index, -1))}>
            ↑
          </Button>
          <Button variant="ghost" aria-label="Przesuń niżej" disabled={disabled || index === items.length - 1} onClick={() => onChange(swap(items, index, 1))}>
            ↓
          </Button>
          <Button variant="danger" disabled={disabled || items.length <= min} onClick={() => onChange(items.filter((_, itemIndex) => itemIndex !== index))}>
            Usuń
          </Button>
        </div>
      ))}
      {disabled ? null : (
        <Button variant="secondary" onClick={() => onChange([...items, blankOption(`${addLabel} ${items.length + 1}`)])}>
          Dodaj
        </Button>
      )}
    </div>
  );
}

function branchPhrase(count) {
  const mod10 = count % 10;
  const mod100 = count % 100;
  if (count === 1) return "1 oddział";
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return `${count} oddziały`;
  return `${count} oddziałów`;
}

function labelPartSettings(question, id, checked) {
  const current = labelPartsOf(question.settings);
  if (!checked && current.length === 1) return question.settings;
  const next = BRANCH_LABEL_PARTS.map((part) => part.id).filter((partId) => (partId === id ? checked : current.includes(partId)));
  const settings = { ...question.settings };
  if (next.length === BRANCH_LABEL_PARTS.length) delete settings.labelParts;
  else settings.labelParts = next;
  return settings;
}

function editorPages(survey, canWrite) {
  const source = survey.pages || [];
  if (!canWrite) return { pages: source, inserted: false };
  const pages = leadParagraph(source, survey.title, survey.description);
  return { pages, inserted: pages[0]?.questions?.[0]?.id !== source[0]?.questions?.[0]?.id };
}

export function Builder({ survey, canWrite, aiEnabled, branches = [] }) {
  const boot = useRef(null);
  if (!boot.current) boot.current = editorPages(survey, canWrite);
  const [pages, setPages] = useState(boot.current.pages);
  const [pageId, setPageId] = useState(boot.current.pages[0]?.id || "");
  const [questionId, setQuestionId] = useState(boot.current.pages[0]?.questions?.[0]?.id || "");
  const [preview, setPreview] = useState(false);
  const [previewKey, setPreviewKey] = useState(0);
  const [saveState, setSaveState] = useState("");
  const [suggestion, setSuggestion] = useState(null);
  const [aiError, setAiError] = useState("");
  const [aiPending, setAiPending] = useState(false);
  const [dragId, setDragId] = useState("");
  const [dropAt, setDropAt] = useState(null);
  const skipSave = useRef(!boot.current.inserted);
  const pagesRef = useRef(pages);
  const dragRef = useRef("");
  pagesRef.current = pages;
  const page = pages.find((item) => item.id === pageId) || pages[0];
  const question = page?.questions?.find((item) => item.id === questionId) || page?.questions?.[0];

  useServerSync(JSON.stringify(survey.pages || []), () => {
    const next = editorPages(survey, canWrite);
    skipSave.current = !next.inserted;
    setPages(next.pages);
    setPageId((current) => (next.pages.some((item) => item.id === current) ? current : next.pages[0]?.id || ""));
    setQuestionId((current) => {
      const exists = next.pages.some((item) => item.questions?.some((entry) => entry.id === current));
      return exists ? current : next.pages[0]?.questions?.[0]?.id || "";
    });
  });

  useEffect(() => {
    if (!canWrite) return undefined;
    if (skipSave.current) {
      skipSave.current = false;
      return undefined;
    }
    setSaveState("Zapisywanie…");
    const timer = setTimeout(async () => {
      try {
        const data = await api(`/api/surveys/${survey.id}`, { method: "PATCH", body: { pages } });
        noteDraftSave(survey.id, { dirty: data.hasUnpublishedChanges, previewUrl: data.previewUrl });
        setSaveState("Zapisano");
      } catch (error) {
        setSaveState(error.message);
      }
    }, 700);
    return () => clearTimeout(timer);
  }, [pages, canWrite, survey.id]);

  function updatePage(id, patch) {
    setPages((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  function updateQuestion(id, patch) {
    setPages((current) =>
      current.map((item) => ({
        ...item,
        questions: item.questions.map((entry) => (entry.id === id ? { ...entry, ...patch } : entry)),
      }))
    );
  }

  function changeType(current, type) {
    const next = { ...current, type };
    if (CHOICE_TYPES.has(type) && (next.options || []).length < 2) {
      next.options = [blankOption("Opcja 1"), blankOption("Opcja 2")];
    }
    if (type === "matrix") {
      if (!next.rows?.length) next.rows = [blankOption("Wiersz 1"), blankOption("Wiersz 2")];
      if (!next.columns || next.columns.length < 2) next.columns = [blankOption("Źle"), blankOption("Średnio"), blankOption("Dobrze")];
    }
    if (type === "rating") next.settings = { max: next.settings?.max || 5 };
    if (type === "maxdiff") {
      const options = [...(next.options || [])];
      const target = options.length ? Math.max(3, options.length) : 6;
      while (options.length < target) options.push(blankOption(`Cecha ${options.length + 1}`));
      next.options = options;
      next.settings = { perSet: maxDiffPerSet(options.length, next.settings?.perSet || 4) };
    }
    if (type === "branch") {
      next.options = [];
      next.rows = [];
      next.columns = [];
      next.settings = { geolocation: false, showAll: false };
    }
    if (type === "audio" || type === "video") {
      next.options = [];
      next.rows = [];
      next.columns = [];
      if (current.type !== "audio" && current.type !== "video") next.settings = blankRecordingSettings();
    }
    if (type === "html" || type === "text") {
      next.options = [];
      next.rows = [];
      next.columns = [];
      next.settings = type === "html" ? { html: "", css: "", js: "" } : {};
      next.required = false;
      next.logic = [];
      const untitled = !String(next.title || "").trim() || next.title === "Nowe pytanie" || next.title === "Pytanie" || next.title === "HTML";
      if (type === "html" && untitled) next.title = "HTML";
      if (type === "text" && untitled) next.title = "";
      updateQuestion(current.id, next);
      return;
    }
    const operators = operatorsFor(type);
    next.logic = (current.logic || []).map((rule) => ({
      ...rule,
      operator: operators.some((item) => item.id === rule.operator) ? rule.operator : operators[0].id,
      value: "",
    }));
    updateQuestion(current.id, next);
  }

  function placeQuestion(questionId, targetPageId, targetIndex) {
    const next = moveQuestionTo(pagesRef.current, questionId, targetPageId, targetIndex);
    pagesRef.current = next;
    const host = next.find((item) => item.questions.some((entry) => entry.id === questionId));
    setPages(next);
    if (host) setPageId(host.id);
    setQuestionId(questionId);
  }

  function shiftQuestion(questionId, direction) {
    const current = pagesRef.current;
    const pageIndex = current.findIndex((item) => item.questions.some((entry) => entry.id === questionId));
    if (pageIndex < 0) return;
    const source = current[pageIndex];
    const questionIndex = source.questions.findIndex((entry) => entry.id === questionId);
    if (direction < 0 && questionIndex > 0) {
      placeQuestion(questionId, source.id, questionIndex - 1);
      return;
    }
    if (direction > 0 && questionIndex < source.questions.length - 1) {
      placeQuestion(questionId, source.id, questionIndex + 2);
      return;
    }
    const other = current[pageIndex + direction];
    if (!other) return;
    placeQuestion(questionId, other.id, direction < 0 ? other.questions.length : 0);
  }

  function beginQuestionDrag(event, pageIdToSelect, questionId) {
    if (event.target instanceof Element && event.target.closest("[data-nudge]")) {
      event.preventDefault();
      return;
    }
    dragRef.current = questionId;
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", questionId);
    requestAnimationFrame(() => {
      if (dragRef.current !== questionId) return;
      setDragId(questionId);
      setPageId(pageIdToSelect);
      setQuestionId(questionId);
    });
  }

  function endQuestionDrag() {
    dragRef.current = "";
    setDragId("");
    setDropAt(null);
  }

  function onPageDragOver(event) {
    if (!dragRef.current) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = "move";
    const targetPageId = event.currentTarget.getAttribute("data-page-id");
    if (!targetPageId) return;
    const index = dropIndex(event.currentTarget, event.clientY);
    setDropAt((current) => (current && current.pageId === targetPageId && current.index === index ? current : { pageId: targetPageId, index }));
  }

  function onPageDrop(event) {
    event.preventDefault();
    const questionId = event.dataTransfer.getData("text/plain") || dragRef.current;
    const targetPageId = event.currentTarget.getAttribute("data-page-id");
    if (!questionId || !targetPageId) return;
    placeQuestion(questionId, targetPageId, dropIndex(event.currentTarget, event.clientY));
    dragRef.current = "";
    setDragId("");
    setDropAt(null);
  }

  const liveSurvey = { ...survey, pages };
  const move = page && question ? questionMoveState(pages, page.id, question.id) : null;

  if (preview) {
    return (
      <div className="space-y-3">
        <Button variant="secondary" onClick={() => setPreview(false)}>
          Wróć do edycji
        </Button>
        <SurveyRunner key={previewKey} survey={liveSurvey} mode="preview" embedded branches={branches} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted" aria-live="polite">
          {saveState === "Zapisano" ? "Wszystkie zmiany zapisane" : saveState}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <a className={buttonClass("secondary")} href={`/api/surveys/${survey.id}/structure`}>
            <ExportIcon />
            Eksportuj pytania
          </a>
          <Button
            variant="secondary"
            onClick={() => {
              setPreviewKey((value) => value + 1);
              setPreview(true);
            }}
          >
            Podgląd
          </Button>
        </div>
      </div>
      <div className="grid items-start gap-4 xl:grid-cols-[240px_minmax(0,1fr)_300px]">
        <aside className="rounded-2xl border border-line bg-card p-3">
          <div className="space-y-3">
            {pages.map((item, index) => (
              <div
                key={item.id}
                data-page-id={item.id}
                className={`rounded-xl p-2 ${item.id === page?.id ? "bg-paper" : ""} ${dragId && dropAt?.pageId === item.id ? "ring-1 ring-accent" : ""}`}
                onDragOver={canWrite ? onPageDragOver : undefined}
                onDrop={canWrite ? onPageDrop : undefined}
              >
                <div className="flex gap-1">
                  <button type="button" className="min-w-0 flex-1 truncate px-1 text-left text-sm font-medium" onClick={() => { setPageId(item.id); setQuestionId(item.questions[0]?.id || ""); }}>
                    {item.title || `Strona ${index + 1}`}
                  </button>
                  {canWrite ? (
                    <>
                      <button type="button" className={nudgeClass} aria-label="Przesuń stronę wyżej" disabled={index === 0} onClick={() => setPages(swap(pages, index, -1))}>↑</button>
                      <button type="button" className={nudgeClass} aria-label="Przesuń stronę niżej" disabled={index === pages.length - 1} onClick={() => setPages(swap(pages, index, 1))}>↓</button>
                    </>
                  ) : null}
                </div>
                <div className="mt-2 space-y-1">
                  {item.questions.map((entry, questionIndex) => {
                    const shift = questionMoveState(pages, item.id, entry.id);
                    const selected = entry.id === question?.id;
                    const markBefore = dragId && dropAt?.pageId === item.id && dropAt.index === questionIndex;
                    const markAfter = dragId && dropAt?.pageId === item.id && dropAt.index === item.questions.length && questionIndex === item.questions.length - 1;
                    return (
                      <div
                        key={entry.id}
                        data-question-id={entry.id}
                        draggable={canWrite}
                        onDragStart={canWrite ? (event) => beginQuestionDrag(event, item.id, entry.id) : undefined}
                        onDragEnd={canWrite ? endQuestionDrag : undefined}
                        className={`flex items-center gap-0.5 rounded-lg ${canWrite ? "cursor-grab active:cursor-grabbing" : ""} ${selected ? "bg-accent-soft text-ink" : "text-muted hover:bg-paper"} ${dragId === entry.id ? "opacity-40" : ""} ${markBefore ? "shadow-[inset_0_2px_0_0_#5d16cd]" : ""} ${markAfter ? "shadow-[inset_0_-2px_0_0_#5d16cd]" : ""}`}
                      >
                          {canWrite ? (
                            <span aria-hidden="true" className="flex h-8 w-5 shrink-0 items-center justify-center">
                              <GripIcon />
                            </span>
                          ) : null}
                          <button
                            type="button"
                            draggable={canWrite}
                            onDragStart={canWrite ? (event) => beginQuestionDrag(event, item.id, entry.id) : undefined}
                            onDragEnd={canWrite ? endQuestionDrag : undefined}
                            onClick={() => { setPageId(item.id); setQuestionId(entry.id); }}
                            className="min-w-0 flex-1 cursor-grab rounded-lg px-1 py-1.5 text-left text-sm active:cursor-grabbing"
                          >
                            <span className="block truncate">{entry.type === "text" ? entry.title || "Paragraf" : entry.title || "Pytanie"}</span>
                            <span className="block truncate text-xs opacity-70">{typeLabel(entry.type)}</span>
                          </button>
                          {canWrite && shift ? (
                            <>
                              <button type="button" data-nudge="" className={nudgeClass} aria-label={shift.upAria} disabled={!shift.canUp} onClick={() => shiftQuestion(entry.id, -1)}>↑</button>
                              <button type="button" data-nudge="" className={nudgeClass} aria-label={shift.downAria} disabled={!shift.canDown} onClick={() => shiftQuestion(entry.id, 1)}>↓</button>
                            </>
                          ) : null}
                      </div>
                    );
                  })}
                </div>
                {canWrite ? (
                  <Button
                    className="mt-1 w-full"
                    onClick={() => {
                      const created = blankQuestion("single");
                      updatePage(item.id, { questions: [...item.questions, created] });
                      setPageId(item.id);
                      setQuestionId(created.id);
                    }}
                  >
                    Dodaj pytanie
                  </Button>
                ) : null}
              </div>
            ))}
          </div>
          {canWrite ? (
            <Button
              variant="secondary"
              className="mt-3 w-full"
              onClick={() => {
                const created = blankPage(pages.length + 1);
                setPages([...pages, created]);
                setPageId(created.id);
                setQuestionId(created.questions[0].id);
              }}
            >
              Dodaj stronę
            </Button>
          ) : null}
        </aside>

        {page && question ? (
          <section className="rounded-2xl border border-line bg-card p-5">
            <div className="space-y-3">
              {question.type === "html" ? (
                <HtmlSourceEditor key={question.id} settings={question.settings} disabled={!canWrite} onChange={(settings) => updateQuestion(question.id, { settings })} />
              ) : question.type === "text" ? (
                <>
                  <p className="text-sm text-muted">Tytuł i opis są opcjonalne. Możesz podać tylko jeden z nich.</p>
                  <label className="block text-sm">
                    <span className="mb-1.5 block font-medium">Tytuł</span>
                    <textarea className={`${fieldClass} text-base font-medium`} rows={2} value={question.title} disabled={!canWrite} maxLength={500} placeholder="Opcjonalny" onChange={(event) => updateQuestion(question.id, { title: event.target.value })} />
                  </label>
                  <label className="block text-sm">
                    <span className="mb-1.5 block font-medium">Opis</span>
                    <textarea className={fieldClass} rows={3} value={question.description || ""} disabled={!canWrite} maxLength={4000} placeholder="Opcjonalny" onChange={(event) => updateQuestion(question.id, { description: event.target.value })} />
                  </label>
                </>
              ) : (
                <>
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium">Treść pytania</span>
                <textarea className={`${fieldClass} text-base font-medium`} rows={3} value={question.title} disabled={!canWrite} maxLength={500} onChange={(event) => updateQuestion(question.id, { title: event.target.value })} />
              </label>
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium">Dopisek</span>
                <textarea className={fieldClass} rows={2} value={question.description || ""} disabled={!canWrite} maxLength={1000} onChange={(event) => updateQuestion(question.id, { description: event.target.value })} />
              </label>
              {CHOICE_TYPES.has(question.type) || question.type === "maxdiff" ? (
                <div>
                  <p className="mb-2 text-sm font-medium">{question.type === "maxdiff" ? "Cechy" : "Opcje"}</p>
                  <ItemEditor
                    items={question.options || []}
                    addLabel={question.type === "maxdiff" ? "Cecha" : "Opcja"}
                    min={question.type === "maxdiff" ? 3 : 2}
                    disabled={!canWrite}
                    onChange={(options) => {
                      const patch = { options };
                      if (question.type === "maxdiff") patch.settings = { perSet: maxDiffPerSet(options.length, question.settings?.perSet) };
                      updateQuestion(question.id, patch);
                    }}
                  />
                </div>
              ) : null}
              {question.type === "matrix" ? (
                <div className="grid gap-4 md:grid-cols-2">
                  <div>
                    <p className="mb-2 text-sm font-medium">Wiersze</p>
                    <ItemEditor items={question.rows || []} addLabel="Wiersz" min={1} disabled={!canWrite} onChange={(rows) => updateQuestion(question.id, { rows })} />
                  </div>
                  <div>
                    <p className="mb-2 text-sm font-medium">Kolumny</p>
                    <ItemEditor items={question.columns || []} addLabel="Kolumna" disabled={!canWrite} onChange={(columns) => updateQuestion(question.id, { columns })} />
                  </div>
                </div>
              ) : null}
                </>
              )}
              {canWrite ? (
                <div className="flex flex-wrap gap-2">
                  {move ? (
                    <>
                      <Button variant="secondary" aria-label={move.upAria} disabled={!move.canUp} onClick={() => shiftQuestion(question.id, -1)}>
                        {move.upLabel}
                      </Button>
                      <Button variant="secondary" aria-label={move.downAria} disabled={!move.canDown} onClick={() => shiftQuestion(question.id, 1)}>
                        {move.downLabel}
                      </Button>
                    </>
                  ) : null}
                  {page.questions.length > 1 ? (
                    <Button
                      variant="danger"
                      onClick={() => {
                        if (!window.confirm("Usunąć to pytanie?")) return;
                        const questions = page.questions.filter((entry) => entry.id !== question.id);
                        updatePage(page.id, { questions });
                        setQuestionId(questions[0].id);
                      }}
                    >
                      Usuń pytanie
                    </Button>
                  ) : null}
                  {pages.length > 1 ? (
                    <Button
                      variant="ghost"
                      onClick={() => {
                        if (!window.confirm("Usunąć tę stronę razem z pytaniami?")) return;
                        const nextPages = pages.filter((item) => item.id !== page.id);
                        setPages(nextPages);
                        setPageId(nextPages[0].id);
                        setQuestionId(nextPages[0].questions[0].id);
                      }}
                    >
                      Usuń stronę
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </div>
          </section>
        ) : null}

        {question ? (
          <aside className="space-y-4 rounded-2xl border border-line bg-card p-4">
            <QuestionTypePicker value={question.type} disabled={!canWrite} onChange={(type) => changeType(question, type)} />
            {question.type !== "html" && question.type !== "text" ? (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" disabled={!canWrite} checked={Boolean(question.required)} onChange={(event) => updateQuestion(question.id, { required: event.target.checked })} />
                Wymagane
              </label>
            ) : null}
            {question.type === "audio" || question.type === "video" ? (
              <RecordingSettings question={question} disabled={!canWrite} onChange={(settings) => updateQuestion(question.id, { settings })} />
            ) : null}
            {question.type === "rating" ? (
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium">Skala do</span>
                <input className={fieldClass} type="number" min={3} max={10} disabled={!canWrite} value={question.settings?.max || 5} onChange={(event) => updateQuestion(question.id, { settings: { max: Number(event.target.value) } })} />
              </label>
            ) : null}
            {question.type === "maxdiff" ? (
              <div className="space-y-2">
                <label className="block text-sm">
                  <span className="mb-1.5 block font-medium">Cech w zestawie</span>
                  <input
                    className={fieldClass}
                    type="number"
                    min={2}
                    max={5}
                    disabled={!canWrite}
                    value={question.settings?.perSet || 4}
                    onChange={(event) => updateQuestion(question.id, { settings: { perSet: maxDiffPerSet((question.options || []).length, event.target.value) } })}
                  />
                </label>
                <p className="text-xs text-muted">
                  Respondent zobaczy {setsPhrase(maxDiffDesign(question).sets.length)} i w każdym wskaże najważniejszą oraz najmniej ważną cechę.
                  {missingMaxDiffFeatures(question) ? " Zwiększ liczbę cech w zestawie albo skróć listę, żeby każda cecha pojawiła się w zestawach." : ""}
                </p>
              </div>
            ) : null}
            {question.type === "branch" ? (
              <div className="space-y-3">
                {branches.length ? (
                  <p className="text-xs text-muted">Aktywny katalog liczy {branchPhrase(branches.length)}.</p>
                ) : (
                  <p className="text-xs text-muted">
                    Dodaj oddziały w{" "}
                    <Link href="/ustawienia/oddzialy" className="font-medium text-accent-dark underline">
                      ustawieniach firmy
                    </Link>
                    , żeby respondent mógł je wybrać.
                  </p>
                )}
                <div className="space-y-2">
                  <p className="text-sm font-medium">Podpowiedź</p>
                  {BRANCH_LABEL_PARTS.map((part) => {
                    const parts = labelPartsOf(question.settings);
                    const checked = parts.includes(part.id);
                    return (
                      <label key={part.id} className="flex items-start gap-2 text-sm">
                        <input
                          type="checkbox"
                          className="mt-0.5"
                          disabled={!canWrite || (checked && parts.length === 1)}
                          checked={checked}
                          onChange={(event) => updateQuestion(question.id, { settings: labelPartSettings(question, part.id, event.target.checked) })}
                        />
                        <span>{part.label}</span>
                      </label>
                    );
                  })}
                  {branches.length ? (
                    <p className="text-xs text-muted">
                      Na przykład: {branchLabel(branches.find((branch) => branchLabel(branch, labelPartsOf(question.settings))) || branches[0], labelPartsOf(question.settings))}
                    </p>
                  ) : null}
                </div>
                <label className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    disabled={!canWrite}
                    checked={Boolean(question.settings?.showAll)}
                    onChange={(event) => updateQuestion(question.id, { settings: { ...question.settings, showAll: event.target.checked } })}
                  />
                  <span>Pokaż od razu wszystkie oddziały</span>
                </label>
                <p className="text-xs text-muted">Domyślnie respondent szuka oddziału w polu z podpowiedziami.</p>
                <label className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    disabled={!canWrite || !branches.some((branch) => branch.lat != null && branch.lng != null)}
                    checked={Boolean(question.settings?.geolocation)}
                    onChange={(event) => updateQuestion(question.id, { settings: { ...question.settings, geolocation: event.target.checked } })}
                  />
                  <span>Pozwól użyć geolokalizacji</span>
                </label>
                <p className="text-xs text-muted">
                  {branches.some((branch) => branch.lat != null && branch.lng != null)
                    ? "Po zgodzie lista ustawi się od najbliższego oddziału."
                    : "Geolokalizacja włączy się, gdy aktywny plik będzie miał współrzędne."}
                </p>
              </div>
            ) : null}
            {question.type === "number" ? (
              <div className="grid grid-cols-2 gap-2">
                <label className="block text-sm">
                  <span className="mb-1.5 block font-medium">Minimum</span>
                  <input className={fieldClass} type="number" disabled={!canWrite} value={question.settings?.min ?? ""} onChange={(event) => updateQuestion(question.id, { settings: { ...question.settings, min: event.target.value } })} />
                </label>
                <label className="block text-sm">
                  <span className="mb-1.5 block font-medium">Maksimum</span>
                  <input className={fieldClass} type="number" disabled={!canWrite} value={question.settings?.max ?? ""} onChange={(event) => updateQuestion(question.id, { settings: { ...question.settings, max: event.target.value } })} />
                </label>
              </div>
            ) : null}
            {operatorsFor(question.type).length ? (
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="text-sm font-medium">Logika</p>
                {canWrite ? (
                  <Button
                    variant="ghost"
                    onClick={() =>
                      updateQuestion(question.id, {
                        logic: [...(question.logic || []), { id: crypto.randomUUID(), operator: operatorsFor(question.type)[0].id, value: "", action: "end", targetId: "" }],
                      })
                    }
                  >
                    Dodaj regułę
                  </Button>
                ) : null}
              </div>
              <p className="mt-1 text-xs text-muted">Pierwsza pasująca reguła wygrywa.</p>
              <div className="mt-3 space-y-3">
                {(question.logic || []).map((rule) => (
                  <div key={rule.id} className="space-y-2 rounded-xl bg-paper p-3">
                    <select className={fieldClass} disabled={!canWrite} value={rule.operator} onChange={(event) => updateQuestion(question.id, { logic: question.logic.map((entry) => (entry.id === rule.id ? { ...entry, operator: event.target.value, value: "" } : entry)) })}>
                      {operatorsFor(question.type).map((item) => (
                        <option key={item.id} value={item.id}>{item.label}</option>
                      ))}
                    </select>
                    {rule.operator === "selected" ? (
                      <select className={fieldClass} disabled={!canWrite} value={rule.value} onChange={(event) => updateQuestion(question.id, { logic: question.logic.map((entry) => (entry.id === rule.id ? { ...entry, value: event.target.value } : entry)) })}>
                        <option value="">Wybierz opcję</option>
                        {(question.options || []).map((option) => (
                          <option key={option.id} value={option.id}>{option.label}</option>
                        ))}
                      </select>
                    ) : null}
                    {rule.operator !== "selected" && rule.operator !== "not_empty" ? (
                      <input
                        className={fieldClass}
                        disabled={!canWrite}
                        type={["gte", "lte", "equals"].includes(rule.operator) && ["rating", "nps", "number"].includes(question.type) ? "number" : question.type === "date" ? "date" : "text"}
                        value={rule.value}
                        onChange={(event) => updateQuestion(question.id, { logic: question.logic.map((entry) => (entry.id === rule.id ? { ...entry, value: event.target.value } : entry)) })}
                      />
                    ) : null}
                    <select className={fieldClass} disabled={!canWrite} value={rule.action} onChange={(event) => updateQuestion(question.id, { logic: question.logic.map((entry) => (entry.id === rule.id ? { ...entry, action: event.target.value, targetId: "" } : entry)) })}>
                      <option value="end">Zakończ ankietę</option>
                      <option value="goto_page">Przejdź do strony</option>
                      <option value="goto_question">Przejdź do pytania</option>
                    </select>
                    {rule.action === "goto_page" ? (
                      <select className={fieldClass} disabled={!canWrite} value={rule.targetId} onChange={(event) => updateQuestion(question.id, { logic: question.logic.map((entry) => (entry.id === rule.id ? { ...entry, targetId: event.target.value } : entry)) })}>
                        <option value="">Wybierz stronę</option>
                        {pages.map((item) => (
                          <option key={item.id} value={item.id}>{item.title}</option>
                        ))}
                      </select>
                    ) : null}
                    {rule.action === "goto_question" ? (
                      <select className={fieldClass} disabled={!canWrite} value={rule.targetId} onChange={(event) => updateQuestion(question.id, { logic: question.logic.map((entry) => (entry.id === rule.id ? { ...entry, targetId: event.target.value } : entry)) })}>
                        <option value="">Wybierz pytanie</option>
                        {pages.flatMap((item) => item.questions.map((entry) => (
                          <option key={entry.id} value={entry.id}>{item.title}: {entry.type === "text" ? entry.title || "Paragraf" : entry.title || "Pytanie"}</option>
                        )))}
                      </select>
                    ) : null}
                    {canWrite ? (
                      <Button variant="danger" onClick={() => updateQuestion(question.id, { logic: question.logic.filter((entry) => entry.id !== rule.id) })}>
                        Usuń regułę
                      </Button>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
            ) : null}
            {aiEnabled && canWrite && question.type !== "html" && question.type !== "text" ? (
              <div className="space-y-2 border-t border-line pt-4">
                <Button
                  variant="secondary"
                  disabled={aiPending}
                  onClick={async () => {
                    setAiPending(true);
                    setAiError("");
                    try {
                      const data = await api(`/api/surveys/${survey.id}/ai/question`, { method: "POST", body: { question } });
                      const options = data.suggestion.options || [];
                      const usesOptions = CHOICE_TYPES.has(question.type) || question.type === "maxdiff";
                      setSuggestion({
                        questionId: question.id,
                        ...data.suggestion,
                        replacesLogic: usesOptions && options.length !== (question.options || []).length,
                      });
                    } catch (error) {
                      setAiError(error.message);
                    } finally {
                      setAiPending(false);
                    }
                  }}
                >
                  {aiPending ? "Poprawianie…" : "Ulepsz pytanie"}
                </Button>
                <Notice>{aiError}</Notice>
                {suggestion?.questionId === question.id ? (
                  <div className="space-y-2 rounded-xl bg-accent-soft p-3 text-sm">
                    <p className="font-medium">{suggestion.title}</p>
                    {suggestion.description ? <p className="text-muted">{suggestion.description}</p> : null}
                    {suggestion.options?.length ? <p>{suggestion.options.join(" · ")}</p> : null}
                    {suggestion.replacesLogic ? <p className="text-xs">Nowe opcje zastąpią obecne, a reguły tego pytania zostaną usunięte.</p> : null}
                    <div className="flex gap-2">
                      <Button
                        onClick={() => {
                          const patch = { title: suggestion.title, description: suggestion.description || "" };
                          const usesOptions = CHOICE_TYPES.has(question.type) || question.type === "maxdiff";
                          const minOptions = question.type === "maxdiff" ? 3 : 2;
                          if (usesOptions && suggestion.options?.length >= minOptions) {
                            if (suggestion.options.length === question.options.length) {
                              patch.options = question.options.map((option, index) => ({ ...option, label: suggestion.options[index] }));
                            } else {
                              patch.options = suggestion.options.map((label) => blankOption(label));
                              patch.logic = [];
                            }
                            if (question.type === "maxdiff") patch.settings = { perSet: maxDiffPerSet(patch.options.length, question.settings?.perSet) };
                          }
                          updateQuestion(question.id, patch);
                          setSuggestion(null);
                        }}
                      >
                        Zastosuj
                      </Button>
                      <Button variant="secondary" onClick={() => setSuggestion(null)}>Odrzuć</Button>
                    </div>
                  </div>
                ) : null}
              </div>
            ) : null}
          </aside>
        ) : null}
      </div>
    </div>
  );
}
