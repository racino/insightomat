"use client";

import { useMemo } from "react";
import { useT } from "@/components/locale";
import { explainPage, explainQuestion, pageLabel, questionLabel, questionsInOrder } from "@/lib/logicText";
import { traceSurvey } from "@/lib/rules";
import { fieldClass } from "@/lib/styles";

export function WhyPanel({ survey, answers = {}, variableValues = {}, onVariableValues }) {
  const { t, locale } = useT();
  const variables = survey?.variables || [];
  const trace = useMemo(() => traceSurvey(survey, answers, { values: variableValues }), [survey, answers, variableValues]);
  const order = questionsInOrder(survey);

  return (
    <aside className="min-w-0 space-y-3 rounded-2xl border border-line bg-card p-4 lg:sticky lg:top-[calc(1rem+var(--draft-sticky,0px))] lg:max-h-[calc(100dvh-2rem-var(--draft-sticky,0px))] lg:overflow-y-auto">
      <div>
        <h2 className="text-sm font-medium">{t("Why?")}</h2>
        <p className="mt-1 text-xs text-muted">{t("The same path the respondent sees.")}</p>
      </div>
      {variables.some((variable) => variable.type !== "score" && variable.type !== "assign") ? (
        <div className="space-y-2">
          {variables
            .filter((variable) => variable.type !== "score" && variable.type !== "assign")
            .map((variable) => (
              <label key={variable.id} className="block text-sm">
                <span className="mb-1.5 block font-medium">{variable.name || t("Variable")}</span>
                <input
                  className={fieldClass}
                  value={variableValues[variable.id] ?? ""}
                  onChange={(event) => onVariableValues?.({ ...variableValues, [variable.id]: event.target.value })}
                />
              </label>
            ))}
        </div>
      ) : null}
      {variables.some((variable) => variable.type === "score" || variable.type === "assign") ? (
        <div className="space-y-1">
          {variables
            .filter((variable) => variable.type === "score" || variable.type === "assign")
            .map((variable) => (
              <p key={variable.id} className="text-sm">
                {variable.name}: {trace.variables?.[variable.id] ?? "—"}
              </p>
            ))}
        </div>
      ) : null}
      {trace.loop ? <p className="text-sm">{t("Rules form a loop.")}</p> : null}
      <p className="text-sm">{trace.end?.id === "screenout" ? t("End: screen-out") : t("End: thank you")}</p>
      <div className="space-y-4">
        {trace.pages.map((state) => (
          <section key={state.id} className="space-y-2">
            <p className="text-sm font-medium">{pageLabel(survey, state.id, locale)}</p>
            <p className="text-xs leading-5 text-muted">{explainPage(survey, state, answers, variables, trace.variables || {}, locale)}</p>
            {order
              .filter((entry) => entry.page.id === state.id)
              .map((entry) => {
                const item = trace.questions.find((question) => question.id === entry.question.id);
                return (
                  <p key={entry.question.id} className="text-sm leading-5">
                    <span className="font-medium">{questionLabel(entry, survey, locale)}. </span>
                    {explainQuestion(survey, entry.question, item?.status || "unreached", answers, variables, trace.variables || {}, locale)}
                  </p>
                );
              })}
          </section>
        ))}
      </div>
    </aside>
  );
}