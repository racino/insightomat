"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { HtmlSourceEditor } from "@/components/HtmlBlock";
import { LogicOverview } from "@/components/LogicOverview";
import { ConditionEditor, PageLogic, RuleImpactDialog } from "@/components/RuleSentence";
import { QuestionTypeOverlay, QuestionTypePicker } from "@/components/QuestionTypePicker";
import { SurveyRunner } from "@/components/SurveyRunner";
import { WhyPanel } from "@/components/WhyPanel";
import { Icon } from "@/components/icons";
import { TokenField, TokenInput } from "@/components/VariableInsert";
import { TopicEditor } from "@/components/TopicEditor";
import { useT } from "@/components/locale";
import { api, Button, Notice } from "@/components/ui";
import { useServerSync } from "@/components/sync";
import { BRANCH_LABEL_PARTS, branchLabel, labelPartsOf } from "@/lib/branchList";
import { CHOICE_TYPES, typeLabel } from "@/lib/labels";
import { describeCondition, describeJump, describeUsage } from "@/lib/logicText";
import { rulesAffectedByOption, rulesAffectedByPage, rulesAffectedByQuestion, stripMatching, stripVariableUses, usageByQuestion, validateSurvey } from "@/lib/logicValidate";
import { maxDiffDesign, maxDiffPerSet } from "@/lib/maxdiff";
import { noteDraftSave } from "@/lib/draftSession";
import { PII_TYPES } from "@/lib/pii";
import { blankProbeSettings, clampFollowups, DEFAULT_PROBE_PROMPT } from "@/lib/probe";
import { blankFileSettings, normalizeFileSettings } from "@/lib/files";
import { blankRecordingSettings } from "@/lib/recording";
import { duplicatePage, duplicateQuestion } from "@/lib/duplicate";
import { labelTokens } from "@/lib/pipe";
import { blankOption, blankPage, blankQuestion, leadParagraph, pageName } from "@/lib/shape";
import { buttonClass, fieldClass } from "@/lib/styles";

