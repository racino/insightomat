import mongoose from "mongoose";
import { connectDb } from "@/lib/db";
import { publicBranch } from "@/lib/branchList";
import { BranchImport, Team } from "@/models";

function presentImport(doc, activeId) {
  return {
    id: String(doc._id),
    number: doc.number,
    filename: doc.filename || "",
    headers: doc.headers || [],
    mapping: doc.mapping || {},
    rowCount: doc.rowCount || 0,
    authorName: doc.authorName || "",
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
    active: String(doc._id) === activeId,
  };
}

export async function branchDirectory(teamId) {
  await connectDb();
  const team = await Team.findById(teamId).select("activeBranchImportId").lean();
  if (!team) return null;
  const activeId = team.activeBranchImportId ? String(team.activeBranchImportId) : "";
  const imports = await BranchImport.find({ teamId })
    .sort({ number: -1 })
    .select("number filename headers mapping rowCount authorName createdAt")
    .lean();
  let branches = [];
  if (activeId && mongoose.isValidObjectId(activeId)) {
    const active = await BranchImport.findOne({ _id: activeId, teamId }).select("rows").lean();
    branches = (active?.rows || []).map(publicBranch).filter((branch) => branch.id);
  }
  return {
    activeId,
    count: branches.length,
    hasCoordinates: branches.some((branch) => branch.lat != null && branch.lng != null),
    branches,
    imports: imports.map((doc) => presentImport(doc, activeId)),
  };
}

export async function activeBranches(teamId) {
  const directory = await branchDirectory(teamId);
  return directory?.branches || [];
}
