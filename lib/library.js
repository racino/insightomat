import mongoose from "mongoose";
import { cache } from "react";
import { AccountError } from "@/lib/account/errors";
import { connectDb } from "@/lib/db";
import { LIBRARY_DEPTH, accessChanges, accessDetail, accessMode, moveRejection, parentOf, rootNode } from "@/lib/libraryAccess";
import { clampText } from "@/lib/text";
import { AccessGrant, Dashboard, Folder, Membership, Survey, SurveyResponse, User } from "@/models";

const TYPES = new Set(["folder", "survey", "dashboard"]);

function idOf(value) {
  if (!value) return null;
  const id = String(value);
  return mongoose.isValidObjectId(id) ? id : null;
}

function asFolder(doc) {
  return {
    id: String(doc._id),
    type: "folder",
    parentId: doc.parentId ? String(doc.parentId) : null,
    folderId: null,
    createdBy: doc.createdBy ? String(doc.createdBy) : "",
    name: doc.name || "Folder",
    position: doc.position || 0,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
  };
}

function asSurvey(doc) {
  return {
    id: String(doc._id),
    type: "survey",
    parentId: null,
    folderId: doc.folderId ? String(doc.folderId) : null,
    createdBy: doc.createdBy ? String(doc.createdBy) : "",
    name: doc.title || "Ankieta",
    position: doc.position || 0,
    status: doc.status || "closed",
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
  };
}

function asDashboard(doc) {
  return {
    id: String(doc._id),
    type: "dashboard",
    parentId: null,
    folderId: doc.folderId ? String(doc.folderId) : null,
    createdBy: doc.createdBy ? String(doc.createdBy) : "",
    name: doc.name || "Dashboard",
    description: doc.description || "",
    widgets: Array.isArray(doc.widgets) ? doc.widgets.length : 0,
    position: doc.position || 0,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
  };
}

function compareNodes(left, right) {
  const byPosition = (left.position || 0) - (right.position || 0);
  if (byPosition) return byPosition;
  return left.name.localeCompare(right.name, "pl") || left.id.localeCompare(right.id);
}

async function readIndex(teamId) {
  await connectDb();
  const [folders, surveys, dashboards, grants] = await Promise.all([
    Folder.find({ teamId }).select("name parentId position createdBy createdAt updatedAt").lean(),
    Survey.find({ teamId }).select("title folderId position createdBy status createdAt updatedAt").lean(),
    Dashboard.find({ teamId }).select("name description folderId position createdBy widgets createdAt updatedAt").lean(),
    AccessGrant.find({ teamId }).select("nodeType nodeId subjectType subjectId mode").lean(),
  ]);
  const foldersById = new Map(folders.map((doc) => [String(doc._id), asFolder(doc)]));
  const nodes = [
    ...foldersById.values(),
    ...surveys.map(asSurvey),
    ...dashboards.map(asDashboard),
  ];
  const byKey = new Map(nodes.map((node) => [`${node.type}:${node.id}`, node]));
  const grantsByNodeId = new Map();
  for (const grant of grants) {
    const key = String(grant.nodeId);
    if (!grantsByNodeId.has(key)) grantsByNodeId.set(key, []);
    grantsByNodeId.get(key).push({
      subjectType: grant.subjectType,
      subjectId: grant.subjectId ? String(grant.subjectId) : "",
      mode: grant.mode,
    });
  }
  return { foldersById, nodes, byKey, grantsByNodeId };
}

export const libraryIndex = cache(readIndex);

function modeOf(ctx, node, index) {
  return accessMode({
    role: ctx.role,
    userId: ctx.user.id,
    node,
    foldersById: index.foldersById,
    grantsByNodeId: index.grantsByNodeId,
  });
}

export async function nodeAccess(ctx, type, id) {
  const nodeId = idOf(id);
  if (!TYPES.has(type) || !nodeId) return "none";
  const index = await libraryIndex(ctx.teamId);
  const node = index.byKey.get(`${type}:${nodeId}`);
  if (!node) return "none";
  return modeOf(ctx, node, index);
}

export async function accessMap(ctx, type) {
  const index = await libraryIndex(ctx.teamId);
  const map = new Map();
  for (const node of index.nodes) {
    if (type && node.type !== type) continue;
    map.set(node.id, modeOf(ctx, node, index));
  }
  return map;
}

export async function visibleNodeIds(ctx, type) {
  const map = await accessMap(ctx, type);
  return [...map.entries()].filter(([, mode]) => mode !== "none").map(([id]) => id);
}

