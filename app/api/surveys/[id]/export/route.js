import { NextResponse } from "next/server";
import { guard } from "@/lib/auth";
import { exportFilename, toCsv, toXlsx } from "@/lib/export";
import { fail } from "@/lib/http";
import { exportRows } from "@/lib/repo";

export async function GET(request, { params }) {
  const { id } = await params;
  const { ctx, response } = await guard();
  if (response) return response;
  const url = new URL(request.url);
  const format = url.searchParams.get("format") === "xlsx" ? "xlsx" : "csv";
  const data = await exportRows(ctx.teamId, id, {
    collector: url.searchParams.get("collector") || "",
    from: url.searchParams.get("from") || "",
    to: url.searchParams.get("to") || "",
  });
  if (!data) return fail("Nie znaleziono ankiety", 404);
  const filename = exportFilename(data.survey.title, format);
  if (format === "csv") {
    return new NextResponse(toCsv(data.survey, data.rows, data.names), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${filename}"`,
      },
    });
  }
  const file = await toXlsx(data.survey, data.rows, data.names, data.summary);
  return new NextResponse(new Uint8Array(file), {
    headers: {
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
    },
  });
}
