"use client";

import { useState } from "react";
import { BranchPicker } from "@/components/BranchPicker";
import { Icon } from "@/components/icons";
import { FileUpload } from "@/components/FileUpload";
import { HtmlBlock } from "@/components/HtmlBlock";
import { MediaCapture } from "@/components/MediaCapture";
import { chromeText, interpolate } from "@/lib/i18n";
import { maxDiffDesign } from "@/lib/maxdiff";

function polish(key, vars) {
  return interpolate(chromeText(key), vars);
}

export function QuestionInput({
  question,
  value,
  onChange,
  error,
  primary,
  branches = [],
  t = polish,
  mode = "live",
  slug = "",
  recipientToken = "",
  locale = "",
  onBusy,
  probeActive = false,
  probeWaiting = false,
  probeDraft = "",
  onProbeDraft,
}) {
  if (question.type === "html") return <HtmlBlock question={question} />;
  if (question.type === "text") {
    const title = String(question.title || "").trim();
    const description = String(question.description || "").trim();
    if (!title && !description) return null;
    return (
      <div className="space-y-2">
        {title ? <h2 className="text-lg font-semibold">{title}</h2> : null}
        {description ? <p className="text-sm leading-6 opacity-80">{description}</p> : null}
      </div>
    );
  }

  if (question.type === "audio" || question.type === "video") {
    return (
      <fieldset className="space-y-3">
        <legend className="text-base font-semibold">
          {question.title}
          {question.required ? <span className="ml-1 text-rose-600">*</span> : null}
        </legend>
        {question.description ? <p className="text-sm opacity-75">{question.description}</p> : null}
        <MediaCapture question={question} value={value} onChange={onChange} onBusy={onBusy} primary={primary} slug={slug} mode={mode} recipientToken={recipientToken} locale={locale} t={t} />
        {error ? <p className="text-sm text-rose-600">{error}</p> : null}
      </fieldset>
    );
  }

  if (question.type === "file") {
    return (
      <fieldset className="space-y-3">
        <legend className="text-base font-semibold">
          {question.title}
          {question.required ? <span className="ml-1 text-rose-600">*</span> : null}
        </legend>
        {question.description ? <p className="text-sm opacity-75">{question.description}</p> : null}
        <FileUpload question={question} value={value} onChange={onChange} onBusy={onBusy} primary={primary} slug={slug} mode={mode} recipientToken={recipientToken} locale={locale} t={t} />
        {error ? <p className="text-sm text-rose-600">{error}</p> : null}
      </fieldset>
    );
  }

  const choice = (selected) => ({
    borderColor: selected ? primary : "color-mix(in srgb, currentColor 16%, transparent)",
    background: selected ? `color-mix(in srgb, ${primary} 10%, transparent)` : "transparent",
  });

  return (
    <fieldset className="space-y-3">
      <legend className="text-base font-semibold">
        {question.title}
        {question.required ? <span className="ml-1 text-rose-600">*</span> : null}
      </legend>
      {question.description ? <p className="text-sm opacity-75">{question.description}</p> : null}

      {question.type === "single" || question.type === "multi" ? (
        <div className="space-y-2">
          {(question.options || []).map((option) => {
            const selected = question.type === "multi" ? (value || []).includes(option.id) : value === option.id;
            return (
              <label key={option.id} className="flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2.5 text-sm" style={choice(selected)}>
                <input
                  type={question.type === "multi" ? "checkbox" : "radio"}
                  name={question.id}
                  checked={selected}
                  onChange={() => {
                    if (question.type === "multi") {
                      const current = Array.isArray(value) ? value : [];
                      onChange(selected ? current.filter((id) => id !== option.id) : [...current, option.id]);
                    } else {
                      onChange(option.id);
                    }
                  }}
                />
                <span>{option.label}</span>
              </label>
            );
          })}
        </div>
      ) : null}

      {question.type === "branch" ? (
        <BranchPicker
          branches={branches}
          value={typeof value === "string" ? value : ""}
          onChange={onChange}
          showAll={Boolean(question.settings?.showAll)}
          geolocation={Boolean(question.settings?.geolocation)}
          labelParts={question.settings?.labelParts}
          primary={primary}
          t={t}
        />
      ) : null}

      {question.type === "dropdown" ? (
        <select
          className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm"
          style={{ borderColor: "color-mix(in srgb, currentColor 18%, transparent)" }}
          value={value || ""}
          onChange={(event) => onChange(event.target.value)}
        >
          <option value="">{t("chrome.choose")}</option>
          {(question.options || []).map((option) => (
            <option key={option.id} value={option.id}>
              {option.label}
            </option>
          ))}
        </select>
      ) : null}

      {question.type === "short_text" || question.type === "email" || question.type === "number" || question.type === "date" ? (
        <input
          className="w-full rounded-lg border bg-transparent px-3 py-2 text-sm"
          style={{ borderColor: "color-mix(in srgb, currentColor 18%, transparent)" }}
          type={question.type === "short_text" ? "text" : question.type}
          inputMode={question.type === "number" ? "decimal" : undefined}
          min={question.type === "number" ? question.settings?.min : undefined}
          max={question.type === "number" ? question.settings?.max : undefined}
          value={value ?? ""}
          onChange={(event) => onChange(question.type === "number" && event.target.value !== "" ? Number(event.target.value) : event.target.value)}
        />
      ) : null}

      {question.type === "long_text" ? (
        <textarea
          className="min-h-28 w-full rounded-lg border bg-transparent px-3 py-2 text-sm"
          style={{ borderColor: "color-mix(in srgb, currentColor 18%, transparent)" }}
          value={value || ""}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : null}

      {question.type === "probe" ? (
        <ProbeField
          value={value}
          onChange={onChange}
          primary={primary}
          t={t}
          active={probeActive}
          waiting={probeWaiting}
          draft={probeDraft}
          onDraft={onProbeDraft}
        />
      ) : null}

      {question.type === "rating" || question.type === "nps" ? (
        <div>
          <div className="flex flex-wrap gap-2">
            {scale(question).map((score) => {
              const selected = Number(value) === score;
              return (
                <button
                  key={score}
                  type="button"
                  className="h-10 min-w-10 rounded-lg border px-2 text-sm font-medium"
                  style={choice(selected)}
                  onClick={() => onChange(score)}
                >
                  {score}
                </button>
              );
            })}
          </div>
          {question.type === "nps" ? (
            <div className="mt-2 flex justify-between text-xs opacity-70">
              <span>{t("chrome.nps_low")}</span>
              <span>{t("chrome.nps_high")}</span>
            </div>
          ) : null}
        </div>
      ) : null}

      {question.type === "matrix" ? (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr>
                <th className="p-2 text-left font-medium" />
                {(question.columns || []).map((column) => (
                  <th key={column.id} className="p-2 text-center font-medium">
                    {column.label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {(question.rows || []).map((row) => (
                <tr key={row.id} className="border-t" style={{ borderColor: "color-mix(in srgb, currentColor 12%, transparent)" }}>
                  <th className="p-2 text-left font-medium">{row.label}</th>
                  {(question.columns || []).map((column) => (
                    <td key={column.id} className="p-2 text-center">
                      <input
                        type="radio"
                        name={`${question.id}-${row.id}`}
                        checked={value?.[row.id] === column.id}
                        onChange={() => onChange({ ...(value || {}), [row.id]: column.id })}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : null}

      {question.type === "maxdiff" ? (
        <MaxDiffInput question={question} value={value} onChange={onChange} choice={choice} t={t} />
      ) : null}

      {question.type === "ranking" ? (
        <ol className="space-y-2">
          {(value || question.options?.map((option) => option.id) || []).map((id, index, list) => {
            const option = (question.options || []).find((item) => item.id === id);
            if (!option) return null;
            return (
              <li key={id} className="flex items-center justify-between gap-3 rounded-xl border px-3 py-2 text-sm" style={choice(false)}>
                <span>
                  {index + 1}. {option.label}
                </span>
                <span className="flex gap-1">
                  <button type="button" className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs" onClick={() => onChange(moveItem(list, index, -1))} disabled={index === 0}>
                    <Icon name="arrow-up" className="h-3.5 w-3.5" />
                    {t("chrome.rank_up")}
                  </button>
                  <button type="button" className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs" onClick={() => onChange(moveItem(list, index, 1))} disabled={index === list.length - 1}>
                    <Icon name="arrow-down" className="h-3.5 w-3.5" />
                    {t("chrome.rank_down")}
                  </button>
                </span>
              </li>
            );
          })}
        </ol>
      ) : null}

      {error ? <p className="text-sm text-rose-600">{error}</p> : null}
    </fieldset>
  );
}

function probeTurns(value) {
  if (typeof value === "string") {
    const text = value.trim();
    return text ? [{ role: "respondent", text }] : [];
  }
  if (!value || typeof value !== "object" || !Array.isArray(value.turns)) return [];
  return value.turns.filter((turn) => (turn.role === "respondent" || turn.role === "agent") && String(turn.text || "").trim());
}

function ProbeField({ value, onChange, primary, t, active, waiting, draft, onDraft }) {
  const turns = probeTurns(value);
  const border = { borderColor: "color-mix(in srgb, currentColor 18%, transparent)" };
  const conversation = active || turns.some((turn) => turn.role === "agent") || (value && typeof value === "object");
  if (!conversation) {
    return (
      <textarea
        className="min-h-28 w-full rounded-lg border bg-transparent px-3 py-2 text-sm"
        style={border}
        value={typeof value === "string" ? value : ""}
        onChange={(event) => onChange(event.target.value)}
      />
    );
  }
  const lastAgent = turns.length && turns[turns.length - 1].role === "agent";
  return (
    <div className="space-y-3" aria-busy={waiting || undefined}>
      {turns.map((turn, index) => (
        <div
          key={`${turn.role}-${index}`}
          className="rounded-xl px-3 py-2 text-sm"
          style={turn.role === "agent" ? { background: `color-mix(in srgb, ${primary} 12%, transparent)` } : { ...border, borderWidth: 1 }}
        >
          <p className="text-xs font-medium uppercase tracking-wide opacity-60">{turn.role === "agent" ? t("chrome.probe_agent") : t("chrome.probe_you")}</p>
          <p className="mt-1 whitespace-pre-wrap">{turn.text}</p>
        </div>
      ))}
      {waiting ? (
        <p className="flex items-center gap-3 text-sm" role="status">
          <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" style={{ color: primary }} />
          {t("chrome.probe_wait")}
        </p>
      ) : null}
      {active && !waiting && lastAgent ? (
        <textarea
          className="min-h-28 w-full rounded-lg border bg-transparent px-3 py-2 text-sm"
          style={border}
          value={draft}
          onChange={(event) => onDraft?.(event.target.value)}
        />
      ) : null}
    </div>
  );
}

function MaxDiffInput({ question, value, onChange, choice, t }) {
  const { sets } = maxDiffDesign(question);
  const [index, setIndex] = useState(0);
  const safeIndex = Math.min(index, Math.max(0, sets.length - 1));
  const currentSet = sets[safeIndex] || [];
  const current = Array.isArray(value) ? value[safeIndex] : null;
  const options = question.options || [];

  function pick(role, id) {
    const next = sets.map((_, setIndex) => {
      const entry = Array.isArray(value) ? value[setIndex] : null;
      return { best: entry?.best || "", worst: entry?.worst || "" };
    });
    next[safeIndex] = { ...next[safeIndex], [role]: id };
    if (next[safeIndex].best && next[safeIndex].best === next[safeIndex].worst) {
      next[safeIndex][role === "best" ? "worst" : "best"] = "";
    }
    onChange(next);
  }

  if (!sets.length) return <p className="text-sm opacity-75">{t("chrome.maxdiff_empty")}</p>;

  return (
    <div className="space-y-3">
      <p className="text-sm font-medium">{t("chrome.maxdiff_set", { current: safeIndex + 1, total: sets.length })}</p>
      <p className="text-sm opacity-75">{t("chrome.maxdiff_hint")}</p>
      <div className="space-y-2">
        {currentSet.map((id) => {
          const option = options.find((item) => item.id === id);
          if (!option) return null;
          const best = current?.best === id;
          const worst = current?.worst === id;
          return (
            <div key={id} className="rounded-xl border px-3 py-2.5 text-sm" style={choice(best || worst)}>
              <p>{option.label}</p>
              <div className="mt-2 flex flex-wrap gap-4">
                <label className="flex cursor-pointer items-center gap-2">
                  <input type="radio" name={`${question.id}-${safeIndex}-best`} checked={best} onChange={() => pick("best", id)} />
                  {t("chrome.maxdiff_best")}
                </label>
                <label className="flex cursor-pointer items-center gap-2">
                  <input type="radio" name={`${question.id}-${safeIndex}-worst`} checked={worst} onChange={() => pick("worst", id)} />
                  {t("chrome.maxdiff_worst")}
                </label>
              </div>
            </div>
          );
        })}
      </div>
      <div className="flex gap-2">
        <button
          type="button"
          className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs disabled:opacity-40"
          style={{ borderColor: "color-mix(in srgb, currentColor 18%, transparent)" }}
          onClick={() => setIndex(safeIndex - 1)}
          disabled={safeIndex === 0}
        >
          <Icon name="arrow-left" className="h-3.5 w-3.5" />
          {t("chrome.maxdiff_prev")}
        </button>
        <button
          type="button"
          className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs disabled:opacity-40"
          style={{ borderColor: "color-mix(in srgb, currentColor 18%, transparent)" }}
          onClick={() => setIndex(safeIndex + 1)}
          disabled={safeIndex >= sets.length - 1}
        >
          <Icon name="arrow-right" className="h-3.5 w-3.5" />
          {t("chrome.maxdiff_next")}
        </button>
      </div>
    </div>
  );
}

function scale(question) {
  if (question.type === "nps") return Array.from({ length: 11 }, (_, index) => index);
  const max = Math.min(10, Math.max(3, Number(question.settings?.max) || 5));
  return Array.from({ length: max }, (_, index) => index + 1);
}

function moveItem(list, index, direction) {
  const target = index + direction;
  if (target < 0 || target >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(index, 1);
  next.splice(target, 0, item);
  return next;
}
