import { fail } from "@/lib/http";
import { connectDb } from "@/lib/db";
import { logoResponse, readSurveyLogo } from "@/lib/logo";
import { Survey } from "@/models";

export const dynamic = "force-dynamic";

export async function GET(_request, { params }) {
  const { token } = await params;
  const value = String(token || "");
  if (value.length < 16) return fail("Nie znaleziono podglądu", 404);
  try {
    await connectDb();
    const survey = await Survey.findOne({ draftPreviewToken: value }).select("_id");
    if (!survey) return fail("Nie znaleziono podglądu", 404);
    const file = await readSurveyLogo(survey._id);
    if (!file) return fail("Brak logo", 404);
    return logoResponse(file, "private");
  } catch {
    return fail("Nie udało się odczytać logo", 500);
  }
}
