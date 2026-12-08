import { isContentBlock } from "@/lib/labels";
import { translate } from "@/lib/locale";
import { formatAnswer, listQuestions } from "@/lib/logic";
import { labelTokens } from "@/lib/pipe";
import { maxDiffDesign } from "@/lib/maxdiff";
import { aiValue, guardsPii } from "@/lib/pii";
import { normalizeProbeSettings, probeExportText, probeSample } from "@/lib/probe";
import { formatFiles, isFile, presentFiles } from "@/lib/files";
import { isRecording, normalizeRecordingSettings, presentRecording, recordingExportText } from "@/lib/recording";

function answeredValues(question, responses) {
  const values = [];
  for (const response of responses) {
    const answer = (response.answers || []).find((item) => item.questionId === question.id);
    if (!answer || answer.value == null || answer.value === "") continue;
    if (Array.isArray(answer.value) && answer.value.length === 0) continue;
    values.push(answer.value);
  }
  return values;
}

function aiTextsOf(question, responses, toText) {
  const answers = responses.map((response) => (response.answers || []).find((item) => item.questionId === question.id)).filter(Boolean);
  if (!answers.some((answer) => guardsPii(question, answer))) return null;
  return answers
    .map((answer) => aiValue(question, answer))
    .filter((value) => value != null && value !== "")
    .map(toText)
    .filter(Boolean);
}

function withAiTexts(item, question, responses, toText) {
  const aiTexts = aiTextsOf(question, responses, toText);
  return aiTexts ? { ...item, aiTexts: aiTexts.slice(0, 50) } : item;
}

function definedTopics(question, settings) {
  if (settings.topicListId) return Array.isArray(question.settings?.topics) ? question.settings.topics : [];
  return settings.topics;
}

function sentimentOf(topics, responses, questionId, include = () => true) {
  const buckets = new Map(topics.map((topic) => [topic.id, { id: topic.id, label: topic.name, sum: 0, count: 0 }]));
  for (const response of responses) {
    const answer = (response.answers || []).find((item) => item.questionId === questionId);
    if (!include(answer)) continue;
    for (const topic of answer?.analysis?.topics || []) {
      const bucket = buckets.get(topic.id);
      if (!bucket || !topic.mentioned) continue;
      const score = Number(topic.score);
      if (!Number.isFinite(score)) continue;
      bucket.sum += Math.max(-1, Math.min(1, score));
      bucket.count += 1;
    }
  }
  return [...buckets.values()]
    .filter((bucket) => bucket.count)
    .map((bucket) => ({
      id: bucket.id,
      label: bucket.label,
      score: Math.round((bucket.sum / bucket.count) * 10) / 10,
      count: bucket.count,
    }));
}

function average(numbers) {
  if (!numbers.length) return null;
  const value = numbers.reduce((sum, item) => sum + item, 0) / numbers.length;
  return Math.round(value * 10) / 10;
}

