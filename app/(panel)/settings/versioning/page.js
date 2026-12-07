import { redirect } from "next/navigation";
import { PageIntro } from "@/components/brand";
import { SettingsTabs } from "@/components/SettingsTabs";
import { VersioningSettings } from "@/components/VersioningSettings";
import { getSession } from "@/lib/auth";
import { translator } from "@/lib/locale/server";
import { accessMap } from "@/lib/library";
import { Survey } from "@/models";

export async function generateMetadata() {
  const { t } = await translator();
  return { title: t("Versioning") };
}

export default async function VersioningPage() {
  const ctx = await getSession();
  if (!ctx) redirect("/login");
  const { t } = await translator();
  const [surveys, access] = await Promise.all([
    Survey.find({ teamId: ctx.teamId }).sort({ updatedAt: -1 }).select("title versioning").lean(),
    accessMap(ctx, "survey"),
  ]);
  const items = surveys
    .filter((survey) => access.get(String(survey._id)) && access.get(String(survey._id)) !== "none")
    .map((survey) => ({
      id: String(survey._id),
      title: survey.title,
      versioning: survey.versioning !== false,
      canWrite: access.get(String(survey._id)) === "edit",
    }));
  return (
    <div className="space-y-6">
      <PageIntro
        title={t("Versioning")}
        text={t("Turn off versioning per survey. By default every edit waits for publish and stays in history. Checking saves further edits immediately without a new version.")}
      />
      <SettingsTabs />
      <VersioningSettings canWrite={ctx.role !== "viewer"} surveys={items} />
    </div>
  );
}