function previewTokenOf(url) {
  const match = String(url || "").match(/\/preview\/([^/?#]+)/);
  return match ? decodeURIComponent(match[1]) : "";
}

function measurePreviewMenu(button) {
  const rect = button?.getBoundingClientRect();
  if (!rect?.width) return null;
  const width = 220;
  const margin = 8;
  const left = Math.min(Math.max(margin, rect.right - width), Math.max(margin, window.innerWidth - width - margin));
  return { top: rect.bottom + 6, left, width };
}

const BRANCH_PART_LABELS = {
  name: "Store name",
  street: "Street",
  postalCode: "Postal code",
  city: "City",
};

function PreviewStart({ pages, onStart }) {
  const { t, locale } = useT();
  const [open, setOpen] = useState(false);
  const [box, setBox] = useState(null);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);
  const menuId = useId();
  const many = pages.length > 1;

  useEffect(() => {
    if (!open) return undefined;
    function onPointer(event) {
      const target = event.target;
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    }
    function onKey(event) {
      if (event.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    }
    function place() {
      setBox(measurePreviewMenu(buttonRef.current));
    }
    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    const next = measurePreviewMenu(buttonRef.current);
    if (!next) return;
    setBox(next);
    setOpen(true);
  }

  return (
    <div ref={rootRef} className="inline-flex">
      <Button
        variant="secondary"
        icon="eye"
        className={many ? "rounded-r-none!" : ""}
        onClick={() => {
          setOpen(false);
          onStart("");
        }}
      >
        {t("Preview")}
      </Button>
      {many ? (
        <button
          ref={buttonRef}
          type="button"
          aria-expanded={open}
          aria-haspopup="menu"
          aria-controls={menuId}
          aria-label={t("Start preview from page")}
          className={buttonClass("secondary", "rounded-l-none! border-l-0! px-2!")}
          onClick={toggle}
        >
          <Icon name="chevron-down" className={`h-4 w-4 transition ${open ? "rotate-180" : ""}`} />
        </button>
      ) : null}
      {open && box
        ? createPortal(
            <div
              ref={menuRef}
              id={menuId}
              role="menu"
              style={{ position: "fixed", zIndex: 40, top: box.top, left: box.left, width: box.width }}
              className="max-h-80 overflow-y-auto rounded-xl border border-line bg-card p-1 shadow-[0_16px_40px_rgba(20,33,43,0.12)]"
            >
              {pages.map((item, index) => (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  className="flex w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-ink hover:bg-paper"
                  onClick={() => {
                    setOpen(false);
                    onStart(item.id);
                  }}
                >
                  {pageName(index, locale)}
                </button>
              ))}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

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
    topicListId: String(settings.topicListId || ""),
    topics: Array.isArray(settings.topics) ? settings.topics : [],
  };
}

function probeSettingsOf(question) {
  const settings = question.settings || {};
  return {
    maxFollowups: clampFollowups(settings.maxFollowups),
    prompt: settings.prompt ?? DEFAULT_PROBE_PROMPT,
    topicsEnabled: Boolean(settings.topicsEnabled),
    topicListId: String(settings.topicListId || ""),
    topics: Array.isArray(settings.topics) ? settings.topics : [],
    ...(settings.stripPii ? { stripPii: true } : {}),
  };
}

function PiiToggle({ question, disabled, onChange }) {
  const { t } = useT();
  const checked = Boolean(question.settings?.stripPii);
  return (
    <div className="space-y-1">
      <label className="flex items-start gap-2 text-sm">
        <input
          type="checkbox"
          className="mt-0.5"
          disabled={disabled}
          checked={checked}
          onChange={(event) => {
            const settings = { ...(question.settings || {}) };
            if (event.target.checked) settings.stripPii = true;
            else delete settings.stripPii;
            onChange(settings);
          }}
        />
        {t("Remove personal data")}
      </label>
      <p className="text-xs text-muted">{t("The full answer stays in raw data. AI analysis gets a copy without names, emails, phone numbers and ID numbers.")}</p>
    </div>
  );
}

function suggestedListName(question) {
  const title = String(question?.title || "").trim();
  if (!title || title === "Pytanie" || title === "Nowe pytanie" || title === "Question" || title === "New question") return "Topic list";
  return title.slice(0, 80);
}

function TopicFields({ question, topicsEnabled, topics, topicListId, lists, disabled, onChange, onCreated }) {
  const { t } = useT();
  const [name, setName] = useState(suggestedListName(question));
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const linked = (lists || []).find((item) => item.id === topicListId) || null;
  const missing = Boolean(topicListId) && !linked;
  const showPicker = (lists || []).length > 0 || Boolean(topicListId);
  const named = (topics || []).some((topic) => String(topic.name || "").trim());
  async function saveList() {
    setPending(true);
    setError("");
    try {
      const data = await api("/api/settings/topic-lists", { method: "POST", body: { name, topics } });
      onChange({ topicListId: data.list.id, topics: [] });
      onCreated(data.list);
    } catch (err) {
      setError(err.message);
    } finally {
      setPending(false);
    }
  }
  return (
    <>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5" disabled={disabled} checked={Boolean(topicsEnabled)} onChange={(event) => onChange({ topicsEnabled: event.target.checked })} />
        <span>{t("Look for topics")}</span>
      </label>
      {topicsEnabled ? (
        <div className="space-y-3">
          {showPicker ? (
            <label className="block text-sm">
              <span className="mb-1.5 block font-medium">{t("Topic list")}</span>
              <select
                className={fieldClass}
                disabled={disabled}
                value={topicListId || ""}
                onChange={(event) => onChange({ topicListId: event.target.value, topics: [] })}
              >
                <option value="">{t("New list")}</option>
                {(lists || []).map((list) => (
                  <option key={list.id} value={list.id}>{list.name}</option>
                ))}
                {missing ? <option value={topicListId}>{t("This list was deleted")}</option> : null}
              </select>
            </label>
          ) : null}
          {linked ? (
            <>
              <TopicEditor topics={linked.topics} disabled onChange={() => {}} />
              <p className="text-xs text-muted">
                {t("You edit this list in")}{" "}
                <Link href="/settings/topics" className="font-medium text-accent-dark underline">
                  {t("team settings")}
                </Link>
                .
              </p>
            </>
          ) : missing ? (
            <p className="text-xs text-muted">{t("This list was deleted. Pick another or save a new one.")}</p>
          ) : (
            <>
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium">{t("List name")}</span>
                <input className={fieldClass} maxLength={80} disabled={disabled || pending} value={name} onChange={(event) => setName(event.target.value)} />
              </label>
              <TopicEditor topics={topics} disabled={disabled || pending} onChange={(next) => onChange({ topics: next })} />
              <p className="text-xs text-muted">{t("Results will show a sentiment chart, for example customer service: 0.9.")}</p>
              {disabled ? null : (
                <Button icon="check" disabled={pending || !name.trim() || !named} onClick={saveList}>
                  {pending ? t("Saving…") : t("Save list")}
                </Button>
              )}
              <Notice>{error}</Notice>
            </>
          )}
        </div>
      ) : null}
    </>
  );
}

function RecordingSettings({ question, lists, disabled, onChange, onCreated }) {
  const { t } = useT();
  const settings = recordingSettingsOf(question);
  function patch(next) {
    onChange({ ...settings, ...next });
  }
  return (
    <div className="space-y-3">
      <label className="block text-sm">
        <span className="mb-1.5 block font-medium">{t("Maximum duration (seconds)")}</span>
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
      <p className="text-xs text-muted">{t("After submit the recording goes to storage. Selected analyses run automatically.")}</p>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5" disabled={disabled} checked={settings.transcript} onChange={(event) => patch({ transcript: event.target.checked })} />
        <span>{t("Transcription")}</span>
      </label>
      <label className="flex items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5" disabled={disabled} checked={settings.summary} onChange={(event) => patch({ summary: event.target.checked })} />
        <span>{t("AI summary")}</span>
      </label>
      <TopicFields
        key={question.id}
        question={question}
        topicsEnabled={settings.topicsEnabled}
        topics={settings.topics}
        topicListId={settings.topicListId}
        lists={lists}
        disabled={disabled}
        onChange={patch}
        onCreated={onCreated}
      />
    </div>
  );
}

function FileSettings({ question, disabled, onChange }) {
  const { t } = useT();
  const settings = normalizeFileSettings(question.settings);
  const [extensionsText, setExtensionsText] = useState(() => settings.extensions.join(", "));
  function patch(next) {
    onChange(normalizeFileSettings({ ...settings, ...next }));
  }
  return (
    <div className="space-y-3">
      <label className="block text-sm">
        <span className="mb-1.5 block font-medium">{t("Extensions")}</span>
        <input
          className={fieldClass}
          disabled={disabled}
          placeholder={t("Any, for example pdf, docx")}
          value={extensionsText}
          onChange={(event) => {
            const text = event.target.value;
            setExtensionsText(text);
            patch({ extensions: text });
          }}
        />
      </label>
      <p className="text-xs text-muted">{t("Leave empty to accept any file. Enter a list to restrict choices.")}</p>
      <div className="grid grid-cols-2 gap-2">
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">{t("Maximum size (MB)")}</span>
          <input
            className={fieldClass}
            type="number"
            min={1}
            max={25}
            disabled={disabled}
            value={settings.maxMb}
            onChange={(event) => patch({ maxMb: event.target.value })}
          />
        </label>
        <label className="block text-sm">
          <span className="mb-1.5 block font-medium">{t("Number of files")}</span>
          <input
            className={fieldClass}
            type="number"
            min={1}
            max={10}
            disabled={disabled}
            value={settings.maxFiles}
            onChange={(event) => patch({ maxFiles: event.target.value })}
          />
        </label>
      </div>
      <p className="text-xs text-muted">{t("Default is 5 MB and one file. The limit is 25 MB and 10 files.")}</p>
    </div>
  );
}

function setsPhrase(count, plural) {
  return plural(count, {
    en: { one: "1 set", other: "{n} sets" },
    pl: { one: "1 zestaw", few: "{n} zestawy", many: "{n} zestawów", other: "{n} zestawów" },
  });
}

function swap(list, index, direction) {
  const target = index + direction;
  if (target < 0 || target >= list.length) return list;
  const next = [...list];
  const [item] = next.splice(index, 1);
  next.splice(target, 0, item);
  return next;
}

const iconButtonClass =
  "inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-sm text-muted transition disabled:cursor-not-allowed disabled:opacity-40";
const nudgeClass = `${iconButtonClass} hover:bg-black/5`;
const trashClass = `${iconButtonClass} hover:bg-rose-50 hover:text-rose-700`;
const actionGroupClass = "flex shrink-0 items-center gap-0.5";

function questionMoveState(pages, pageId, questionId, t) {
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
    upAria: atTop && hasPrev ? t("Move question to previous page") : t("Move question up"),
    downAria: atBottom && hasNext ? t("Move question to next page") : t("Move question down"),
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

function ItemEditor({ items, onChange, onRemove, addLabel, min = 2, disabled = false, menu = null }) {
  const { t } = useT();
  function removeAt(index) {
    if (onRemove && onRemove(items[index]) === false) return;
    onChange(items.filter((_, itemIndex) => itemIndex !== index));
  }

  return (
    <div className="space-y-2">
      {items.map((item, index) => (
        <div key={item.id} className="flex items-start gap-1">
          <TokenInput
            className={fieldClass}
            value={item.label}
            maxLength={300}
            disabled={disabled}
            ariaLabel={`${addLabel} ${index + 1}`}
            menu={menu}
            onChange={(label) => onChange(items.map((entry, itemIndex) => (itemIndex === index ? { ...entry, label } : entry)))}
          />
          <Button variant="ghost" icon="arrow-up" aria-label={t("Move up")} disabled={disabled || index === 0} onClick={() => onChange(swap(items, index, -1))} />
          <Button variant="ghost" icon="arrow-down" aria-label={t("Move down")} disabled={disabled || index === items.length - 1} onClick={() => onChange(swap(items, index, 1))} />
          <Button variant="danger" icon="trash" disabled={disabled || items.length <= min} onClick={() => removeAt(index)}>
            {t("Delete")}
          </Button>
        </div>
      ))}
      {disabled ? null : (
        <Button variant="secondary" icon="plus" onClick={() => onChange([...items, blankOption(`${addLabel} ${items.length + 1}`)])}>
          {t("Add")}
        </Button>
      )}
    </div>
  );
}

function branchPhrase(count, plural) {
  return plural(count, {
    en: { one: "1 branch", other: "{n} branches" },
    pl: { one: "1 oddział", few: "{n} oddziały", many: "{n} oddziałów", other: "{n} oddziałów" },
  });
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

export function Builder({ survey, canWrite, branches = [], attributeKeys = [], topicLists: topicListsProp = [] }) {
  const { t, locale, plural } = useT();
  const boot = useRef(null);
  if (!boot.current) boot.current = editorPages(survey, canWrite);
  const [pages, setPages] = useState(boot.current.pages);
  const [variables, setVariables] = useState(survey.variables || []);
  const [pageId, setPageId] = useState(boot.current.pages[0]?.id || "");
  const [questionId, setQuestionId] = useState(boot.current.pages[0]?.questions?.[0]?.id || "");
  const [preview, setPreview] = useState(false);
  const [previewStart, setPreviewStart] = useState("");
  const [previewUrl, setPreviewUrl] = useState(survey.previewUrl || "");
  const [previewKey, setPreviewKey] = useState(0);
  const [previewAnswers, setPreviewAnswers] = useState({});
  const [previewVariables, setPreviewVariables] = useState({});
  const [logicOpen, setLogicOpen] = useState(false);
  const [topicLists, setTopicLists] = useState(topicListsProp);
  useServerSync(JSON.stringify(topicListsProp), () => setTopicLists(topicListsProp));
  const [saveState, setSaveState] = useState("");
  const [dragId, setDragId] = useState("");
  const [dropAt, setDropAt] = useState(null);
  const [impact, setImpact] = useState(null);
  const [addPageId, setAddPageId] = useState("");
  const [highlightSource, setHighlightSource] = useState("");
  const skipSave = useRef(!boot.current.inserted);
  const pagesRef = useRef(pages);
  const variablesRef = useRef(variables);
  variablesRef.current = variables;
  const dragRef = useRef("");
  pagesRef.current = pages;
  const page = pages.find((item) => item.id === pageId) || pages[0];
  const question = page?.questions?.find((item) => item.id === questionId) || null;

  useServerSync(`${JSON.stringify(survey.pages || [])}\n${JSON.stringify(survey.variables || [])}`, () => {
    const next = editorPages(survey, canWrite);
    skipSave.current = !next.inserted;
    setPages(next.pages);
    setVariables(survey.variables || []);
    setPageId((current) => (next.pages.some((item) => item.id === current) ? current : next.pages[0]?.id || ""));
    setQuestionId((current) => {
      if (!current) return "";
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
    setSaveState("saving");
    const timer = setTimeout(async () => {
      try {
        const data = await api(`/api/surveys/${survey.id}`, { method: "PATCH", body: { pages, variables } });
        noteDraftSave(survey.id, { dirty: data.hasUnpublishedChanges, previewUrl: data.previewUrl });
        if (data.previewUrl) setPreviewUrl(data.previewUrl);
        setSaveState("saved");
      } catch (error) {
        setSaveState(error.message);
      }
    }, 700);
    return () => clearTimeout(timer);
  }, [pages, variables, canWrite, survey.id]);

  function updatePage(id, patch) {
    setPages((current) => current.map((item) => (item.id === id ? { ...item, ...patch } : item)));
  }

  function addChosenQuestion(type) {
    const target = pages.find((item) => item.id === addPageId);
    if (!target || !type) return;
    const created = blankQuestion(type, locale);
    updatePage(target.id, { questions: [...target.questions, created] });
    setPageId(target.id);
    setQuestionId(created.id);
    setAddPageId("");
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
      if (!next.columns || next.columns.length < 2) next.columns = [blankOption("Poor"), blankOption("Average"), blankOption("Good")];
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
    if (type === "probe") {
      next.options = [];
      next.rows = [];
      next.columns = [];
      next.settings = { ...blankProbeSettings(), ...(current.settings?.stripPii ? { stripPii: true } : {}) };
    }
    if (type === "audio" || type === "video") {
      next.options = [];
      next.rows = [];
      next.columns = [];
      if (current.type !== "audio" && current.type !== "video") next.settings = blankRecordingSettings();
    }
    if (type === "file") {
      next.options = [];
      next.rows = [];
      next.columns = [];
      if (current.type !== "file") next.settings = blankFileSettings();
    }
    if (type === "html" || type === "text") {
      next.options = [];
      next.rows = [];
      next.columns = [];
      next.settings = type === "html" ? { html: "", css: "", js: "" } : {};
      next.required = false;
      const untitled = !String(next.title || "").trim() || next.title === "Nowe pytanie" || next.title === "Pytanie" || next.title === "HTML";
      if (type === "html" && untitled) next.title = "HTML";
      if (type === "text" && untitled) next.title = "";
      updateQuestion(current.id, next);
      return;
    }
    updateQuestion(current.id, next);
  }

  function orderIssues(list) {
    return validateSurvey({ ...survey, pages: list }, locale).filter((item) => item.code === "forward" || item.code === "backward");
  }

  function confirmOrder(before, after) {
    const seen = new Set(orderIssues(before).map((item) => `${item.code}:${item.ruleId}`));
    const fresh = orderIssues(after).filter((item) => !seen.has(`${item.code}:${item.ruleId}`));
    if (!fresh.length) return true;
    return window.confirm(t("{messages}\n\nMove anyway? The rule will be marked as invalid.", { messages: fresh.map((item) => item.message).join("\n\n") }));
  }

  function openImpact(next) {
    setImpact({
      ...next,
      apply: () => {
        next.apply();
        setImpact(null);
      },
    });
  }

  function placeQuestion(questionId, targetPageId, targetIndex) {
    const next = moveQuestionTo(pagesRef.current, questionId, targetPageId, targetIndex);
    if (!confirmOrder(pagesRef.current, next)) return;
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

  function clauseUsesQuestion(questionId) {
    return (clause) => clause.source?.type !== "variable" && clause.source?.id === questionId;
  }

  function finishPages(next) {
    pagesRef.current = next;
    setPages(next);
  }

  function removeQuestion(host, entryId) {
    if (!host || host.questions.length < 2) return;
    const predicate = clauseUsesQuestion(entryId);
    const finish = (base) => {
      const next = base.map((item) => (item.id === host.id ? { ...item, questions: item.questions.filter((entry) => entry.id !== entryId) } : item));
      finishPages(next);
      setVariables(stripVariableUses(variablesRef.current, { questionId: entryId }));
      if (question?.id === entryId) {
        const kept = next.find((item) => item.id === host.id);
        setQuestionId(kept?.questions?.[0]?.id || "");
      }
    };
    const rules = rulesAffectedByQuestion({ ...survey, pages: pagesRef.current, variables: variablesRef.current }, entryId);
    if (!rules.length) {
      if (!window.confirm(t("Delete this question?"))) return;
      finish(pagesRef.current);
      return;
    }
    const note = stripMatching(pagesRef.current, predicate).removedJumps.length ? t("A jump with no remaining conditions will be removed.") : "";
    openImpact({
      title: t("This question is used in rules"),
      rules,
      note,
      apply: () => finish(stripMatching(pagesRef.current, predicate).pages),
    });
  }

  function removePage(pageIdToRemove) {
    if (pages.length < 2) return;
    const removed = pagesRef.current.find((item) => item.id === pageIdToRemove);
    const ids = new Set((removed?.questions || []).map((entry) => entry.id));
    const predicate = (clause) => clause.source?.type !== "variable" && ids.has(clause.source?.id);
    const finish = (base) => {
      const next = base
        .filter((item) => item.id !== pageIdToRemove)
        .map((item) => {
          const jumps = (item.jumps || []).filter((jump) => !(jump.target?.type === "page" && jump.target.id === pageIdToRemove));
          const copy = { ...item };
          if (jumps.length) copy.jumps = jumps;
          else delete copy.jumps;
          return copy;
        });
      finishPages(next);
      let nextVariables = variablesRef.current;
      for (const id of ids) nextVariables = stripVariableUses(nextVariables, { questionId: id });
      setVariables(nextVariables);
      if (page?.id !== pageIdToRemove) return;
      setPageId(next[0].id);
      setQuestionId(next[0].questions[0]?.id || "");
    };
    const rules = rulesAffectedByPage({ ...survey, pages: pagesRef.current, variables: variablesRef.current }, pageIdToRemove).map((rule) => ({
      ...rule,
      sentence: rule.jump?.target?.type === "page" && rule.jump.target.id === pageIdToRemove ? `${rule.sentence}${t(" This jump will be removed.")}` : rule.sentence,
    }));
    if (!rules.length) {
      if (!window.confirm(t("Delete this page and its questions?"))) return;
      finish(pagesRef.current);
      return;
    }
    const note = stripMatching(pagesRef.current, predicate).removedJumps.length ? t("A jump with no remaining conditions will be removed.") : "";
    openImpact({
      title: t("This page is used in rules"),
      rules,
      note,
      apply: () => finish(stripMatching(pagesRef.current, predicate).pages),
    });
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

  const liveSurvey = { ...survey, pages, variables };
  const questionMenu = question ? { survey: liveSurvey, questionId: question.id, pageId: page?.id || "", scope: "question", attributeKeys } : null;
  const pageMenu = page ? { survey: liveSurvey, pageId: page.id, scope: "page", attributeKeys } : null;
  const issues = validateSurvey(liveSurvey, locale);
  const usage = usageByQuestion(liveSurvey);
  const usedRules = question ? usage.get(question.id) || [] : [];
  const highlightIds = new Set();
  if (highlightSource) {
    for (const rule of usage.get(highlightSource) || []) {
      if (rule.questionId) highlightIds.add(rule.questionId);
      else {
        const host = pages.find((item) => item.id === rule.pageId);
        for (const entry of host?.questions || []) highlightIds.add(entry.id);
      }
    }
  }
  const questionNumbers = new Map();
  {
    let number = 0;
    for (const item of pages) {
      for (const entry of item.questions) {
        number += 1;
        questionNumbers.set(entry.id, number);
      }
    }
  }

  function focusIssue(item) {
    const host = pages.find((entry) => entry.id === item.pageId) || pages.find((entry) => entry.questions.some((candidate) => candidate.id === item.questionId));
    if (!host) return;
    setPageId(host.id);
    setQuestionId(item.questionId && host.questions.some((entry) => entry.id === item.questionId) ? item.questionId : "");
  }

  function openRule(rule) {
    if (!rule || rule.kind === "variable") return;
    const host = pages.find((item) => item.id === rule.pageId);
    if (!host) return;
    setLogicOpen(false);
    setPageId(host.id);
    setQuestionId(rule.questionId && host.questions.some((entry) => entry.id === rule.questionId) ? rule.questionId : "");
  }

  function movePage(index, direction) {
    const next = swap(pages, index, direction);
    if (!confirmOrder(pages, next)) return;
    setPages(next);
  }

  function copyQuestion(pageId, entryId) {
    const current = pagesRef.current;
    const host = current.find((item) => item.id === pageId);
    const index = host?.questions.findIndex((entry) => entry.id === entryId) ?? -1;
    if (!host || index < 0) return;
    const created = duplicateQuestion(host.questions[index]);
    const next = current.map((item) => {
      if (item.id !== pageId) return item;
      const questions = [...item.questions];
      questions.splice(index + 1, 0, created);
      return { ...item, questions };
    });
    finishPages(next);
    setPageId(pageId);
    setQuestionId(created.id);
  }

  function copyPage(index) {
    const current = pagesRef.current;
    const source = current[index];
    if (!source) return;
    const created = duplicatePage(source);
    const next = [...current];
    next.splice(index + 1, 0, created);
    finishPages(next);
    setPageId(created.id);
    setQuestionId(created.questions[0]?.id || "");
  }

  if (preview) {
    return (
      <div className="space-y-3">
        <Button variant="secondary" icon="arrow-left" onClick={() => setPreview(false)}>
          {t("Back to editing")}
        </Button>
        <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <SurveyRunner key={previewKey} survey={liveSurvey} mode="preview" startPageId={previewStart} previewToken={previewTokenOf(previewUrl)} embedded branches={branches} onAnswers={setPreviewAnswers} variableValues={previewVariables} />
          <WhyPanel survey={liveSurvey} answers={previewAnswers} variableValues={previewVariables} onVariableValues={setPreviewVariables} />
        </div>
      </div>
    );
  }

  if (logicOpen) {
    return (
      <LogicOverview survey={liveSurvey} variables={variables} attributeKeys={attributeKeys} disabled={!canWrite} onChange={setVariables} onOpen={openRule} onBack={() => setLogicOpen(false)} />
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted" aria-live="polite">
          {saveState === "saved" ? t("All changes saved") : saveState === "saving" ? t("Saving…") : saveState}
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <PreviewStart
            pages={pages}
            onStart={(pageId) => {
              setLogicOpen(false);
              setPreviewAnswers({});
              setPreviewVariables({});
              setPreviewStart(pageId);
              setPreviewKey((value) => value + 1);
              setPreview(true);
            }}
          />
          <Button variant="secondary" icon="variable" onClick={() => { setPreview(false); setLogicOpen(true); }}>
            {t("Variables")}
          </Button>
        </div>
      </div>
      {issues.length ? (
        <div className="rounded-2xl border border-line bg-card p-4 text-sm">
          <p className="font-medium">{t("Rules")}</p>
          <ul className="mt-2 space-y-1">
            {issues.map((item, index) => (
              <li key={`${item.code}:${item.ruleId}:${item.questionId}:${index}`}>
                <button type="button" className="text-left hover:underline" onClick={() => focusIssue(item)}>
                  <span className="font-medium">{item.severity === "error" ? t("Error") : item.severity === "warning" ? t("Warning") : t("Information")}.</span> {item.message}
                </button>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <aside className="min-w-0">
          <div>
            {pages.map((item, index) => (
              <div key={item.id}>
              <section
                data-page-id={item.id}
                className={`overflow-hidden rounded-2xl border border-line bg-card ${dragId && dropAt?.pageId === item.id ? "ring-1 ring-accent" : ""}`}
                onDragOver={canWrite ? onPageDragOver : undefined}
                onDrop={canWrite ? onPageDrop : undefined}
              >
                <div className={`flex items-center gap-1 border-b border-line px-3 py-2 ${item.id === page?.id && !question ? "bg-accent-soft text-ink" : ""}`}>
                  <button type="button" className="min-w-0 flex-1 truncate rounded-lg px-1 py-1 text-left text-sm font-medium" onClick={() => { setPageId(item.id); setQuestionId(""); }}>
                    {pageName(index, locale)}
                  </button>
                  {item.displayCondition || item.jumps?.length ? (
                    <span
                      title={[
                        item.displayCondition ? t("Show this page if {condition}", { condition: describeCondition(item.displayCondition, liveSurvey, liveSurvey.variables, locale) }) : "",
                        ...(item.jumps || []).map((jump) => describeJump(jump, liveSurvey, liveSurvey.variables, locale)),
                      ].filter(Boolean).join("\n")}
                      className={`shrink-0 rounded-full px-1.5 text-[10px] font-medium ${item.id === page?.id && !question ? "bg-card text-ink" : "bg-accent-soft"}`}
                    >
                      {item.jumps?.length ? t("Jump") : t("If")}
                    </span>
                  ) : null}
                  {canWrite ? (
                    <div className={actionGroupClass}>
                      <button type="button" className={nudgeClass} aria-label={t("Copy page")} onClick={() => copyPage(index)}><Icon name="copy" /></button>
                      <button type="button" className={nudgeClass} aria-label={t("Move page up")} disabled={index === 0} onClick={() => movePage(index, -1)}><Icon name="arrow-up" /></button>
                      <button type="button" className={nudgeClass} aria-label={t("Move page down")} disabled={index === pages.length - 1} onClick={() => movePage(index, 1)}><Icon name="arrow-down" /></button>
                      <button type="button" className={trashClass} aria-label={t("Delete page")} disabled={pages.length < 2} onClick={() => removePage(item.id)}><Icon name="trash" /></button>
                    </div>
                  ) : null}
                </div>
                <div className="space-y-1 px-3 py-2">
                  {item.questions.map((entry, questionIndex) => {
                    const shift = questionMoveState(pages, item.id, entry.id, t);
                    const selected = entry.id === question?.id;
                    const used = usage.get(entry.id) || [];
                    const markBefore = dragId && dropAt?.pageId === item.id && dropAt.index === questionIndex;
                    const markAfter = dragId && dropAt?.pageId === item.id && dropAt.index === item.questions.length && questionIndex === item.questions.length - 1;
                    return (
                      <div
                        key={entry.id}
                        data-question-id={entry.id}
                        draggable={canWrite}
                        onDragStart={canWrite ? (event) => beginQuestionDrag(event, item.id, entry.id) : undefined}
                        onDragEnd={canWrite ? endQuestionDrag : undefined}
                        className={`flex items-center gap-0.5 rounded-lg ${canWrite ? "cursor-grab active:cursor-grabbing" : ""} ${selected ? "bg-accent-soft text-ink" : "text-muted hover:bg-paper"} ${highlightIds.has(entry.id) ? "ring-2 ring-accent" : ""} ${dragId === entry.id ? "opacity-40" : ""} ${markBefore ? "shadow-[inset_0_2px_0_0_#5d16cd]" : ""} ${markAfter ? "shadow-[inset_0_-2px_0_0_#5d16cd]" : ""}`}
                      >
                          {canWrite ? (
                            <span aria-hidden="true" className="flex h-8 w-5 shrink-0 items-center justify-center">
                              <Icon name="grip" className="h-4 w-2.5" />
                            </span>
                          ) : null}
                          <button
                            type="button"
                            draggable={canWrite}
                            onDragStart={canWrite ? (event) => beginQuestionDrag(event, item.id, entry.id) : undefined}
                            onDragEnd={canWrite ? endQuestionDrag : undefined}
                            onClick={() => { setPageId(item.id); setQuestionId(entry.id); }}
                            className="flex min-w-0 flex-1 cursor-grab items-start gap-1.5 rounded-lg px-1 py-1.5 text-left text-sm active:cursor-grabbing"
                          >
                            <span className="mt-0.5 w-5 shrink-0 text-xs tabular-nums opacity-70">{questionNumbers.get(entry.id)}</span>
                            <span className="min-w-0 flex-1">
                              <span className="block truncate">{labelTokens(entry.title, liveSurvey) || (entry.type === "text" ? t("Paragraph") : t("Question"))}</span>
                              <span className="block truncate text-xs opacity-70">{typeLabel(entry.type, locale)}</span>
                            </span>
                            {entry.displayCondition ? (
                              <span title={describeCondition(entry.displayCondition, liveSurvey, liveSurvey.variables, locale)} className="mt-0.5 shrink-0 rounded-full bg-card px-1.5 text-[10px] font-medium text-ink">
                                {t("If")}
                              </span>
                            ) : null}
                          </button>
                          {used.length ? (
                            <button
                              type="button"
                              data-nudge=""
                              className="shrink-0 px-1 text-left text-xs underline"
                              onClick={() => setHighlightSource((current) => (current === entry.id ? "" : entry.id))}
                            >
                              {plural(used.length, {
                                en: { one: "used in 1 rule", other: "used in {n} rules" },
                                pl: { one: "używane w 1 regule", few: "używane w {n} regułach", many: "używane w {n} regułach", other: "używane w {n} regułach" },
                              })}
                            </button>
                          ) : null}
                          {canWrite && shift ? (
                            <div className={actionGroupClass}>
                              <button type="button" data-nudge="" className={nudgeClass} aria-label={t("Copy question")} onClick={() => copyQuestion(item.id, entry.id)}><Icon name="copy" /></button>
                              <button type="button" data-nudge="" className={nudgeClass} aria-label={shift.upAria} disabled={!shift.canUp} onClick={() => shiftQuestion(entry.id, -1)}><Icon name="arrow-up" /></button>
                              <button type="button" data-nudge="" className={nudgeClass} aria-label={shift.downAria} disabled={!shift.canDown} onClick={() => shiftQuestion(entry.id, 1)}><Icon name="arrow-down" /></button>
                              <button type="button" data-nudge="" className={trashClass} aria-label={t("Delete question")} disabled={item.questions.length < 2} onClick={() => removeQuestion(item, entry.id)}><Icon name="trash" /></button>
                            </div>
                          ) : null}
                      </div>
                    );
                  })}
                </div>
                {canWrite ? (
                  <div className="px-3 pb-3">
                    <Button variant="secondary" icon="plus" onClick={() => setAddPageId(item.id)}>
                      {t("Add question")}
                    </Button>
                  </div>
                ) : null}
              </section>
              {canWrite ? (
                <div className="flex flex-col items-center">
                  <span aria-hidden="true" className="h-3 w-px bg-line" />
                  <Button
                    variant="secondary"
                    icon="plus"
                    className="my-1"
                    onClick={() => {
                      const created = blankPage(index + 2, locale);
                      const next = [...pages];
                      next.splice(index + 1, 0, created);
                      setPages(next);
                      setPageId(created.id);
                      setQuestionId(created.questions[0].id);
                    }}
                  >
                    {t("Add page")}
                  </Button>
                  {index < pages.length - 1 ? <span aria-hidden="true" className="h-3 w-px bg-line" /> : null}
                </div>
              ) : index < pages.length - 1 ? (
                <div aria-hidden="true" className="mx-auto h-6 w-px bg-line" />
              ) : null}
              </div>
            ))}
          </div>
        </aside>

        {page ? (
          <div className="min-w-0 space-y-4 lg:sticky lg:top-[calc(1rem+var(--draft-sticky,0px))] lg:z-10 lg:max-h-[calc(100dvh-2rem-var(--draft-sticky,0px))] lg:self-start lg:overflow-y-auto">
          {question ? (
          <>
          <section className="rounded-2xl border border-line bg-card p-5">
            <div className="space-y-3">
              {question.type === "html" ? (
                <HtmlSourceEditor key={question.id} settings={question.settings} disabled={!canWrite} menu={questionMenu} onChange={(settings) => updateQuestion(question.id, { settings })} />
              ) : question.type === "text" ? (
                <>
                  <p className="text-sm text-muted">{t("Title and description are optional. You may fill in only one.")}</p>
                  <TokenField label={t("Title")} multiline rows={2} className="text-base font-medium" value={question.title} disabled={!canWrite} maxLength={500} placeholder={t("Optional")} menu={questionMenu} onChange={(title) => updateQuestion(question.id, { title })} />
                  <TokenField label={t("Description")} multiline rows={3} value={question.description || ""} disabled={!canWrite} maxLength={4000} placeholder={t("Optional")} menu={questionMenu} onChange={(description) => updateQuestion(question.id, { description })} />
                </>
              ) : (
                <>
              <TokenField label={t("Question text")} multiline rows={3} className="text-base font-medium" value={question.title} disabled={!canWrite} maxLength={500} menu={questionMenu} onChange={(title) => updateQuestion(question.id, { title })} />
              <TokenField label={t("Subtitle")} multiline rows={2} value={question.description || ""} disabled={!canWrite} maxLength={1000} menu={questionMenu} onChange={(description) => updateQuestion(question.id, { description })} />
              {CHOICE_TYPES.has(question.type) || question.type === "maxdiff" ? (
                <div>
                  <p className="mb-2 text-sm font-medium">{question.type === "maxdiff" ? t("Traits") : t("Options")}</p>
                  <ItemEditor
                    items={question.options || []}
                    addLabel={question.type === "maxdiff" ? t("Trait") : t("Option")}
                    min={question.type === "maxdiff" ? 3 : 2}
                    disabled={!canWrite}
                    menu={questionMenu}
                    onRemove={(option) => {
                      const rules = rulesAffectedByOption({ ...survey, pages: pagesRef.current, variables: variablesRef.current }, option.id);
                      if (!rules.length) return true;
                      const predicate = (clause) => (clause.operator === "in" || clause.operator === "not_in") && Array.isArray(clause.value) && clause.value.includes(option.id);
                      const note = stripMatching(pagesRef.current, predicate).removedJumps.length ? t("A jump with no remaining conditions will be removed.") : "";
                      openImpact({
                        title: t("This answer is used in rules"),
                        rules,
                        note,
                        apply: () => {
                          const next = stripMatching(pagesRef.current, predicate).pages.map((item) => ({
                            ...item,
                            questions: item.questions.map((entry) => {
                              if (entry.id !== question.id) return entry;
                              const options = (entry.options || []).filter((itemOption) => itemOption.id !== option.id);
                              const patch = { ...entry, options };
                              if (entry.type === "maxdiff") patch.settings = { ...entry.settings, perSet: maxDiffPerSet(options.length, entry.settings?.perSet) };
                              return patch;
                            }),
                          }));
                          finishPages(next);
                          setVariables(stripVariableUses(variablesRef.current, { optionId: option.id }));
                        },
                      });
                      return false;
                    }}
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
                    <p className="mb-2 text-sm font-medium">{t("Rows")}</p>
                    <ItemEditor items={question.rows || []} addLabel={t("Row")} min={1} disabled={!canWrite} menu={questionMenu} onChange={(rows) => updateQuestion(question.id, { rows })} />
                  </div>
                  <div>
                    <p className="mb-2 text-sm font-medium">{t("Columns")}</p>
                    <ItemEditor items={question.columns || []} addLabel={t("Column")} disabled={!canWrite} menu={questionMenu} onChange={(columns) => updateQuestion(question.id, { columns })} />
                  </div>
                </div>
              ) : null}
                </>
              )}
            </div>
          </section>
          <aside className="space-y-4 rounded-2xl border border-line bg-card p-4">
            <QuestionTypePicker value={question.type} disabled={!canWrite} onChange={(type) => changeType(question, type)} />
            {question.type !== "html" && question.type !== "text" ? (
              <label className="flex items-center gap-2 text-sm">
                <input type="checkbox" disabled={!canWrite} checked={Boolean(question.required)} onChange={(event) => updateQuestion(question.id, { required: event.target.checked })} />
                {t("Required")}
              </label>
            ) : null}
            {PII_TYPES.has(question.type) ? (
              <PiiToggle question={question} disabled={!canWrite} onChange={(settings) => updateQuestion(question.id, { settings })} />
            ) : null}
            {question.type === "probe" ? (
              <div className="space-y-3">
                <label className="block text-sm">
                  <span className="mb-1.5 block font-medium">{t("Maximum follow-ups")}</span>
                  <input
                    className={fieldClass}
                    type="number"
                    min={1}
                    max={8}
                    disabled={!canWrite}
                    value={question.settings?.maxFollowups || 1}
                    onChange={(event) =>
                      updateQuestion(question.id, {
                        settings: {
                          ...probeSettingsOf(question),
                          maxFollowups: clampFollowups(event.target.value),
                        },
                      })
                    }
                  />
                </label>
                <label className="block text-sm">
                  <span className="mb-1.5 block font-medium">Prompt</span>
                  <textarea
                    className={fieldClass}
                    rows={8}
                    maxLength={4000}
                    disabled={!canWrite}
                    value={question.settings?.prompt ?? DEFAULT_PROBE_PROMPT}
                    onChange={(event) =>
                      updateQuestion(question.id, {
                        settings: {
                          ...probeSettingsOf(question),
                          prompt: event.target.value,
                        },
                      })
                    }
                  />
                </label>
                {canWrite ? (
                  <Button
                    variant="ghost"
                    icon="refresh"
                    onClick={() =>
                      updateQuestion(question.id, {
                        settings: {
                          ...probeSettingsOf(question),
                          prompt: DEFAULT_PROBE_PROMPT,
                        },
                      })
                    }
                  >
                    {t("Restore default")}
                  </Button>
                ) : null}
                <p className="text-xs text-muted">{t("The model follows up only when the answer is too short or vague. An empty prompt reverts to the default.")}</p>
                <TopicFields
                  key={question.id}
                  question={question}
                  topicsEnabled={Boolean(question.settings?.topicsEnabled)}
                  topics={question.settings?.topics}
                  topicListId={String(question.settings?.topicListId || "")}
                  lists={topicLists}
                  disabled={!canWrite}
                  onChange={(next) => updateQuestion(question.id, { settings: { ...probeSettingsOf(question), ...next } })}
                  onCreated={(list) => setTopicLists((current) => [...current.filter((item) => item.id !== list.id), list].sort((left, right) => left.name.localeCompare(right.name, "pl")))}
                />
              </div>
            ) : null}
            {question.type === "audio" || question.type === "video" ? (
              <RecordingSettings
              question={question}
              lists={topicLists}
              disabled={!canWrite}
              onChange={(settings) => updateQuestion(question.id, { settings })}
              onCreated={(list) => setTopicLists((current) => [...current.filter((item) => item.id !== list.id), list].sort((left, right) => left.name.localeCompare(right.name, "pl")))}
            />
            ) : null}
            {question.type === "file" ? (
              <FileSettings key={question.id} question={question} disabled={!canWrite} onChange={(settings) => updateQuestion(question.id, { settings })} />
            ) : null}
            {question.type === "rating" ? (
              <label className="block text-sm">
                <span className="mb-1.5 block font-medium">{t("Scale up to")}</span>
                <input className={fieldClass} type="number" min={3} max={10} disabled={!canWrite} value={question.settings?.max || 5} onChange={(event) => updateQuestion(question.id, { settings: { max: Number(event.target.value) } })} />
              </label>
            ) : null}
            {question.type === "maxdiff" ? (
              <div className="space-y-2">
                <label className="block text-sm">
                  <span className="mb-1.5 block font-medium">{t("Traits per set")}</span>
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
                  {t("The respondent will see {sets} and in each pick the most and least important trait.", { sets: setsPhrase(maxDiffDesign(question).sets.length, plural) })}
                  {missingMaxDiffFeatures(question) ? ` ${t("Increase traits per set or shorten the list so every trait appears in the sets.")}` : ""}
                </p>
              </div>
            ) : null}
            {question.type === "branch" ? (
              <div className="space-y-3">
                {branches.length ? (
                  <p className="text-xs text-muted">{t("The active catalog has {branches}.", { branches: branchPhrase(branches.length, plural) })}</p>
                ) : (
                  <p className="text-xs text-muted">
                    {t("Add branches in")}{" "}
                    <Link href="/settings/branches" className="font-medium text-accent-dark underline">
                      {t("company settings")}
                    </Link>
                    {t(", so the respondent can pick one.")}
                  </p>
                )}
                <div className="space-y-2">
                  <p className="text-sm font-medium">{t("Hint")}</p>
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
                        <span>{t(BRANCH_PART_LABELS[part.id])}</span>
                      </label>
                    );
                  })}
                  {branches.length ? (
                    <p className="text-xs text-muted">
                      {t("For example: {example}", {
                        example: branchLabel(branches.find((branch) => branchLabel(branch, labelPartsOf(question.settings))) || branches[0], labelPartsOf(question.settings)),
                      })}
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
                  <span>{t("Show all branches immediately")}</span>
                </label>
                <p className="text-xs text-muted">{t("By default the respondent searches for a branch in the suggestion field.")}</p>
                <label className="flex items-start gap-2 text-sm">
                  <input
                    type="checkbox"
                    className="mt-0.5"
                    disabled={!canWrite || !branches.some((branch) => branch.lat != null && branch.lng != null)}
                    checked={Boolean(question.settings?.geolocation)}
                    onChange={(event) => updateQuestion(question.id, { settings: { ...question.settings, geolocation: event.target.checked } })}
                  />
                  <span>{t("Allow geolocation")}</span>
                </label>
                <p className="text-xs text-muted">
                  {branches.some((branch) => branch.lat != null && branch.lng != null)
                    ? t("After consent the list starts from the nearest branch.")
                    : t("Geolocation turns on when the active file has coordinates.")}
                </p>
              </div>
            ) : null}
            {question.type === "number" ? (
              <div className="grid grid-cols-2 gap-2">
                <label className="block text-sm">
                  <span className="mb-1.5 block font-medium">{t("Minimum")}</span>
                  <input className={fieldClass} type="number" disabled={!canWrite} value={question.settings?.min ?? ""} onChange={(event) => updateQuestion(question.id, { settings: { ...question.settings, min: event.target.value } })} />
                </label>
                <label className="block text-sm">
                  <span className="mb-1.5 block font-medium">{t("Maximum")}</span>
                  <input className={fieldClass} type="number" disabled={!canWrite} value={question.settings?.max ?? ""} onChange={(event) => updateQuestion(question.id, { settings: { ...question.settings, max: event.target.value } })} />
                </label>
              </div>
            ) : null}
          </aside>
          {canWrite || question.displayCondition?.clauses?.length || usedRules.length ? (
            <section className="space-y-4 rounded-2xl border border-line bg-card p-4">
              {canWrite || question.displayCondition?.clauses?.length ? (
                <>
                  <h2 className="text-sm font-medium">{t("Display condition")}</h2>
                  <ConditionEditor
                    plain
                    buttonLabel={t("Add display condition")}
                    sentenceLead={t("Show this question if")}
                    condition={question.displayCondition}
                    onChange={(displayCondition) => updateQuestion(question.id, { displayCondition })}
                    survey={liveSurvey}
                    pageId={page.id}
                    questionId={question.id}
                    variables={variables}
                    attributeKeys={attributeKeys}
                    disabled={!canWrite}
                  />
                </>
              ) : null}
              {usedRules.length ? (
                <div className={`space-y-2 ${canWrite || question.displayCondition?.clauses?.length ? "border-t border-line pt-4" : ""}`}>
                  <h3 className="text-sm font-medium">{t("Used in rules")}</h3>
                  <ul className="space-y-2 text-sm">
                    {usedRules.map((rule, index) => (
                      <li key={`${rule.ruleId}:${index}`}>
                        <button
                          type="button"
                          className="text-left hover:underline"
                          onClick={() => {
                            if (rule.kind === "variable") {
                              setPreview(false);
                              setLogicOpen(true);
                              return;
                            }
                            openRule(rule);
                          }}
                        >
                          {describeUsage(rule, liveSurvey, variables, locale)}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </section>
          ) : null}
          </>
          ) : (
          <PageLogic page={page} survey={liveSurvey} variables={variables} attributeKeys={attributeKeys} menu={pageMenu} disabled={!canWrite} onChange={(patch) => updatePage(page.id, patch)} />
          )}
          </div>
        ) : null}
      </div>
      <RuleImpactDialog impact={impact} onCancel={() => setImpact(null)} />
      <QuestionTypeOverlay open={Boolean(addPageId)} onClose={() => setAddPageId("")} onSelect={addChosenQuestion} />
    </div>
  );
}
