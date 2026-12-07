"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { LanguageSwitch } from "@/components/LanguageSwitch";
import { QuestionInput } from "@/components/QuestionInput";
import { SurveyLogo, surveyLogoSrc } from "@/components/SurveyLogo";
import { ThemedFrame } from "@/components/ThemedFrame";
import { Icon } from "@/components/icons";
import { api } from "@/components/ui";
import { attachBranchOptions } from "@/lib/branchList";
import { answerText, localizedSurvey, rememberLocale } from "@/lib/i18n";
import { nextStep, surveyView, validatePage } from "@/lib/logic";
import { pipeSurvey } from "@/lib/pipe";
import { probeDone, probeFilled } from "@/lib/probe";
import { buttonInk, resolveTheme } from "@/lib/theme";

function openingPageId(pages, startPageId) {
  if (startPageId && pages.some((page) => page.id === startPageId)) return startPageId;
  return pages[0]?.id;
}

function surveyForPage(survey, pageId, answers, variables) {
  const viewed = surveyView(survey, answers, variables);
  if (!pageId) return { survey, viewed };
  const onPage = viewed.trace.questions.filter((item) => item.pageId === pageId);
  const reached = onPage.some((item) => item.status === "visible" || item.status === "hidden");
  if (reached || !onPage.length) return { survey, viewed };
  const index = (survey.pages || []).findIndex((item) => item.id === pageId);
  if (index <= 0) return { survey, viewed };
  const pages = survey.pages.slice(index).map((item, itemIndex) => (itemIndex === 0 ? { ...item, displayCondition: undefined } : item));
  const sliced = { ...survey, pages };
  return { survey: sliced, viewed: surveyView(sliced, answers, variables) };
}