export function summarize(survey, responses, locale = "en") {
  return listQuestions(survey)
    .filter((question) => !isContentBlock(question.type))
    .map((question) => {
    const values = answeredValues(question, responses);
    const base = {
      questionId: question.id,
      title: labelTokens(question.title, survey),
      type: question.type,
      total: values.length,
      avg: null,
      nps: null,
      caption: translate(locale, "Selection count"),
      items: [],
      texts: [],
      textTotal: 0,
      matrix: null,
    };
    if (["single", "dropdown", "multi"].includes(question.type)) {
      const items = (question.options || []).map((option) => ({ id: option.id, label: labelTokens(option.label, survey), value: 0 }));
      let other = 0;
      for (const value of values) {
        const selected = Array.isArray(value) ? value : [value];
        for (const id of selected) {
          const match = items.find((item) => item.id === id);
          if (!match) other += 1;
          else match.value += 1;
        }
      }
      if (other) items.push({ label: translate(locale, "Other answer"), value: other });
      return { ...base, items };
    }
    if (question.type === "rating" || question.type === "nps") {
      const min = question.type === "nps" ? 0 : 1;
      const max = question.type === "nps" ? 10 : Number(question.settings?.max) || 5;
      const counts = new Map();
      const numbers = [];
      for (const value of values) {
        const number = Number(value);
        if (Number.isNaN(number)) continue;
        numbers.push(number);
        counts.set(number, (counts.get(number) || 0) + 1);
      }
      const items = [];
      for (let score = min; score <= max; score += 1) items.push({ label: String(score), value: counts.get(score) || 0 });
      let nps = null;
      if (question.type === "nps" && numbers.length) {
        const promoters = numbers.filter((score) => score >= 9).length / numbers.length;
        const detractors = numbers.filter((score) => score <= 6).length / numbers.length;
        nps = Math.round((promoters - detractors) * 100);
      }
      return { ...base, items, avg: average(numbers), nps, total: numbers.length, caption: translate(locale, "Response count") };
    }
    if (question.type === "number") {
      const numbers = values.map(Number).filter((value) => !Number.isNaN(value));
      const distinct = [...new Set(numbers)];
      if (distinct.length > 12) {
        return {
          ...base,
          avg: average(numbers),
          total: numbers.length,
          texts: numbers.slice(0, 50).map(String),
          textTotal: numbers.length,
        };
      }
      const items = distinct
        .sort((a, b) => a - b)
        .map((value) => ({ label: String(value), value: numbers.filter((item) => item === value).length }));
      return { ...base, items, avg: average(numbers), total: numbers.length, caption: translate(locale, "Response count") };
    }
    if (question.type === "maxdiff") {
      const sets = maxDiffDesign(question).sets;
      const counts = new Map((question.options || []).map((option) => [option.id, { best: 0, worst: 0 }]));
      for (const value of values) {
        if (!Array.isArray(value)) continue;
        value.forEach((entry, index) => {
          const set = sets[index];
          if (!set || !entry) return;
          if (set.includes(entry.best) && counts.has(entry.best)) counts.get(entry.best).best += 1;
          if (entry.worst !== entry.best && set.includes(entry.worst) && counts.has(entry.worst)) counts.get(entry.worst).worst += 1;
        });
      }
      const maxdiff = (question.options || [])
        .map((option) => {
          const row = counts.get(option.id) || { best: 0, worst: 0 };
          return { id: option.id, label: labelTokens(option.label, survey), best: row.best, worst: row.worst, score: row.best - row.worst };
        })
        .sort((a, b) => b.score - a.score || b.best - a.best || a.label.localeCompare(b.label, "pl"));
      return {
        ...base,
        maxdiff,
        items: maxdiff.map((row) => ({ label: row.label, value: row.score })),
        caption: translate(locale, "Score (most − least important)"),
      };
    }
    if (question.type === "ranking") {
      const sums = new Map();
      const counts = new Map();
      for (const value of values) {
        if (!Array.isArray(value)) continue;
        value.forEach((id, index) => {
          sums.set(id, (sums.get(id) || 0) + index + 1);
          counts.set(id, (counts.get(id) || 0) + 1);
        });
      }
      const items = (question.options || [])
        .filter((option) => counts.get(option.id))
        .map((option) => ({
          label: labelTokens(option.label, survey),
          value: Math.round((sums.get(option.id) / counts.get(option.id)) * 10) / 10,
        }))
        .sort((a, b) => a.value - b.value);
      return { ...base, items, caption: translate(locale, "Average rank") };
    }
    if (question.type === "matrix") {
      const columns = (question.columns || []).map((column) => ({ ...column, label: labelTokens(column.label, survey) }));
      const rows = (question.rows || []).map((row) => ({
        id: row.id,
        label: labelTokens(row.label, survey),
        counts: Object.fromEntries(columns.map((column) => [column.id, 0])),
      }));
      for (const value of values) {
        if (!value || typeof value !== "object") continue;
        for (const row of rows) {
          const columnId = value[row.id];
          if (row.counts[columnId] != null) row.counts[columnId] += 1;
        }
      }
      return { ...base, matrix: { columns, rows } };
    }
    if (isRecording(question.type)) {
      const settings = normalizeRecordingSettings(question.settings);
      const clips = [];
      for (const response of responses) {
        const answer = (response.answers || []).find((item) => item.questionId === question.id);
        const media = presentRecording(question, answer);
        if (!media) continue;
        clips.push(media);
      }
      const sentiment = settings.topicsEnabled
        ? sentimentOf(definedTopics(question, settings), responses, question.id, (answer) => Boolean(presentRecording(question, answer)))
        : [];
      return { ...base, sentiment, clips: clips.slice(0, 50), clipTotal: clips.length, total: clips.length };
    }
    if (isFile(question.type)) {
      const files = [];
      for (const response of responses) {
        const answer = (response.answers || []).find((item) => item.questionId === question.id);
        files.push(...presentFiles(question, answer));
      }
      return { ...base, files: files.slice(0, 50), fileTotal: files.length };
    }
    if (question.type === "probe") {
      const settings = normalizeProbeSettings(question.settings);
      const texts = values.map((value) => probeSample(value)).filter(Boolean);
      const sentiment = settings.topicsEnabled ? sentimentOf(definedTopics(question, settings), responses, question.id) : [];
      return withAiTexts({ ...base, sentiment, texts: texts.slice(0, 50), textTotal: texts.length, total: texts.length }, question, responses, probeSample);
    }
    if (question.type === "branch") {
      const counts = new Map();
      for (const response of responses) {
        const answer = (response.answers || []).find((item) => item.questionId === question.id);
        const id = String(answer?.value || "").trim();
        if (!id) continue;
        const current = counts.get(id) || { label: String(answer.display || id), value: 0 };
        current.value += 1;
        if (answer.display) current.label = String(answer.display);
        counts.set(id, current);
      }
      const items = [...counts.values()].sort((a, b) => b.value - a.value || a.label.localeCompare(b.label, "pl"));
      const total = items.reduce((sum, item) => sum + item.value, 0);
      return { ...base, items, total, caption: translate(locale, "Selection count") };
    }
    const texts = values.map((value) => String(value).trim()).filter(Boolean);
    return withAiTexts({ ...base, texts: texts.slice(0, 50), textTotal: texts.length, total: texts.length }, question, responses, (value) => String(value).trim());
  });
}

export function compactSummary(surveyTitle, summary, total) {
  return {
    title: surveyTitle,
    responseCount: total,
    questions: summary.map((item) => ({
      title: item.title,
      type: item.type,
      total: item.total,
      avg: item.avg,
      nps: item.nps,
      items: (item.items || []).slice(0, 20),
      sentiment: (item.sentiment || []).slice(0, 8).map((row) => ({ label: row.label, score: row.score, count: row.count })),
      samples: (
        item.aiTexts
          ? item.aiTexts
          : item.texts?.length
          ? item.texts
          : [...(item.files || []).map((file) => file.name), ...(item.clips || []).map((clip) => clip.transcript || clip.summary)]
      )
        .filter(Boolean)
        .slice(0, 20)
        .map((text) => String(text).slice(0, 300)),
    })),
  };
}

export function answerDisplay(question, answer) {
  if (!answer) return "";
  if (question?.type === "probe" || answer?.type === "probe") return probeExportText(question, answer);
  if (isRecording(question?.type)) return recordingExportText(question, answer);
  if (isFile(question?.type || answer?.type)) return formatFiles(answer.value) || answer.display || "";
  if (answer.display) return answer.display;
  return formatAnswer(question, answer.value);
}
