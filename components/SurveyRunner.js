"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { QuestionInput } from "@/components/QuestionInput";
import { SurveyLogo, surveyLogoSrc } from "@/components/SurveyLogo";
import { ThemedFrame } from "@/components/ThemedFrame";
import { api } from "@/components/ui";
import { attachBranchOptions } from "@/lib/branchList";
import { answerText, localizedSurvey, rememberLocale } from "@/lib/i18n";
import { nextStep, surveyView, validatePage } from "@/lib/logic";
import { buttonInk, resolveTheme } from "@/lib/theme";

export function SurveyRunner({ survey, mode = "live", slug = "", recipientToken = "", queryParams = {}, embedded = false, initialLocale = "", branches = [], onAnswers, variableValues = {} }) {
  const [locale, setLocale] = useState(initialLocale || survey.i18n?.source || "pl");
  const [stack, setStack] = useState(() => [{ pageId: survey.pages?.[0]?.id, startQuestionId: null }]);
  const [answers, setAnswers] = useState({});
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [pending, setPending] = useState(false);
  const [mediaPending, setMediaPending] = useState(false);
  const [done, setDone] = useState(false);
  const [endId, setEndId] = useState("complete");
  const startedAt = useRef(new Date().toISOString());
  const reportedAnswers = useRef("");
  const mediaBusy = useRef(new Set());
  const localized = useMemo(() => localizedSurvey(survey, locale), [survey, locale]);
  const view = useMemo(() => attachBranchOptions(localized.survey, branches), [localized.survey, branches]);
  const t = localized.t;
  const theme = resolveTheme(view.theme);
  const pages = view.pages || [];
  const current = stack[stack.length - 1];
  const page = pages.find((item) => item.id === current?.pageId) || pages[0];
  const variableInput = useMemo(() => ({ params: queryParams, values: variableValues }), [queryParams, variableValues]);
  const viewed = useMemo(() => surveyView(view, answers, variableInput), [view, answers, variableInput]);
  const readyAnswers = viewed.answers;
  const visibleIds = new Set(viewed.trace.questions.filter((item) => item.pageId === page?.id && item.status === "visible").map((item) => item.id));
  const visible = page ? page.questions.filter((question) => visibleIds.has(question.id)) : [];
  const pageIndex = Math.max(0, pages.findIndex((item) => item.id === page?.id));
  const progress = pages.length ? Math.round(((pageIndex + 1) / pages.length) * 100) : 0;
  const upcoming = page ? nextStep(view, page.id, null, readyAnswers, variableInput) : { type: "end", id: "complete" };
  const ink = buttonInk(theme.primary);
  const logo = (
    <SurveyLogo
      src={surveyLogoSrc({
        hasLogo: survey.hasLogo,
        logoFileUrl: survey.logoFileUrl,
        logoUrl: theme.logoUrl,
        version: survey.logoVersion,
      })}
    />
  );
  const switcher = (
    <LanguageSwitch
      locales={localized.locales}
      locale={localized.locale}
      label={t("chrome.language")}
      primary={theme.primary}
      ink={ink}
      onChange={setLocale}
    />
  );

  useEffect(() => {
    if (initialLocale) setLocale(initialLocale);
  }, [initialLocale]);

  useEffect(() => {
    if (mode !== "live" || !slug) return;
    rememberLocale(slug, localized.locale);
    const url = new URL(window.location.href);
    if (url.searchParams.get("lang") === localized.locale) return;
    url.searchParams.set("lang", localized.locale);
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }, [mode, slug, localized.locale]);

  useEffect(() => {
    if (mode !== "preview" || typeof onAnswers !== "function") return;
    const serial = JSON.stringify(readyAnswers);
    if (reportedAnswers.current === serial) return;
    reportedAnswers.current = serial;
    onAnswers(readyAnswers);
  }, [mode, readyAnswers, onAnswers]);

  useEffect(() => {
    if (mode !== "live" || !recipientToken || !slug) return;
    fetch(`/api/public/${slug}/open`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: recipientToken }),
    });
  }, [mode, recipientToken, slug]);

  function showError(value) {
    if (!value) return "";
    return value.startsWith("chrome.") ? t(value) : value;
  }

  if (!pages.length || !page) {
    return (
      <ThemedFrame theme={theme} embedded={embedded}>
        {switcher}
        {logo}
        <p>{t("chrome.empty")}</p>
      </ThemedFrame>
    );
  }

  function setValue(questionId, value) {
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
    setErrors((prev) => {
      if (!prev[questionId]) return prev;
      const next = { ...prev };
      delete next[questionId];
      return next;
    });
  }

  async function goNext() {
    const pageErrors = validatePage(view, page, readyAnswers, variableInput);
    if (Object.keys(pageErrors).length) {
      setErrors(pageErrors);
      return;
    }
    const next = nextStep(view, page.id, null, readyAnswers, variableInput);
    if (next.type === "loop") {
      setFormError("chrome.loop");
      return;
    }
    if (next.type === "page") {
      const loop = stack.some((step) => step.pageId === next.pageId);
      if (loop) {
        setFormError("chrome.loop");
        return;
      }
      setStack((prev) => [...prev, { pageId: next.pageId, startQuestionId: null }]);
      setFormError("");
      return;
    }
    const ending = next.id === "screenout" ? "screenout" : "complete";
    setEndId(ending);
    if (mode === "preview") {
      setDone(true);
      return;
    }
    setPending(true);
    setFormError("");
    try {
      await api(`/api/public/${slug}/respond`, {
        method: "POST",
        body: {
          answers: viewed.trace.answers,
          path: stack,
          startedAt: startedAt.current,
          recipientToken,
          params: queryParams,
          locale: localized.locale,
        },
      });
      const thanks = new URLSearchParams({ lang: localized.locale });
      if (ending === "screenout") thanks.set("end", "screenout");
      if (embedded) thanks.set("embed", "1");
      const host = window.location.hostname;
      const onSubdomain = host.endsWith(".insightomat.com") && host !== "www.insightomat.com";
      const path = onSubdomain ? "/dziekujemy" : `/a/${slug}/dziekujemy`;
      window.location.href = `${path}?${thanks.toString()}`;
    } catch (error) {
      setFormError(error.message);
      setPending(false);
    }
  }

  if (done) {
    return (
      <ThemedFrame theme={theme} embedded={embedded}>
        {switcher}
        {logo}
        <h2 className="text-2xl font-semibold">{endId === "screenout" ? theme.screenOutTitle : theme.thankYouTitle}</h2>
        <p className="mt-3 text-sm leading-6 opacity-80">{endId === "screenout" ? theme.screenOutText : theme.thankYouText}</p>
        <button
          type="button"
          className="mt-6 rounded-lg px-4 py-2 text-sm font-medium"
          style={{ background: theme.primary, color: ink }}
          onClick={() => {
            setDone(false);
            setEndId("complete");
            setStack([{ pageId: pages[0].id, startQuestionId: null }]);
            setAnswers({});
            setErrors({});
          }}
        >
          {t("chrome.again")}
        </button>
      </ThemedFrame>
    );
  }

  return (
    <ThemedFrame theme={theme} embedded={embedded}>
      {switcher}
      {mode === "preview" ? <p className="mb-4 text-xs font-medium uppercase tracking-wide opacity-60">{t("chrome.preview")}</p> : null}
      {logo}
      <div className="mb-5 h-1.5 overflow-hidden rounded-full" style={{ background: "color-mix(in srgb, currentColor 12%, transparent)" }}>
        <div className="h-full rounded-full" style={{ width: `${progress}%`, background: theme.primary }} />
      </div>
      <p className="text-xs font-medium uppercase tracking-wide opacity-60">{t("chrome.page", { page: pageIndex + 1, total: pages.length })}</p>
      {visible[0]?.type === "text" ? null : <h1 className="mt-2 text-2xl font-semibold tracking-tight">{view.title}</h1>}
      {visible[0]?.type !== "text" && stack.length === 1 && view.description ? <p className="mt-2 text-sm leading-6 opacity-80">{view.description}</p> : null}
      <div className="mt-6 space-y-7">
        {visible.map((question) => (
          <QuestionInput
            key={question.id}
            question={question}
            value={readyAnswers[question.id]}
            onChange={(value) => setValue(question.id, value)}
            error={errors[question.id] ? answerText(errors[question.id], t) : ""}
            primary={theme.primary}
            branches={question.type === "branch" ? branches : []}
            t={t}
            mode={mode}
            slug={slug}
            recipientToken={recipientToken}
            locale={localized.locale}
            onBusy={(busy) => {
              if (busy) mediaBusy.current.add(question.id);
              else mediaBusy.current.delete(question.id);
              setMediaPending(mediaBusy.current.size > 0);
            }}
          />
        ))}
      </div>
      {formError ? <p className="mt-4 text-sm text-rose-600">{showError(formError)}</p> : null}
      <div className="mt-8 flex flex-wrap gap-2">
        {stack.length > 1 ? (
          <button
            type="button"
            className="rounded-lg border px-4 py-2 text-sm font-medium"
            style={{ borderColor: "color-mix(in srgb, currentColor 18%, transparent)" }}
            onClick={() => {
              setStack((prev) => prev.slice(0, -1));
              setErrors({});
              setFormError("");
            }}
          >
            {t("chrome.back")}
          </button>
        ) : null}
        <button
          type="button"
          className="rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-60"
          style={{ background: theme.primary, color: ink }}
          onClick={goNext}
          disabled={pending || mediaPending}
        >
          {pending ? t("chrome.sending") : upcoming.type === "page" ? theme.buttonText : mode === "preview" ? t("chrome.finish") : t("chrome.submit")}
        </button>
      </div>
    </ThemedFrame>
  );
}

