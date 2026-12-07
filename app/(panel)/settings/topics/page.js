import { redirect } from "next/navigation";
import { PageIntro } from "@/components/brand";
import { SettingsTabs } from "@/components/SettingsTabs";
import { TopicListsPanel } from "@/components/TopicListsPanel";
import { getSession } from "@/lib/auth";
import { translator } from "@/lib/locale/server";
import { teamTopicLists } from "@/lib/topicLists";

export async function generateMetadata() {
  const { t } = await translator();
  return { title: t("AI topics") };
}

export default async function TopicListsPage() {
  const ctx = await getSession();
  if (!ctx) redirect("/login");
  const { t } = await translator();
  const lists = await teamTopicLists(ctx.teamId);
  return (
    <div className="space-y-6">
      <PageIntro title={t("AI topics")} text={t("Topic lists used in audio, video, and AI follow-up questions.")} />
      <SettingsTabs />
      <TopicListsPanel canManage={ctx.role !== "viewer"} lists={lists} />
    </div>
  );
}