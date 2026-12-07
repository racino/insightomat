import mongoose from "mongoose";
import { ACCOUNT_EMAIL_LIMIT, ACCOUNT_TOKEN_LIMIT, formatAccountCount } from "@/lib/config";
import { connectDb } from "@/lib/db";
import { translate } from "@/lib/locale";
import { MemberUsageDay, Survey, Team, UsageDay } from "@/models";

export { ACCOUNT_EMAIL_LIMIT, ACCOUNT_TOKEN_LIMIT };

export const DEMO_DAILY_LIMITS = {
  tokens: 100_000,
  surveysSent: 100,
  emailsSent: 200,
  apiOperations: 1_000,
  storageMb: 1024,
};

export const ACCOUNT_EMAIL_LIMIT_MESSAGE = "You have reached the limit of {limit} emails per account. Sending is paused.";
export const ACCOUNT_TOKEN_LIMIT_MESSAGE = "You have reached the limit of {limit} tokens per account. Further AI use is paused.";

export function emailLimitText(locale = "en") {
  return translate(locale, ACCOUNT_EMAIL_LIMIT_MESSAGE, { limit: formatAccountCount(ACCOUNT_EMAIL_LIMIT) });
}

export function tokenLimitText(locale = "en") {
  return translate(locale, ACCOUNT_TOKEN_LIMIT_MESSAGE, { limit: formatAccountCount(ACCOUNT_TOKEN_LIMIT) });
}

export function presentMessage(locale, message) {
  if (message === ACCOUNT_EMAIL_LIMIT_MESSAGE) return emailLimitText(locale);
  if (message === ACCOUNT_TOKEN_LIMIT_MESSAGE) return tokenLimitText(locale);
  return translate(locale, message);
}

const MAX_DAYS = 366;
const BYTES_IN_MB = 1024 * 1024;
const COUNTERS = ["tokens", "promptTokens", "completionTokens", "surveysSent", "emailsSent", "apiOperations"];
const METRICS = [...COUNTERS, "storageBytes"];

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

function bytesToMb(bytes) {
  return Math.round(((Number(bytes) || 0) / BYTES_IN_MB) * 1000) / 1000;
}

function blankRow() {
  return {
    tokens: 0,
    promptTokens: 0,
    completionTokens: 0,
    surveysSent: 0,
    emailsSent: 0,
    apiOperations: 0,
    storageMb: 0,
  };
}

function overLimit(row, bytes) {
  return {
    tokens: row.tokens > DEMO_DAILY_LIMITS.tokens,
    surveysSent: row.surveysSent > DEMO_DAILY_LIMITS.surveysSent,
    emailsSent: row.emailsSent > DEMO_DAILY_LIMITS.emailsSent,
    apiOperations: row.apiOperations > DEMO_DAILY_LIMITS.apiOperations,
    storageMb: bytes > DEMO_DAILY_LIMITS.storageMb * BYTES_IN_MB,
  };
}

function isDuplicate(error) {
  return error?.code === 11000 || error?.cause?.code === 11000;
}

async function bumpUsage(model, filter, insert, inc) {
  try {
    await model.updateOne(filter, { $inc: inc, $setOnInsert: insert }, { upsert: true });
  } catch (error) {
    if (!isDuplicate(error)) throw error;
    await model.updateOne(filter, { $inc: inc });
  }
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
  const userId = input.userId && mongoose.isValidObjectId(input.userId) ? input.userId : null;
  const day = usageDay();
  try {
    await connectDb();
    await bumpUsage(UsageDay, { teamId, surveyId, day }, { teamId, surveyId, day }, inc);
    if (userId) {
      await bumpUsage(MemberUsageDay, { teamId, userId, surveyId, day }, { teamId, userId, surveyId, day }, inc);
    }
    if (inc.tokens) await Team.updateOne({ _id: teamId }, { $inc: { tokensUsed: inc.tokens } });
  } catch (error) {
    console.error("Zużycie:", error?.message || error);
  }
}

