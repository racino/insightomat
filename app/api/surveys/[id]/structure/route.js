import { NextResponse } from "next/server";
import { guard } from "@/lib/auth";
import { fail } from "@/lib/http";
import { surveyInTeam } from "@/lib/repo";
import { surveyFile } from "@/lib/transfer";
import { fileSlug, plain } from "@/lib/text";

export async function GET(_request, { params }) {
  const { id } = await params;
  const { ctx, response } = await guard();
  if (response) return response;
  const survey = await surveyInTeam(ctx.teamId, id);
  if (!survey) return fail("Nie znaleziono ankiety", 404);
  const file = surveyFile({
    title: survey.title,
    description: survey.description || "",
    status: survey.status,
    theme: plain(survey.theme || {}),
    pages: plain(survey.pages || []),
  });
  const filename = `${fileSlug(survey.title)}.json`;
  return new NextResponse(`${JSON.stringify(file, null, 2)}\n`, {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
