import { redirect } from "next/navigation";
import { CollectorsPanel } from "@/components/CollectorsPanel";
import { SurveyHeader } from "@/components/SurveyHeader";
import { getSession } from "@/lib/auth";
import { mailConfigured } from "@/lib/config";
import { translator } from "@/lib/locale/server";
import { turnstileConfigured } from "@/lib/inviteGate";
import { listAttributeKeys } from "@/lib/contacts";
import { loadWorkspace } from "@/lib/repo";
import { noticeClass } from "@/lib/styles";
import { emailLimitText, emailQuota } from "@/lib/usage";
import { Team } from "@/models";

export async function generateMetadata() {
  const { t } = await translator();
  return { title: t("Survey collecting") };
}

export default async function CollectPage({ params, searchParams }) {
  const { id } = await params;
  const query = await searchParams;
  const ctx = await getSession();
  if (!ctx) redirect("/login");
  const { t, locale } = await translator();
  const workspace = await loadWorkspace(ctx, id);
  if (!workspace) return null;
  const canWrite = workspace.access === "edit";
  const [team, attributeKeys, quota] = await Promise.all([
    Team.findById(ctx.teamId).select("smtp").lean(),
    listAttributeKeys(ctx.teamId),
    emailQuota(ctx.teamId),
  ]);
  return (
    <div className="space-y-4">
      <SurveyHeader survey={workspace.survey} canWrite={canWrite} />
      {workspace.survey.status !== "open" ? (
        <p className={noticeClass("info")}>
          {t("Collecting is off. Recipients will see the survey when you turn it on.")}
        </p>
      ) : null}
      <CollectorsPanel
        surveyId={id}
        surveyTitle={workspace.survey.title}
        collectors={workspace.collectors}
        canWrite={canWrite}
        mailReady={mailConfigured(team)}
        attributeKeys={attributeKeys}
        accountEmail={ctx.user.email}
        pages={workspace.survey.pages || []}
        theme={workspace.survey.theme}
        captchaReady={turnstileConfigured()}
        initialCampaign={typeof query.campaign === "string" ? query.campaign : ""}
        initialView={typeof query.view === "string" ? query.view : ""}
        emailLimitMessage={quota.reached ? emailLimitText(locale) : ""}
      />
    </div>
  );
}