import { loadBySlug } from "@/lib/access";
import { fail } from "@/lib/http";
import { logoResponse, readSurveyLogo } from "@/lib/logo";

export const dynamic = "force-dynamic";

export async function GET(_request, { params }) {
  const { slug } = await params;
  try {
    const loaded = await loadBySlug(slug);
    if (!loaded) return fail("Nie znaleziono ankiety", 404);
    const file = await readSurveyLogo(loaded.survey._id);
    if (!file) return fail("Brak logo", 404);
    return logoResponse(file, "public");
  } catch {
    return fail("Nie udało się odczytać logo", 500);
  }
}
