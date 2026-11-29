"use client";

import { useEffect, useRef, useState } from "react";
import { QuestionInput } from "@/components/QuestionInput";
import { SurveyLogo, surveyLogoSrc } from "@/components/SurveyLogo";
import { ThemedFrame } from "@/components/ThemedFrame";
import { api } from "@/components/ui";
import { nextStep, validatePage, visibleQuestions } from "@/lib/logic";
import { buttonInk, resolveTheme } from "@/lib/theme";

export function SurveyRunner({ survey, mode = "live", slug = "", recipientToken = "", queryParams = {}, embedded = false }) {
  const theme = resolveTheme(survey.theme);
  const pages = survey.pages || [];
  const [stack, setStack] = useState(() => [{ pageId: pages[0]?.id, startQuestionId: null }]);
  const [answers, setAnswers] = useState({});
  const [errors, setErrors] = useState({});
  const [formError, setFormError] = useState("");
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const startedAt = useRef(new Date().toISOString());
  const current = stack[stack.length - 1];
  const page = pages.find((item) => item.id === current?.pageId) || pages[0];
  const visible = page ? visibleQuestions(page, current?.startQuestionId) : [];
  const readyAnswers = withDefaults(survey, stack, answers);
  const pageIndex = Math.max(0, pages.findIndex((item) => item.id === page?.id));
  const progress = pages.length ? Math.round(((pageIndex + 1) / pages.length) * 100) : 0;
  const upcoming = page ? nextStep(survey, page.id, current?.startQuestionId, readyAnswers) : { type: "end" };
  const ink = buttonInk(theme.primary);
  const logo = (
    <SurveyLogo
      src={surveyLogoSrc({
        hasLogo: survey.hasLogo,
        logoUrl: theme.logoUrl,
        surveyId: survey.id,
        slug,
        version: survey.logoVersion,
        logoToken: survey.logoToken,
        prefer: mode === "preview" ? "editor" : "public",
      })}
    />
  );

  useEffect(() => {
    if (mode !== "live" || !recipientToken || !slug) return;
    fetch(`/api/public/${slug}/open`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: recipientToken }),
    });
  }, [mode, recipientToken, slug]);

  if (!pages.length || !page) {
    return (
      <ThemedFrame theme={theme} embedded={embedded}>
        {logo}
        <p>Ta ankieta nie ma jeszcze pytań.</p>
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
    const pageErrors = validatePage(page, readyAnswers, current.startQuestionId);
    if (Object.keys(pageErrors).length) {
      setErrors(pageErrors);
      return;
    }
    const next = nextStep(survey, page.id, current.startQuestionId, readyAnswers);
    if (next.type === "page") {
      const loop = stack.some((step) => step.pageId === next.pageId && (step.startQuestionId || null) === (next.startQuestionId || null));
      if (loop) {
        setFormError("Reguła tworzy pętlę. Zmień logikę albo odpowiedź.");
        return;
      }
      setStack((prev) => [...prev, { pageId: next.pageId, startQuestionId: next.startQuestionId }]);
      setFormError("");
      return;
    }
    if (mode === "preview") {
      setDone(true);
      return;
    }
    setPending(true);
    setFormError("");
    try {
      await api(`/api/public/${slug}/respond`, {
        method: "POST",
        body: { answers: readyAnswers, path: stack, startedAt: startedAt.current, recipientToken, params: queryParams },
      });
      window.location.href = `/a/${slug}/dziekujemy`;
    } catch (error) {
      setFormError(error.message);
      setPending(false);
    }
  }

  if (done) {
    return (
      <ThemedFrame theme={theme} embedded={embedded}>
        {logo}
        <h2 className="text-2xl font-semibold">{theme.thankYouTitle}</h2>
        <p className="mt-3 text-sm leading-6 opacity-80">{theme.thankYouText}</p>
        <button
          type="button"
          className="mt-6 rounded-lg px-4 py-2 text-sm font-medium"
          style={{ background: theme.primary, color: ink }}
          onClick={() => {
            setDone(false);
            setStack([{ pageId: pages[0].id, startQuestionId: null }]);
            setAnswers({});
            setErrors({});
          }}
        >
          Wypełnij ponownie
        </button>
      </ThemedFrame>
    );
  }

  return (
    <ThemedFrame theme={theme} embedded={embedded}>
      {mode === "preview" ? <p className="mb-4 text-xs font-medium uppercase tracking-wide opacity-60">Podgląd — odpowiedzi nie są zapisywane</p> : null}
      {logo}
      <div className="mb-5 h-1.5 overflow-hidden rounded-full" style={{ background: "color-mix(in srgb, currentColor 12%, transparent)" }}>
        <div className="h-full rounded-full" style={{ width: `${progress}%`, background: theme.primary }} />
      </div>
      <p className="text-xs font-medium uppercase tracking-wide opacity-60">
        Strona {pageIndex + 1} z {pages.length}
      </p>
      <h1 className="mt-2 text-2xl font-semibold tracking-tight">{stack.length === 1 ? survey.title : page.title}</h1>
      {stack.length === 1 && survey.description ? <p className="mt-2 text-sm leading-6 opacity-80">{survey.description}</p> : null}
      {stack.length > 1 && page.description ? <p className="mt-2 text-sm leading-6 opacity-80">{page.description}</p> : null}
      {stack.length === 1 && page.title && page.title !== survey.title ? <h2 className="mt-6 text-lg font-semibold">{page.title}</h2> : null}
      {stack.length === 1 && page.description ? <p className="mt-1 text-sm opacity-75">{page.description}</p> : null}
      <div className="mt-6 space-y-7">
        {visible.map((question) => (
          <QuestionInput
            key={question.id}
            question={question}
            value={readyAnswers[question.id]}
            onChange={(value) => setValue(question.id, value)}
            error={errors[question.id]}
            primary={theme.primary}
          />
        ))}
      </div>
      {formError ? <p className="mt-4 text-sm text-rose-600">{formError}</p> : null}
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
            Wstecz
          </button>
        ) : null}
        <button
          type="button"
          className="rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-60"
          style={{ background: theme.primary, color: ink }}
          onClick={goNext}
          disabled={pending}
        >
          {pending ? "Wysyłanie…" : upcoming.type === "end" ? (mode === "preview" ? "Zakończ" : "Wyślij") : theme.buttonText}
        </button>
      </div>
    </ThemedFrame>
  );
}

function withDefaults(survey, stack, answers) {
  const next = { ...answers };
  for (const step of stack) {
    const page = (survey.pages || []).find((item) => item.id === step.pageId);
    if (!page) continue;
    for (const question of visibleQuestions(page, step.startQuestionId)) {
      if (question.type === "ranking" && !next[question.id]) {
        next[question.id] = (question.options || []).map((option) => option.id);
      }
    }
  }
  return next;
}
