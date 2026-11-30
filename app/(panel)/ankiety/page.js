import { redirect } from "next/navigation";
import { Library } from "@/components/Library";
import { AccountError } from "@/lib/account/errors";
import { getSession } from "@/lib/auth";
import { aiEnabled } from "@/lib/config";
import { libraryIndex, listLibrary } from "@/lib/library";

export const metadata = { title: "Pulpit" };

export default async function SurveysPage({ searchParams }) {
  const ctx = await getSession();
  if (!ctx) redirect("/logowanie");
  const sp = await searchParams;
  const folderId = typeof sp.folder === "string" ? sp.folder : "";
  try {
    const library = await listLibrary(ctx, folderId);
    const index = await libraryIndex(ctx.teamId);
    const blank = !index.nodes.some((node) => node.type === "survey" || node.type === "dashboard");
    return <Library library={library} aiEnabled={aiEnabled()} startSurvey={blank && library.canEdit} />;
  } catch (error) {
    if (error instanceof AccountError && folderId) redirect("/ankiety");
    throw error;
  }
}
