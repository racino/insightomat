import { NextResponse } from "next/server";
import { guard } from "@/lib/auth";
import { fail } from "@/lib/http";
import { surveyInTeam } from "@/lib/repo";
import { editorView } from "@/lib/revisions";
import { surveyFile } from "@/lib/transfer";
import { fileSlug } from "@/lib/text";

export async function GET(_request, { params }) {
  const { id } = await params;
  const { ctx, response } = await guard();
  if (response) return response;
  const survey = await surveyInTeam(ctx.teamId, id);
  if (!survey) return fail("Nie znaleziono ankiety", 404);
  const view = editorView(survey);
  const file = surveyFile({
    title: view.title,
    description: view.description,
    status: survey.status,
    theme: view.theme,
    pages: view.pages,
  });
  const filename = `${fileSlug(view.title)}.json`;
  return new NextResponse(`${JSON.stringify(file, null, 2)}\n`, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