async function membersOf(teamId) {
  const memberships = await Membership.find({ teamId }).select("userId role").lean();
  const users = await User.find({ _id: { $in: memberships.map((item) => item.userId) } }).select("name email").lean();
  const people = new Map(users.map((user) => [String(user._id), user]));
  return memberships
    .map((item) => ({
      id: String(item.userId),
      name: people.get(String(item.userId))?.name || "Osoba",
      email: people.get(String(item.userId))?.email || "",
      role: item.role,
    }))
    .sort((left, right) => left.name.localeCompare(right.name, "pl"));
}

export async function assertFolder(ctx, folderId, mode = "view") {
  const id = idOf(folderId);
  if (!id) throw new AccountError("Nie znaleziono folderu", 404);
  const index = await readIndex(ctx.teamId);
  const node = index.foldersById.get(id);
  if (!node) throw new AccountError("Nie znaleziono folderu", 404);
  const access = modeOf(ctx, node, index);
  if (access === "none" || (mode === "edit" && access !== "edit")) throw new AccountError("Nie znaleziono folderu", 404);
  return node;
}

export async function folderPlacement(ctx, folderId) {
  const parent = folderId ? idOf(folderId) : null;
  if (folderId && !parent) throw new AccountError("Nie znaleziono folderu", 404);
  if (parent) await assertFolder(ctx, parent, "edit");
  return { folderId: parent, position: await nextPosition(ctx.teamId, parent) };
}

export async function nextPosition(teamId, folderId) {
  await connectDb();
  const parent = idOf(folderId);
  const [folder, survey, dashboard] = await Promise.all([
    Folder.findOne({ teamId, parentId: parent }).sort({ position: -1 }).select("position").lean(),
    Survey.findOne({ teamId, folderId: parent }).sort({ position: -1 }).select("position").lean(),
    Dashboard.findOne({ teamId, folderId: parent }).sort({ position: -1 }).select("position").lean(),
  ]);
  return Math.max(folder?.position || 0, survey?.position || 0, dashboard?.position || 0) + 1;
}

function crumbsOf(folderId, foldersById) {
  const crumbs = [];
  const seen = new Set();
  let current = folderId ? foldersById.get(folderId) : null;
  while (current && !seen.has(current.id)) {
    seen.add(current.id);
    crumbs.push({ id: current.id, name: current.name });
    current = current.parentId ? foldersById.get(current.parentId) : null;
  }
  crumbs.reverse();
  return [{ id: "", name: "Pulpit" }, ...crumbs];
}

async function responseCounts(ids) {
  if (!ids.length) return new Map();
  const rows = await SurveyResponse.aggregate([
    { $match: { surveyId: { $in: ids.map((id) => new mongoose.Types.ObjectId(id)) } } },
    { $group: { _id: "$surveyId", n: { $sum: 1 } } },
  ]);
  return new Map(rows.map((row) => [String(row._id), row.n]));
}

export async function listLibrary(ctx, folderId = "") {
  const index = await libraryIndex(ctx.teamId);
  const parent = idOf(folderId);
  if (folderId && !parent) throw new AccountError("Nie znaleziono folderu", 404);
  let folder = null;
  let access = ctx.role === "viewer" ? "view" : "edit";
  if (parent) {
    folder = index.foldersById.get(parent) || null;
    if (!folder) throw new AccountError("Nie znaleziono folderu", 404);
    access = modeOf(ctx, folder, index);
    if (access === "none") throw new AccountError("Nie znaleziono folderu", 404);
  }
  const children = index.nodes
    .filter((node) => (parentOf(node) || null) === parent)
    .filter((node) => modeOf(ctx, node, index) !== "none")
    .sort(compareNodes);
  const counts = await responseCounts(children.filter((node) => node.type === "survey").map((node) => node.id));
  return {
    folder: folder ? { id: folder.id, name: folder.name } : null,
    access,
    canEdit: access === "edit" && ctx.role !== "viewer",
    breadcrumbs: crumbsOf(parent, index.foldersById),
    items: children.map((node) => ({
      type: node.type,
      id: node.id,
      name: node.name,
      access: modeOf(ctx, node, index),
      position: node.position || 0,
      createdAt: node.createdAt,
      ...(node.type === "survey" ? { status: node.status, responses: counts.get(node.id) || 0, updatedAt: node.updatedAt } : {}),
      ...(node.type === "dashboard" ? { description: node.description, widgets: node.widgets, updatedAt: node.updatedAt } : {}),
    })),
  };
}

