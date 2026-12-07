import { redirect } from "next/navigation";
import { PageIntro } from "@/components/brand";
import { SettingsTabs } from "@/components/SettingsTabs";
import { VersioningSettings } from "@/components/VersioningSettings";
import { getSession } from "@/lib/auth";
import { connectDb } from "@/lib/db";
import { accessMap } from "@/lib/library";
import { Survey } from "@/models";

export const metadata = { title: "Wersjonowanie" };

export default async function VersioningPage() {
  const ctx = await getSession();
  if (!ctx) redirect("/logowanie");
  await connectDb();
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
        title="Wersjonowanie"
        text="Domyślnie każda zmiana czeka na publikację i zostaje w historii. Zaznaczenie zapisuje kolejne edycje od razu, bez nowej wersji."
      />
      <SettingsTabs />
      <VersioningSettings canWrite={ctx.role !== "viewer"} surveys={items} />
    </div>
  );
}
