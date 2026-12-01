export const LIBRARY_DEPTH = 40;

export function parentOf(node) {
  if (!node) return null;
  if (node.type === "folder") return node.parentId || null;
  return node.folderId || null;
}

export function aclRootId(node, foldersById) {
  if (!node) return null;
  let current = node;
  const seen = new Set();
  for (let depth = 0; depth <= LIBRARY_DEPTH; depth += 1) {
    const parentId = parentOf(current);
    if (!parentId) return current.id;
    if (seen.has(current.id)) return null;
    seen.add(current.id);
    const parent = foldersById.get(String(parentId));
    if (!parent) return null;
    current = parent;
  }
  return null;
}

export function rootNode(node, foldersById) {
  const id = aclRootId(node, foldersById);
  if (!id) return null;
  if (id === node.id) return node;
  return foldersById.get(String(id)) || null;
}

function grantHits(grants, userId) {
  const hit = { personalEdit: false, personalView: false, teamEdit: false, teamView: false };
  for (const grant of grants) {
    const personal = grant.subjectType === "user" && String(grant.subjectId || "") === String(userId);
    const team = grant.subjectType === "team";
    if (grant.mode === "edit") {
      if (personal) hit.personalEdit = true;
      if (team) hit.teamEdit = true;
    } else if (grant.mode === "view") {
      if (personal) hit.personalView = true;
      if (team) hit.teamView = true;
    }
  }
  return hit;
}

export function accessDetail({ role, userId, node, foldersById, grantsByNodeId }) {
  if (!node) return { mode: "none", reason: "" };
  if (role === "owner") return { mode: "edit", reason: "owner" };
  const root = rootNode(node, foldersById);
  if (!root) return { mode: "none", reason: "" };
  const author = Boolean(root.createdBy && String(root.createdBy) === String(userId));
  const grants = grantsByNodeId.get(String(root.id)) || [];
  let mode = "none";
  if (author) mode = "edit";
  for (const grant of grants) {
    const team = grant.subjectType === "team";
    const user = grant.subjectType === "user" && String(grant.subjectId || "") === String(userId);
    if (!team && !user) continue;
    if (grant.mode === "edit") mode = "edit";
    else if (grant.mode === "view" && mode === "none") mode = "view";
  }
  if (mode === "none") return { mode: "none", reason: "" };
  if (role === "viewer" && mode === "edit") return { mode: "view", reason: "viewer" };
  const hit = grantHits(grants, userId);
  if (mode === "edit") {
    if (author) return { mode, reason: "author" };
    if (hit.personalEdit) return { mode, reason: "user" };
    if (hit.teamEdit) return { mode, reason: "team" };
  }
  if (hit.personalView) return { mode: "view", reason: "user" };
  if (hit.teamView) return { mode: "view", reason: "team" };
  return { mode, reason: "" };
}

export function accessMode(input) {
  return accessDetail(input).mode;
}

export function subtreeDepth(folderId, foldersById, seen = new Set()) {
  const id = String(folderId || "");
  if (!id) return 1;
  if (seen.has(id)) return LIBRARY_DEPTH + 1;
  seen.add(id);
  let max = 1;
  for (const folder of foldersById.values()) {
    if (String(folder.parentId || "") !== id) continue;
    max = Math.max(max, 1 + subtreeDepth(folder.id, foldersById, seen));
  }
  seen.delete(id);
  return max;
}

function chainDepth(destinationId, foldersById, movingId) {
  const seen = new Set();
  let current = foldersById.get(String(destinationId));
  let depth = 0;
  while (current) {
    depth += 1;
    if (seen.has(current.id)) return { error: "Folder tworzy pętlę." };
    seen.add(current.id);
    if (movingId && current.id === movingId) return { error: "Nie można przenieść folderu do niego samego ani do jego podfolderu." };
    if (depth > LIBRARY_DEPTH) return { error: "Folder jest zbyt głęboko." };
    const parentId = current.parentId || null;
    if (!parentId) return { depth };
    const parent = foldersById.get(String(parentId));
    if (!parent) return { error: "Nie znaleziono folderu." };
    current = parent;
  }
  return { error: "Nie znaleziono folderu." };
}

export function moveRejection({ node, destinationId, foldersById }) {
  if (!node) return "Nie znaleziono elementu.";
  const extra = node.type === "folder" ? subtreeDepth(node.id, foldersById) : 1;
  if (!destinationId) {
    if (extra > LIBRARY_DEPTH) return "Folder jest zbyt głęboko.";
    return "";
  }
  const chain = chainDepth(destinationId, foldersById, node.type === "folder" ? node.id : "");
  if (chain.error) return chain.error;
  if (chain.depth + extra > LIBRARY_DEPTH) return "Folder jest zbyt głęboko.";
  return "";
}

export function accessChanges({ members, nodeBefore, nodeAfter, foldersBefore, foldersAfter, grantsByNodeId }) {
  const lost = [];
  const gained = [];
  const changed = [];
  for (const member of members) {
    const before = accessMode({
      role: member.role,
      userId: member.id,
      node: nodeBefore,
      foldersById: foldersBefore,
      grantsByNodeId,
    });
    const after = accessMode({
      role: member.role,
      userId: member.id,
      node: nodeAfter,
      foldersById: foldersAfter,
      grantsByNodeId,
    });
    if (before === after) continue;
    const person = { id: member.id, name: member.name || "", before, after };
    if (before !== "none" && after === "none") lost.push(person);
    else if (before === "none" && after !== "none") gained.push(person);
    else changed.push(person);
  }
  return { lost, gained, changed };
}