export async function createFolder(ctx, { name, parentId } = {}) {
  const title = clampText(name, 80);
  if (!title) throw new AccountError("Podaj nazwę folderu");
  const parent = idOf(parentId);
  if (parentId && !parent) throw new AccountError("Nie znaleziono folderu", 404);
  const index = await readIndex(ctx.teamId);
  if (parent) {
    const parentNode = index.foldersById.get(parent);
    if (!parentNode || modeOf(ctx, parentNode, index) !== "edit") throw new AccountError("Nie znaleziono folderu", 404);
    const rejection = moveRejection({
      node: { id: "nowy", type: "folder", parentId: null },
      destinationId: parent,
      foldersById: index.foldersById,
    });
    if (rejection) throw new AccountError(rejection);
  }
  const position = await nextPosition(ctx.teamId, parent);
  const doc = await Folder.create({
    teamId: ctx.teamId,
    parentId: parent,
    name: title,
    position,
    createdBy: ctx.user.id,
  });
  return { id: String(doc._id) };
}

export async function renameFolder(ctx, id, name) {
  await assertFolder(ctx, id, "edit");
  const title = clampText(name, 80);
  if (!title) throw new AccountError("Podaj nazwę folderu");
  await Folder.updateOne({ _id: id, teamId: ctx.teamId }, { name: title });
  return { ok: true };
}

export async function deleteFolder(ctx, id) {
  const folderId = idOf(id);
  await assertFolder(ctx, folderId, "edit");
  const [childFolder, survey, dashboard] = await Promise.all([
    Folder.exists({ teamId: ctx.teamId, parentId: folderId }),
    Survey.exists({ teamId: ctx.teamId, folderId }),
    Dashboard.exists({ teamId: ctx.teamId, folderId }),
  ]);
  if (childFolder || survey || dashboard) throw new AccountError("Folder nie jest pusty");
  await Folder.deleteOne({ _id: folderId, teamId: ctx.teamId });
  await AccessGrant.deleteMany({ teamId: ctx.teamId, nodeType: "folder", nodeId: folderId });
  return { ok: true };
}

async function childNodes(teamId, parentId) {
  const parent = idOf(parentId);
  const [folders, surveys, dashboards] = await Promise.all([
    Folder.find({ teamId, parentId: parent }).select("name position").lean(),
    Survey.find({ teamId, folderId: parent }).select("title position").lean(),
    Dashboard.find({ teamId, folderId: parent }).select("name position").lean(),
  ]);
  return [
    ...folders.map((doc) => ({ type: "folder", id: String(doc._id), position: doc.position || 0, name: doc.name || "" })),
    ...surveys.map((doc) => ({ type: "survey", id: String(doc._id), position: doc.position || 0, name: doc.title || "" })),
    ...dashboards.map((doc) => ({ type: "dashboard", id: String(doc._id), position: doc.position || 0, name: doc.name || "" })),
  ].sort(compareNodes);
}

async function writeOrder(teamId, ordered, moved) {
  const groups = { folder: [], survey: [], dashboard: [] };
  ordered.forEach((item, position) => {
    const patch = { position };
    if (moved && moved.type === item.type && moved.id === item.id) {
      if (item.type === "folder") patch.parentId = moved.parent;
      else patch.folderId = moved.parent;
    }
    groups[item.type].push({
      updateOne: {
        filter: { _id: item.id, teamId },
        update: { $set: patch },
      },
    });
  });
  await Promise.all([
    groups.folder.length ? Folder.bulkWrite(groups.folder, { timestamps: false }) : null,
    groups.survey.length ? Survey.bulkWrite(groups.survey, { timestamps: false }) : null,
    groups.dashboard.length ? Dashboard.bulkWrite(groups.dashboard, { timestamps: false }) : null,
  ]);
}

function placed(node, parent) {
  if (node.type === "folder") return { ...node, parentId: parent };
  return { ...node, folderId: parent };
}

