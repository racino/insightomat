import { NextResponse } from "next/server";
import { appUrl } from "@/lib/config";
import { connectDb } from "@/lib/db";
import { presentWidget, renderWidgetScript } from "@/lib/widget";
import { Collector, Survey } from "@/models";

export const dynamic = "force-dynamic";

export async function GET(_request, { params }) {
  const { slug } = await params;
  let config = null;
  try {
    await connectDb();
    const collector = await Collector.findOne({ slug }).select("type status slug surveyId widget").lean();
    if (collector?.type === "widget") {
      const survey = await Survey.findById(collector.surveyId).select("status").lean();
      const widget = presentWidget(collector.widget);
      config = {
        slug: collector.slug,
        surveyUrl: `${appUrl()}/a/${collector.slug}`,
        ...widget,
        auto: collector.status === "active" && survey?.status === "open",
      };
    }
  } catch (error) {
    console.error(error);
    config = null;
  }
  return new NextResponse(renderWidgetScript(config), {
    headers: {
      "Content-Type": "application/javascript; charset=utf-8",
      "Cache-Control": "public, max-age=60",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