export async function memberUsage({ teamId, userId } = {}) {
  const window = usageWindow("", "");
  const blank = {
    from: window.from,
    to: window.to,
    tokens: 0,
    surveysSent: 0,
    emailsSent: 0,
    apiOperations: 0,
  };
  if (!mongoose.isValidObjectId(teamId) || !mongoose.isValidObjectId(userId)) return blank;
  await connectDb();
  const [row] = await MemberUsageDay.aggregate([
    {
      $match: {
        teamId: new mongoose.Types.ObjectId(String(teamId)),
        userId: new mongoose.Types.ObjectId(String(userId)),
        day: { $gte: window.from, $lte: window.to },
      },
    },
    {
      $group: {
        _id: null,
        tokens: { $sum: "$tokens" },
        surveysSent: { $sum: "$surveysSent" },
        emailsSent: { $sum: "$emailsSent" },
        apiOperations: { $sum: "$apiOperations" },
      },
    },
  ]);
  if (!row) return blank;
  return {
    ...blank,
    tokens: row.tokens || 0,
    surveysSent: row.surveysSent || 0,
    emailsSent: row.emailsSent || 0,
    apiOperations: row.apiOperations || 0,
  };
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
        storageBytes: { $sum: "$storageBytes" },
      },
    },
  ]);
  return fillDays({ ...empty, teamId: String(teamId), surveyId: selected, surveys }, window, rows);
}

function fillDays(report, window, rows = []) {
  const byDay = new Map(rows.map((row) => [row._id, row]));
  const days = [];
  const totals = blankRow();
  let totalBytes = 0;
  for (let cursor = window.from; cursor <= window.to; cursor = shiftDay(cursor, 1)) {
    const source = byDay.get(cursor);
    const point = {
      day: cursor,
      label: formatUsageDay(cursor),
      axis: shortUsageDay(cursor),
      ...blankRow(),
    };
    if (source) {
      for (const key of COUNTERS) point[key] = source[key] || 0;
    }
    const bytes = source?.storageBytes || 0;
    point.storageMb = bytesToMb(bytes);
    point.over = overLimit(point, bytes);
    for (const key of COUNTERS) totals[key] += point[key];
    totalBytes += bytes;
    days.push(point);
  }
  totals.storageMb = bytesToMb(totalBytes);
  return { ...report, totals, days };
}

export async function tokenQuota(teamId) {
  const limit = ACCOUNT_TOKEN_LIMIT;
  const blank = { used: 0, limit, remaining: limit, reached: false };
  if (!mongoose.isValidObjectId(teamId)) return blank;
  await connectDb();
  const team = await Team.findById(teamId).select("tokensUsed").lean();
  const used = Math.max(0, Math.floor(Number(team?.tokensUsed) || 0));
  return { used, limit, remaining: Math.max(0, limit - used), reached: used >= limit };
}

export async function emailQuota(teamId) {
  const limit = ACCOUNT_EMAIL_LIMIT;
  const blank = { used: 0, limit, remaining: limit, reached: false };
  if (!mongoose.isValidObjectId(teamId)) return blank;
  await connectDb();
  const team = await Team.findById(teamId).select("emailsSent").lean();
  const used = Math.max(0, Math.floor(Number(team?.emailsSent) || 0));
  return { used, limit, remaining: Math.max(0, limit - used), reached: used >= limit };
}

export async function reserveEmailSlot(teamId) {
  if (!mongoose.isValidObjectId(teamId)) return { ok: false };
  await connectDb();
  const team = await Team.findOneAndUpdate(
    {
      _id: teamId,
      $expr: { $lt: [{ $ifNull: ["$emailsSent", 0] }, ACCOUNT_EMAIL_LIMIT] },
    },
    { $inc: { emailsSent: 1 } },
    { new: true }
  ).select("emailsSent");
  if (!team) return { ok: false };
  return { ok: true, used: team.emailsSent || 0 };
}

export async function releaseEmailSlot(teamId) {
  if (!mongoose.isValidObjectId(teamId)) return;
  await connectDb();
  await Team.updateOne({ _id: teamId, emailsSent: { $gt: 0 } }, { $inc: { emailsSent: -1 } });
}