export async function moveNode(ctx, { type, id, folderId, beforeId, confirm } = {}) {
  if (!TYPES.has(type)) throw new AccountError("Nieznany rodzaj elementu");
  const nodeId = idOf(id);
  if (!nodeId) throw new AccountError("Nie znaleziono elementu", 404);
  const destination = folderId ? idOf(folderId) : null;
  if (folderId && !destination) throw new AccountError("Nie znaleziono folderu", 404);
  const index = await readIndex(ctx.teamId);
  const node = index.byKey.get(`${type}:${nodeId}`);
  if (!node || modeOf(ctx, node, index) !== "edit") throw new AccountError("Nie znaleziono elementu", 404);
  if (destination) {
    const target = index.foldersById.get(destination);
    if (!target || modeOf(ctx, target, index) !== "edit") throw new AccountError("Nie znaleziono folderu", 404);
  }
  const rejection = moveRejection({ node, destinationId: destination, foldersById: index.foldersById });
  if (rejection) throw new AccountError(rejection);

  const source = parentOf(node);
  const nodeAfter = placed(node, destination);
  const foldersAfter = new Map(index.foldersById);
  if (type === "folder") foldersAfter.set(node.id, placed(node, destination));
  const rootBefore = rootNode(node, index.foldersById);
  const rootAfter = rootNode(nodeAfter, foldersAfter);
  const rootChanged = (rootBefore?.id || "") !== (rootAfter?.id || "");
  if (rootChanged && !confirm) {
    const members = await membersOf(ctx.teamId);
    const diff = accessChanges({
      members,
      nodeBefore: node,
      nodeAfter,
      foldersBefore: index.foldersById,
      foldersAfter,
      grantsByNodeId: index.grantsByNodeId,
    });
    if (diff.lost.length || diff.gained.length || diff.changed.length) {
      const mark = (person) => ({ ...person, self: person.id === ctx.user.id });
      return {
        needsConfirm: true,
        effect: rootAfter && rootAfter.type === "folder" && rootAfter.id !== node.id ? "folder" : "own",
        sourceName: rootAfter?.type === "folder" ? rootAfter.name : "",
        lost: diff.lost.map(mark),
        gained: diff.gained.map(mark),
        changed: diff.changed.map(mark),
      };
    }
  }

  const sourceItems = (await childNodes(ctx.teamId, source)).filter((item) => !(item.type === type && item.id === nodeId));
  let destinationItems = source === destination ? sourceItems : await childNodes(ctx.teamId, destination);
  destinationItems = destinationItems.filter((item) => !(item.type === type && item.id === nodeId));
  let indexAt = destinationItems.length;
  const ahead = beforeId ? idOf(beforeId) : null;
  if (ahead) {
    const found = destinationItems.findIndex((item) => item.id === ahead);
    if (found >= 0) indexAt = found;
  }
  destinationItems.splice(indexAt, 0, { type, id: nodeId, name: node.name, position: 0 });
  if (source !== destination) await writeOrder(ctx.teamId, sourceItems);
  await writeOrder(ctx.teamId, destinationItems, { type, id: nodeId, parent: destination });
  return { ok: true };
}

async function authorOf(root, members) {
  if (!root?.createdBy) return null;
  const known = members.find((member) => member.id === root.createdBy);
  if (known) return known;
  const user = await User.findById(root.createdBy).select("name email").lean();
  if (!user) return null;
  return { id: String(user._id), name: user.name || "Autor", email: user.email || "", role: "" };
}

function personalMode(grants, userId) {
  const grant = (grants || []).find((item) => item.subjectType === "user" && item.subjectId === userId);
  return grant?.mode || "";
}

export async function getNodeAccess(ctx, type, id) {
  if (!TYPES.has(type)) throw new AccountError("Nieznany rodzaj elementu");
  const nodeId = idOf(id);
  if (!nodeId) throw new AccountError("Nie znaleziono elementu", 404);
  const index = await libraryIndex(ctx.teamId);
  const node = index.byKey.get(`${type}:${nodeId}`);
  if (!node) throw new AccountError("Nie znaleziono elementu", 404);
  const access = modeOf(ctx, node, index);
  if (access === "none") throw new AccountError("Nie znaleziono elementu", 404);
  const root = rootNode(node, index.foldersById);
  if (!root) throw new AccountError("Nie znaleziono elementu", 404);
  const grants = index.grantsByNodeId.get(root.id) || [];
  const members = await membersOf(ctx.teamId);
  const author = await authorOf(root, members);
  const inherited = root.id !== node.id;
  return {
    type: node.type,
    id: node.id,
    name: node.name,
    access,
    canEdit: access === "edit" && ctx.role !== "viewer",
    inherited,
    source: { type: root.type, id: root.id, name: root.name },
    suspended: inherited ? (index.grantsByNodeId.get(node.id) || []).length : 0,
    author: author ? { id: author.id, name: author.name, role: author.role } : null,
    teamMode: grants.find((grant) => grant.subjectType === "team")?.mode || "",
    members: members.map((member) => ({
      id: member.id,
      name: member.name,
      email: member.email,
      role: member.role,
      mode: personalMode(grants, member.id),
    })),
  };
}

