import { redirect } from "next/navigation";
import { PageIntro } from "@/components/brand";
import { DummyDataSettings } from "@/components/DummyDataSettings";
import { SettingsTabs } from "@/components/SettingsTabs";
import { getSession } from "@/lib/auth";
import { translator } from "@/lib/locale/server";
import { DUMMY_MAX_COUNT } from "@/lib/dummy";
import { accessMap } from "@/lib/library";
import { COLLECTOR_LABELS } from "@/lib/labels";
import { teamSurveys } from "@/lib/repo";
import { Collector, SurveyResponse } from "@/models";

export async function generateMetadata() {
  const { t } = await translator();
  return { title: t("Test data") };
}

export default async function DummyDataPage({ searchParams }) {
  const sp = await searchParams;
  const ctx = await getSession();
  if (!ctx) redirect("/login");
  const { t, locale } = await translator();
  const [list, access] = await Promise.all([teamSurveys(ctx.teamId), accessMap(ctx, "survey")]);
  const visible = list.items.filter((survey) => access.get(survey.id) === "edit");
  const requested = typeof sp.surveyId === "string" ? sp.surveyId : "";
  const surveyId = visible.some((survey) => survey.id === requested) ? requested : "";
  const collectors = surveyId
    ? await Collector.find({ surveyId, teamId: ctx.teamId }).sort({ createdAt: 1 }).select("name type").lean()
    : [];
  const dummyCount = surveyId
    ? await SurveyResponse.countDocuments({ surveyId, teamId: ctx.teamId, source: "dummy" })
    : 0;
  return (
    <div className="space-y-6">
      <PageIntro
        title={t("Test data")}
        text={t("AI builds a pool of answers for open questions and hidden fields once. Responses mix that pool with random closed answers. Recordings and files stay empty.")}
      />
      <SettingsTabs />
      <DummyDataSettings
        key={surveyId || "none"}
        canWrite={ctx.role !== "viewer"}
        surveys={visible.map((survey) => ({ id: survey.id, title: survey.title }))}
        surveyId={surveyId}
        dummyCount={dummyCount}
        maxCount={DUMMY_MAX_COUNT}
        collectors={collectors.map((collector) => ({
          id: String(collector._id),
          name: collector.name || t("Collect"),
          typeLabel: COLLECTOR_LABELS[collector.type] || collector.type,
        }))}
      />
    </div>
  );
}