export function SurveyRunner({ survey, mode = "live", slug = "", previewToken = "", recipientToken = "", queryParams = {}, embedded = false, initialLocale = "", branches = [], onAnswers, variableValues = {}, pipeCatalog = null, startPageId = "", attributes = {}, captchaSiteKey = "", initialAnswers = null, initialPageId = "" }) {
  const [locale, setLocale] = useState(initialLocale || survey.i18n?.source || "pl");
  const [stack, setStack] = useState(() => [{ pageId: openingPageId(survey.pages || [], initialPageId || startPageId), startQuestionId: null }]);
  const [answers, setAnswers] = useState(() => (initialAnswers && typeof initialAnswers === "object" && !Array.isArray(initialAnswers) ? initialAnswers : {}));
  const [captchaPassed, setCaptchaPassed] = useState(!captchaSiteKey);
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [pending, setPending] = useState(false);
  const [mediaPending, setMediaPending] = useState(false);
  const [probeId, setProbeId] = useState("");
  const [probeDraft, setProbeDraft] = useState("");
  const [probeError, setProbeError] = useState("");
  const [probeWaiting, setProbeWaiting] = useState(false);
  const [done, setDone] = useState(false);
  const [endId, setEndId] = useState("complete");
  const startedAt = useRef(new Date().toISOString());
  const reportedAnswers = useRef("");
  const startedPing = useRef(false);
  const captchaBox = useRef(null);
  const draftTimer = useRef(null);
  const startPromise = useRef(null);
  const draftPayload = useRef(null);
  const mediaBusy = useRef(new Set());
  const localized = useMemo(() => localizedSurvey(survey, locale), [survey, locale]);
  const view = useMemo(() => attachBranchOptions(localized.survey, branches), [localized.survey, branches]);
  const t = localized.t;
  const pages = view.pages || [];
  const current = stack[stack.length - 1];
  const page = pages.find((item) => item.id === current?.pageId) || pages[0];
  const variableInput = useMemo(() => ({ params: queryParams, values: variableValues, attributes }), [queryParams, variableValues, attributes]);
  const logicPageId = mode === "preview" ? page?.id || "" : "";
  const viewed = useMemo(() => surveyForPage(view, logicPageId, answers, variableInput).viewed, [view, logicPageId, answers, variableInput]);
  const display = useMemo(
    () =>
      pipeSurvey(
        { ...view, theme: resolveTheme(view.theme) },
        {
          catalog: pipeCatalog || view,
          answers: viewed.trace?.answers || {},
          variables: viewed.trace?.variables || {},
          preview: mode === "preview",
        }
      ),
    [view, viewed, mode, pipeCatalog]
  );
  const theme = display.theme || resolveTheme(view.theme);
  const displayPage = display.pages.find((item) => item.id === page?.id) || page;
  const renderQuestion = (question) => displayPage?.questions?.find((item) => item.id === question.id) || question;
  const readyAnswers = viewed.answers;
  const visibleIds = new Set(viewed.trace.questions.filter((item) => item.pageId === page?.id && item.status === "visible").map((item) => item.id));
  const visible = page ? page.questions.filter((question) => visibleIds.has(question.id)) : [];
  const shown = probeId ? visible.filter((question) => question.id === probeId) : visible;
  const pageIndex = Math.max(0, pages.findIndex((item) => item.id === page?.id));
  const progress = pages.length ? Math.round(((pageIndex + 1) / pages.length) * 100) : 0;
  const upcoming = page ? nextStep(surveyForPage(view, logicPageId, readyAnswers, variableInput).survey, page.id, null, readyAnswers, variableInput) : { type: "end", id: "complete" };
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
    setProbeId("");
    setProbeDraft("");
    setProbeError("");
    setProbeWaiting(false);
  }, [page?.id]);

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
    if (!captchaSiteKey || captchaPassed) return undefined;
    let widgetId = null;
    let alive = true;
    const script = document.createElement("script");
    script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
    script.async = true;
    script.onload = () => {
      if (!alive || !captchaBox.current || !window.turnstile) return;
      widgetId = window.turnstile.render(captchaBox.current, {
        sitekey: captchaSiteKey,
        callback: async (token) => {
          try {
            await api(`/api/public/${slug}/captcha`, { method: "POST", body: { token, recipientToken } });
            if (alive) setCaptchaPassed(true);
          } catch (error) {
            if (alive) setFormError(error.message);
          }
        },
      });
    };
    document.body.appendChild(script);
    return () => {
      alive = false;
      if (widgetId != null && window.turnstile) window.turnstile.remove(widgetId);
      script.remove();
    };
  }, [captchaPassed, captchaSiteKey, recipientToken, slug]);

  function showError(value) {
    if (!value) return "";
    return value.startsWith("chrome.") ? t(value) : value;
  }

  if (!pages.length || !page) {
    return (
      <ThemedFrame theme={theme} embedded={embedded} footerLead={t("chrome.footer_tagline")}>
        {switcher}
        {logo}
        <p>{t("chrome.empty")}</p>
      </ThemedFrame>
    );
  }

  function rememberDraft(next, pageId) {
    if (mode !== "live" || !recipientToken || !captchaPassed) return;
    draftPayload.current = { answers: next, pageId: pageId || page?.id || "" };
    clearTimeout(draftTimer.current);
    draftTimer.current = setTimeout(() => {
      const payload = draftPayload.current;
      const pending = startPromise.current || Promise.resolve();
      pending.finally(() => {
        if (!payload) return;
        api(`/api/public/${slug}/draft`, {
          method: "POST",
          body: { token: recipientToken, answers: payload.answers, pageId: payload.pageId },
        }).catch(() => {});
      });
    }, 200);
  }

  function setValue(questionId, value) {
    const next = { ...readyAnswers, [questionId]: value };
    setAnswers((prev) => ({ ...prev, [questionId]: value }));
    rememberDraft(next, page?.id || "");
    setErrors((prev) => {
      if (!prev[questionId]) return prev;
      const next = { ...prev };
      delete next[questionId];
      return next;
    });
  }

  function turnsFrom(value) {
    if (typeof value === "string") {
      const text = value.trim();
      return text ? [{ role: "respondent", text }] : [];
    }
    if (!value || typeof value !== "object" || !Array.isArray(value.turns)) return [];
    return value.turns
      .filter((turn) => (turn.role === "respondent" || turn.role === "agent") && String(turn.text || "").trim())
      .map((turn) => ({ role: turn.role, text: String(turn.text).trim() }));
  }

  function questionsOnPage(answerMap) {
    const viewedNow = surveyForPage(view, logicPageId, answerMap, variableInput).viewed;
    const ids = new Set(
      viewedNow.trace.questions.filter((item) => item.pageId === page.id && item.status === "visible").map((item) => item.id)
    );
    return page.questions.filter((question) => ids.has(question.id));
  }

  function unfinishedProbe(questions, answerMap) {
    return questions.find((question) => question.type === "probe" && !probeDone(answerMap[question.id]) && probeFilled(answerMap[question.id]));
  }

  async function advance(answerMap) {
    const currentLogic = surveyForPage(view, logicPageId, answerMap, variableInput);
    const viewedNow = currentLogic.viewed;
    const next = nextStep(currentLogic.survey, page.id, null, viewedNow.answers, variableInput);
    if (next.type === "loop") {
      setFormError("chrome.loop");
      return;
    }
    if (next.type === "page") {
      rememberDraft(viewedNow.answers, next.pageId);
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
          answers: viewedNow.trace.answers,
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
      const path = onSubdomain ? "/thank-you" : `/a/${slug}/thank-you`;
      window.location.href = `${path}?${thanks.toString()}`;
    } catch (error) {
      setFormError(error.message);
      setPending(false);
    }
  }

  async function finishProbe(answerMap) {
    setAnswers(answerMap);
    setProbeDraft("");
    setProbeError("");
    const pendingProbe = unfinishedProbe(questionsOnPage(answerMap), answerMap);
    if (pendingProbe) {
      await openProbe(pendingProbe, answerMap);
      return;
    }
    setProbeId("");
    setProbeWaiting(false);
    await advance(answerMap);
  }

  async function requestProbe(question, turns, baseAnswers) {
    const endpoint = mode === "preview" ? (previewToken ? `/api/preview/${previewToken}/probe` : "") : `/api/public/${slug}/probe`;
    if (!endpoint) {
      setProbeId(question.id);
      setProbeError(t("chrome.probe_failed"));
      setProbeWaiting(false);
      return false;
    }
    setProbeId(question.id);
    setProbeWaiting(true);
    setProbeError("");
    setFormError("");
    try {
      const data = await api(endpoint, {
        method: "POST",
        body: {
          questionId: question.id,
          turns,
          answers: baseAnswers,
          locale: localized.locale,
          recipientToken,
        },
      });
      const nextTurns = data.followUp ? [...turns, { role: "agent", text: data.followUp }] : turns;
      const stored = { turns: nextTurns, summary: data.summary || "", done: Boolean(data.done) };
      const merged = { ...baseAnswers, [question.id]: stored };
      if (data.done) {
        setProbeWaiting(false);
        await finishProbe(merged);
        return true;
      }
      setAnswers(merged);
      setProbeDraft("");
      setProbeWaiting(false);
      return true;
    } catch (error) {
      setProbeError(error.message || t("chrome.probe_failed"));
      setProbeWaiting(false);
      return false;
    }
  }

  async function openProbe(question, answerMap) {
    const turns = turnsFrom(answerMap[question.id]);
    if (!turns.length || turns[turns.length - 1].role === "agent") {
      setProbeId(question.id);
      setProbeWaiting(false);
      setProbeError("");
      return;
    }
    await requestProbe(question, turns, answerMap);
  }

  async function sendProbe() {
    const question = visible.find((item) => item.id === probeId);
    if (!question || probeWaiting) return;
    const existing = turnsFrom(readyAnswers[probeId]);
    if (probeError && !probeDraft.trim()) {
      await requestProbe(question, existing, readyAnswers);
      return;
    }
    const draft = probeDraft.trim();
    if (!draft) {
      setErrors((prev) => ({ ...prev, [probeId]: "required" }));
      return;
    }
    setErrors((prev) => {
      if (!prev[probeId]) return prev;
      const next = { ...prev };
      delete next[probeId];
      return next;
    });
    await requestProbe(question, [...existing, { role: "respondent", text: draft }], readyAnswers);
  }

  async function skipProbe() {
    if (!probeId || probeWaiting) return;
    const existing = turnsFrom(readyAnswers[probeId]);
    const draft = probeDraft.trim();
    const turns = draft ? [...existing, { role: "respondent", text: draft }] : existing;
    if (!turns.length) return;
    await finishProbe({ ...readyAnswers, [probeId]: { turns, summary: "", done: true } });
  }

  function leaveProbe() {
    const value = readyAnswers[probeId];
    const text = turnsFrom(value).find((turn) => turn.role === "respondent")?.text || "";
    setAnswers((prev) => ({ ...prev, [probeId]: text }));
    setProbeId("");
    setProbeDraft("");
    setProbeError("");
    setProbeWaiting(false);
    setFormError("");
  }

  async function goNext() {
    if (probeWaiting || pending) return;
    if (probeId) {
      await sendProbe();
      return;
    }
    const pageErrors = validatePage(surveyForPage(view, logicPageId, readyAnswers, variableInput).survey, page, readyAnswers, variableInput);
    if (Object.keys(pageErrors).length) {
      setErrors(pageErrors);
      return;
    }
    const pendingProbe = unfinishedProbe(visible, readyAnswers);
    if (pendingProbe) {
      setErrors({});
      await openProbe(pendingProbe, readyAnswers);
      return;
    }
    await advance(readyAnswers);
  }

  function engage(event) {
    if (mode !== "live" || !recipientToken || !captchaPassed || startedPing.current) return;
    const target = event.target;
    if (!(target instanceof Element) || !target.closest("[data-question]")) return;
    startedPing.current = true;
    startPromise.current = api(`/api/public/${slug}/start`, {
      method: "POST",
      body: { token: recipientToken, pageId: page?.id || "" },
    }).catch(() => {
      startedPing.current = false;
    });
  }

  if (!captchaPassed) {
    return (
      <ThemedFrame theme={theme} embedded={embedded} footerLead={t("chrome.footer_tagline")}>
        {switcher}
        {logo}
        <h1 className="text-2xl font-semibold tracking-tight">{display.title}</h1>
        <p className="mt-3 text-sm leading-6 opacity-80">{t("chrome.self_fill")}</p>
        <div ref={captchaBox} className="mt-6" />
        {formError ? <p className="mt-4 text-sm text-rose-600">{showError(formError)}</p> : null}
      </ThemedFrame>
    );
  }

  if (done) {
    return (
      <ThemedFrame theme={theme} embedded={embedded} footerLead={t("chrome.footer_tagline")}>
        {switcher}
        {logo}
        <h2 className="text-2xl font-semibold">{endId === "screenout" ? display.theme.screenOutTitle : display.theme.thankYouTitle}</h2>
        <p className="mt-3 text-sm leading-6 opacity-80">{endId === "screenout" ? display.theme.screenOutText : display.theme.thankYouText}</p>
        <button
          type="button"
          className="mt-6 inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium"
          style={{ background: theme.primary, color: ink }}
          onClick={() => {
            setDone(false);
            setEndId("complete");
            setStack([{ pageId: openingPageId(pages, startPageId), startQuestionId: null }]);
            setAnswers({});
            setErrors({});
          }}
        >
          <Icon name="refresh" />
          {t("chrome.again")}
        </button>
      </ThemedFrame>
    );
  }

  return (
    <ThemedFrame theme={theme} embedded={embedded} footerLead={t("chrome.footer_tagline")}>
      {switcher}
      {mode === "preview" ? <p className="mb-4 text-xs font-medium uppercase tracking-wide opacity-60">{t("chrome.preview")}</p> : null}
      {logo}
      <div className="mb-5 h-1.5 overflow-hidden rounded-full" style={{ background: "color-mix(in srgb, currentColor 12%, transparent)" }}>
        <div className="h-full rounded-full" style={{ width: `${progress}%`, background: theme.primary }} />
      </div>
      <p className="text-xs font-medium uppercase tracking-wide opacity-60">{t("chrome.page", { page: pageIndex + 1, total: pages.length })}</p>
      {displayPage?.description ? <p className="mt-2 text-sm leading-6 opacity-80">{displayPage.description}</p> : null}
      {visible[0]?.type === "text" ? null : <h1 className="mt-2 text-2xl font-semibold tracking-tight">{display.title}</h1>}
      {visible[0]?.type !== "text" && stack.length === 1 && page?.id === pages[0]?.id && display.description ? <p className="mt-2 text-sm leading-6 opacity-80">{display.description}</p> : null}
      <div className="mt-6 space-y-7" onPointerDown={engage} onKeyDown={engage}>
        {(shown.length ? shown : visible).map((question) => (
          <div key={question.id} data-question={question.id}>
          <QuestionInput
            key={question.id}
            question={renderQuestion(question)}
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
            probeActive={probeId === question.id}
            probeWaiting={probeId === question.id && probeWaiting}
            probeDraft={probeId === question.id ? probeDraft : ""}
            onProbeDraft={(value) => {
              setProbeDraft(value);
              setErrors((prev) => {
                if (!probeId || !prev[probeId]) return prev;
                const next = { ...prev };
                delete next[probeId];
                return next;
              });
            }}
            onBusy={(busy) => {
              if (busy) mediaBusy.current.add(question.id);
              else mediaBusy.current.delete(question.id);
              setMediaPending(mediaBusy.current.size > 0);
            }}
          />
          </div>
        ))}
      </div>
      {probeError ? <p className="mt-4 text-sm text-rose-600">{showError(probeError)}</p> : null}
      {formError ? <p className="mt-4 text-sm text-rose-600">{showError(formError)}</p> : null}
      <div className="mt-8 flex flex-wrap gap-2">
        {probeId ? (
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium"
            style={{ borderColor: "color-mix(in srgb, currentColor 18%, transparent)" }}
            onClick={leaveProbe}
            disabled={probeWaiting}
          >
            <Icon name="arrow-left" />
            {t("chrome.back")}
          </button>
        ) : stack.length > 1 ? (
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium"
            style={{ borderColor: "color-mix(in srgb, currentColor 18%, transparent)" }}
            onClick={() => {
              setStack((prev) => prev.slice(0, -1));
              setErrors({});
              setFormError("");
            }}
          >
            <Icon name="arrow-left" />
            {t("chrome.back")}
          </button>
        ) : null}
        {probeError ? (
          <button
            type="button"
            className="inline-flex items-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium"
            style={{ borderColor: "color-mix(in srgb, currentColor 18%, transparent)" }}
            onClick={skipProbe}
            disabled={probeWaiting}
          >
            <Icon name="arrow-right" />
            {t("chrome.probe_skip")}
          </button>
        ) : null}
        <button
          type="button"
          className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-60"
          style={{ background: theme.primary, color: ink }}
          onClick={goNext}
          disabled={pending || mediaPending || probeWaiting}
        >
          <Icon name={probeError ? "refresh" : probeId ? "send" : upcoming.type === "page" ? "arrow-right" : mode === "preview" ? "check" : "send"} />
          {probeWaiting ? t("chrome.probe_wait") : probeError ? t("chrome.probe_retry") : probeId ? t("chrome.submit") : pending ? t("chrome.sending") : upcoming.type === "page" ? theme.buttonText : mode === "preview" ? t("chrome.finish") : t("chrome.submit")}
        </button>
      </div>
    </ThemedFrame>
  );
}

