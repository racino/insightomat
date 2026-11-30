import { redirect } from "next/navigation";
import { PageIntro } from "@/components/brand";
import { SettingsTabs } from "@/components/SettingsTabs";
import { TopicListsPanel } from "@/components/TopicListsPanel";
import { getSession } from "@/lib/auth";
import { teamTopicLists } from "@/lib/topicLists";

export const metadata = { title: "Tematy AI" };

export default async function TopicListsPage() {
  const ctx = await getSession();
  if (!ctx) redirect("/logowanie");
  const lists = await teamTopicLists(ctx.teamId);
  return (
    <div className="space-y-6">
      <PageIntro title="Tematy AI" text="Listy tematów używane w pytaniach audio, wideo i pogłębienia odpowiedzi AI." />
      <SettingsTabs />
      <TopicListsPanel canManage={ctx.role !== "viewer"} lists={lists} />
    </div>
  );
}
