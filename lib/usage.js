import mongoose from "mongoose";
import { connectDb } from "@/lib/db";
import { Survey, UsageDay } from "@/models";

export const DEMO_DAILY_LIMITS = {
  tokens: 100_000,
  surveysSent: 100,
  emailsSent: 200,
  apiOperations: 1_000,
};

const MAX_DAYS = 366;
const METRICS = ["tokens", "promptTokens", "completionTokens", "surveysSent", "emailsSent", "apiOperations"];

export function usageDay(date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Europe/Warsaw",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);
  const pick = (type) => parts.find((part) => part.type === type)?.value || "";
  return `${pick("year")}-${pick("month")}-${pick("day")}`;
}

export function formatUsageDay(day) {
  const [year, month, date] = String(day || "").split("-").map(Number);
  if (!year || !month || !date) return String(day || "");
  return new Intl.DateTimeFormat("pl-PL", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year, month - 1, date)));
}

function shortUsageDay(day) {
  const [, month, date] = String(day || "").split("-");
  if (!month || !date) return String(day || "");
  return `${Number(date)}.${Number(month)}`;
}

function shiftDay(day, amount) {
  const [year, month, date] = day.split("-").map(Number);
  const next = new Date(Date.UTC(year, month - 1, date));
  next.setUTCDate(next.getUTCDate() + amount);
  const y = next.getUTCFullYear();
  const m = String(next.getUTCMonth() + 1).padStart(2, "0");
  const d = String(next.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function validDay(value) {
  const day = String(value || "");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return "";
  const [year, month, date] = day.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, date));
  if (utc.getUTCFullYear() !== year || utc.getUTCMonth() !== month - 1 || utc.getUTCDate() !== date) return "";
  return day;
}

function daySpan(from, to) {
  const [y1, m1, d1] = from.split("-").map(Number);
  const [y2, m2, d2] = to.split("-").map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000) + 1;
}

export function usageWindow(from, to) {
  const today = usageDay();
  let end = validDay(to) || today;
  let start = validDay(from) || shiftDay(end, -29);
  if (start > end) [start, end] = [end, start];
  if (daySpan(start, end) > MAX_DAYS) start = shiftDay(end, -(MAX_DAYS - 1));
  return { from: start, to: end };
}

function units(value) {
  const number = Math.floor(Number(value) || 0);
  return number > 0 ? number : 0;
}

function blankRow() {
  return {
    tokens: 0,
    promptTokens: 0,
    completionTokens: 0,
    surveysSent: 0,
    emailsSent: 0,
    apiOperations: 0,
  };
}

function overLimit(row) {
  return {
    tokens: row.tokens > DEMO_DAILY_LIMITS.tokens,
    surveysSent: row.surveysSent > DEMO_DAILY_LIMITS.surveysSent,
    emailsSent: row.emailsSent > DEMO_DAILY_LIMITS.emailsSent,
    apiOperations: row.apiOperations > DEMO_DAILY_LIMITS.apiOperations,
  };
}

function isDuplicate(error) {
  return error?.code === 11000 || error?.cause?.code === 11000;
}

export async function recordUsage(input = {}) {
  const teamId = input.teamId;
  if (!teamId || !mongoose.isValidObjectId(teamId)) return;
  const inc = {};
  for (const key of METRICS) {
    const value = units(input[key]);
    if (value) inc[key] = value;
  }
  if (!Object.keys(inc).length) return;
  const surveyId = input.surveyId && mongoose.isValidObjectId(input.surveyId) ? input.surveyId : null;
  const day = usageDay();
  const filter = { teamId, surveyId, day };
  try {
    await connectDb();
    try {
      await UsageDay.updateOne(filter, { $inc: inc, $setOnInsert: { teamId, surveyId, day } }, { upsert: true });
    } catch (error) {
      if (!isDuplicate(error)) throw error;
      await UsageDay.updateOne(filter, { $inc: inc });
    }
  } catch (error) {
    console.error("Zużycie:", error?.message || error);
  }
}

export async function usageReport({ teamId, surveyId = "", from = "", to = "" } = {}) {
  const window = usageWindow(from, to);
  const empty = {
    teamId: String(teamId || ""),
    surveyId: "",
    from: window.from,
    to: window.to,
    limits: DEMO_DAILY_LIMITS,
    totals: blankRow(),
    days: [],
    surveys: [],
    note: "Limity są pokazowe i nie blokują operacji.",
  };
  if (!mongoose.isValidObjectId(teamId)) return fillDays(empty, window);
  await connectDb();
  const surveys = (await Survey.find({ teamId }).select("title").sort({ title: 1 }).lean()).map((survey) => ({
    id: String(survey._id),
    title: survey.title,
  }));
  let selected = String(surveyId || "");
  if (selected && selected !== "none" && !surveys.some((survey) => survey.id === selected)) selected = "";
  const match = {
    teamId: new mongoose.Types.ObjectId(String(teamId)),
    day: { $gte: window.from, $lte: window.to },
  };
  if (selected === "none") match.surveyId = null;
  else if (selected) match.surveyId = new mongoose.Types.ObjectId(selected);
  const rows = await UsageDay.aggregate([
    { $match: match },
    {
      $group: {
        _id: "$day",
        tokens: { $sum: "$tokens" },
        promptTokens: { $sum: "$promptTokens" },
        completionTokens: { $sum: "$completionTokens" },
        surveysSent: { $sum: "$surveysSent" },
        emailsSent: { $sum: "$emailsSent" },
        apiOperations: { $sum: "$apiOperations" },
      },
    },
  ]);
  return fillDays({ ...empty, teamId: String(teamId), surveyId: selected, surveys }, window, rows);
}

function fillDays(report, window, rows = []) {
  const byDay = new Map(rows.map((row) => [row._id, row]));
  const days = [];
  const totals = blankRow();
  for (let cursor = window.from; cursor <= window.to; cursor = shiftDay(cursor, 1)) {
    const source = byDay.get(cursor);
    const point = {
      day: cursor,
      label: formatUsageDay(cursor),
      axis: shortUsageDay(cursor),
      ...blankRow(),
    };
    if (source) {
      for (const key of METRICS) point[key] = source[key] || 0;
    }
    point.over = overLimit(point);
    for (const key of METRICS) totals[key] += point[key];
    days.push(point);
  }
  return { ...report, totals, days };
}