export async function saveNodeAccess(ctx, { type, id, grants } = {}) {
  if (!TYPES.has(type)) throw new AccountError("Nieznany rodzaj elementu");
  const nodeId = idOf(id);
  if (!nodeId) throw new AccountError("Nie znaleziono elementu", 404);
  const index = await readIndex(ctx.teamId);
  const node = index.byKey.get(`${type}:${nodeId}`);
  if (!node || modeOf(ctx, node, index) !== "edit" || ctx.role === "viewer") {
    throw new AccountError("Nie znaleziono elementu", 404);
  }
  const root = rootNode(node, index.foldersById);
  if (!root) throw new AccountError("Nie znaleziono elementu", 404);
  const members = await membersOf(ctx.teamId);
  const known = new Map(members.map((member) => [member.id, member]));
  if (!Array.isArray(grants)) throw new AccountError("Podaj listę udziałów");
  const cleaned = [];
  const seen = new Set();
  for (const grant of grants) {
    const subjectType = grant?.subjectType === "team" ? "team" : grant?.subjectType === "user" ? "user" : "";
    if (!subjectType) throw new AccountError("Podaj, komu udostępnić");
    let mode = grant?.mode === "edit" ? "edit" : grant?.mode === "view" ? "view" : "";
    if (!mode) continue;
    if (subjectType === "team") {
      if (seen.has("team")) throw new AccountError("Cały zespół jest podany więcej niż raz");
      seen.add("team");
      cleaned.push({ subjectType: "team", subjectId: null, mode });
      continue;
    }
    const subjectId = String(grant?.subjectId || "");
    const member = known.get(subjectId);
    if (!member) throw new AccountError("Tej osoby nie ma w zespole");
    if (member.role === "owner") continue;
    if (member.role === "viewer") mode = "view";
    if (seen.has(subjectId)) throw new AccountError("Osoba jest podana więcej niż raz");
    seen.add(subjectId);
    if (cleaned.length >= 100) throw new AccountError("Za dużo udziałów");
    cleaned.push({ subjectType: "user", subjectId, mode });
  }
  await AccessGrant.deleteMany({ teamId: ctx.teamId, nodeType: root.type, nodeId: root.id });
  if (cleaned.length) {
    await AccessGrant.insertMany(cleaned.map((grant) => ({
      teamId: ctx.teamId,
      nodeType: root.type,
      nodeId: root.id,
      subjectType: grant.subjectType,
      subjectId: grant.subjectId,
      mode: grant.mode,
    })));
  }
  return { ok: true };
}

function containerId(node) {
  if (node.type === "folder") return node.parentId || "";
  return node.folderId || "";
}

export async function memberAccessRows(teamId, member) {
  const index = await libraryIndex(teamId);
  const visible = [];
  const details = new Map();
  for (const node of index.nodes) {
    const detail = accessDetail({
      role: member.role,
      userId: member.id,
      node,
      foldersById: index.foldersById,
      grantsByNodeId: index.grantsByNodeId,
    });
    if (detail.mode === "none") continue;
    visible.push(node);
    details.set(`${node.type}:${node.id}`, detail);
  }
  const folderIds = new Set(visible.filter((node) => node.type === "folder").map((node) => node.id));
  const children = new Map();
  for (const node of visible) {
    const parent = containerId(node);
    const key = parent && folderIds.has(parent) ? parent : "";
    if (!children.has(key)) children.set(key, []);
    children.get(key).push(node);
  }
  const rows = [];
  function walk(key, depth) {
    if (depth > LIBRARY_DEPTH) return;
    const list = [...(children.get(key) || [])].sort(compareNodes);
    for (const node of list) {
      const detail = details.get(`${node.type}:${node.id}`);
      rows.push({
        type: node.type,
        id: node.id,
        name: node.name,
        depth,
        mode: detail.mode,
        reason: detail.reason,
      });
      if (node.type === "folder") walk(node.id, depth + 1);
    }
  }
  walk("", 0);
  return rows;
}

export async function deleteUserGrants(teamId, userId) {
  await connectDb();
  if (!mongoose.isValidObjectId(userId)) return;
  await AccessGrant.deleteMany({ teamId, subjectType: "user", subjectId: userId });
}

export async function deleteNodeGrants(teamId, type, id) {
  await connectDb();
  if (!mongoose.isValidObjectId(id)) return;
  await AccessGrant.deleteMany({ teamId, nodeType: type, nodeId: id });
}
