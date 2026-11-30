import mongoose from "mongoose";
import { activeBranches } from "@/lib/branchDirectory";
import { attachBranchOptions, surveyUsesBranches } from "@/lib/branchList";
import { connectDb } from "@/lib/db";
import { describeCondition } from "@/lib/logicText";
import { clampText } from "@/lib/text";
import { Collector, ResultFilter, Survey } from "@/models";

export const FILTER_LIMIT = 40;

export function filterNameKey(name) {
  return clampText(name, 80).toLocaleLowerCase("pl");
}

export function decorateSavedFilter(row, survey, collectorName = "") {
  const clauses = Array.isArray(row.clauses) ? row.clauses : [];
  const op = row.op === "or" ? "or" : "and";
  const collector = String(row.collector || "");
  return {
    id: String(row._id),
    name: row.name,
    surveyId: String(row.surveyId),
    surveyTitle: survey?.title || "Usunięta ankieta",
    surveyMissing: !survey,
    collector,
    collectorName: collector ? collectorName : "",
    from: row.from || "",
    to: row.to || "",
    op,
    clauses,
    description: describeCondition({ op, clauses }, survey || { pages: [] }),
  };
}

export async function listSavedFilters(teamId, surveyId = "") {
  await connectDb();
  const query = { teamId };
  if (surveyId) {
    if (!mongoose.isValidObjectId(surveyId)) return [];
    query.surveyId = surveyId;
  }
  const rows = await ResultFilter.find(query).sort({ name: 1 }).lean();
  if (!rows.length) return [];
  const surveyIds = [...new Set(rows.map((row) => String(row.surveyId)))];
  const surveys = await Survey.find({ _id: { $in: surveyIds }, teamId }).select("title pages teamId").lean();
  const branches = surveys.some((survey) => surveyUsesBranches(survey)) ? await activeBranches(teamId) : [];
  const prepared = new Map(
    surveys.map((survey) => [String(survey._id), surveyUsesBranches(survey) ? attachBranchOptions(survey, branches) : survey])
  );
  const collectors = await Collector.find({ teamId, surveyId: { $in: surveyIds } }).select("name surveyId").lean();
  const collectorNames = new Map(collectors.map((collector) => [String(collector._id), collector.name]));
  return rows.map((row) => decorateSavedFilter(row, prepared.get(String(row.surveyId)) || null, collectorNames.get(String(row.collector || "")) || ""));
}
