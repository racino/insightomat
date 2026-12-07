import { redirect } from "next/navigation";
import { Library } from "@/components/Library";
import { AccountError } from "@/lib/account/errors";
import { getSession } from "@/lib/auth";
import { aiEnabled } from "@/lib/config";
import { translator } from "@/lib/locale/server";
import { libraryIndex, listLibrary } from "@/lib/library";

export async function generateMetadata() {
  const { t } = await translator();
  return { title: t("Home") };
}

export default async function SurveysPage({ searchParams }) {
  const ctx = await getSession();
  if (!ctx) redirect("/login");
  const sp = await searchParams;
  const folderId = typeof sp.folder === "string" ? sp.folder : "";
  try {
    const library = await listLibrary(ctx, folderId);
    const index = await libraryIndex(ctx.teamId);
    const blank = !index.nodes.some((node) => node.type === "survey" || node.type === "dashboard");
    return <Library library={library} aiEnabled={aiEnabled()} startSurvey={blank && library.canEdit} />;
  } catch (error) {
    if (error instanceof AccountError && folderId) redirect("/surveys");
    throw error;
  }
}