import { connectDb } from "@/lib/db";
import { cleanTopics, topicListIdOf } from "@/lib/recording";
import { clampText } from "@/lib/text";
import { Survey, TopicList } from "@/models";

export const TOPIC_LIST_LIMIT = 50;

export function topicListNameKey(name) {
  return clampText(name, 80).toLocaleLowerCase("pl");
}

export function presentTopicList(doc) {
  return {
    id: String(doc._id),
    name: doc.name,
    topics: cleanTopics(doc.topics),
  };
}

export async function teamTopicLists(teamId) {
  await connectDb();
  const rows = await TopicList.find({ teamId }).sort({ name: 1 }).lean();
  return rows.map(presentTopicList);
}

export function applyTopicLists(survey, lists) {
  const byId = new Map();
  for (const list of lists || []) {
    const id = topicListIdOf(list.id);
    if (id) byId.set(id, cleanTopics(list.topics));
  }
  return {
    ...survey,
    pages: (survey.pages || []).map((page) => ({
      ...page,
      questions: (page.questions || []).map((question) => {
        const id = topicListIdOf(question?.settings?.topicListId);
        if (!id) return question;
        return {
          ...question,
          settings: { ...question.settings, topics: byId.get(id) || [] },
        };
      }),
    })),
  };
}

export function topicsForSettings(settings, lists) {
  const id = topicListIdOf(settings?.topicListId);
  if (!id) return cleanTopics(settings?.topics);
  const list = (lists || []).find((item) => topicListIdOf(item.id) === id);
  return list ? cleanTopics(list.topics) : [];
}

function pagesUseList(pages, id) {
  for (const page of pages || []) {
    for (const question of page?.questions || []) {
      if (topicListIdOf(question?.settings?.topicListId).toLowerCase() === String(id || "").toLowerCase()) return true;
    }
  }
  return false;
}

export async function topicListUsed(teamId, id) {
  await connectDb();
  const surveys = await Survey.find({ teamId }).select("pages draft").lean();
  return surveys.some((survey) => pagesUseList(survey.pages, id) || pagesUseList(survey.draft?.pages, id));
}
