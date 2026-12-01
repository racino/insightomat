import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { LIBRARY_DEPTH, accessChanges, accessDetail, accessMode, moveRejection } from "./libraryAccess.js";

function folder(id, parentId, createdBy = "ala") {
  return { id, type: "folder", parentId, folderId: null, createdBy, name: id };
}

function survey(id, folderId, createdBy = "ola") {
  return { id, type: "survey", parentId: null, folderId, createdBy, name: id };
}

function grantsOf(entries) {
  const map = new Map();
  for (const [id, grants] of entries) map.set(id, grants);
  return map;
}

function mode(role, userId, node, folders, grants) {
  return accessMode({ role, userId, node, foldersById: folders, grantsByNodeId: grants });
}

describe("prawa biblioteki", () => {
  it("na wierzchu widzi właściciel i autor, a nie reszta zespołu", () => {
    const item = survey("s1", null, "ola");
    const folders = new Map();
    const grants = grantsOf([]);
    assert.equal(mode("editor", "ola", item, folders, grants), "edit");
    assert.equal(mode("editor", "bartek", item, folders, grants), "none");
    assert.equal(mode("owner", "bartek", item, folders, grants), "edit");
    assert.equal(mode("viewer", "ola", item, folders, grants), "view");
  });

  it("udział podglądu i edycji nie poszerza obserwatora", () => {
    const item = survey("s1", null, "ola");
    const grants = grantsOf([
      ["s1", [
        { subjectType: "user", subjectId: "bartek", mode: "view" },
        { subjectType: "user", subjectId: "celina", mode: "edit" },
        { subjectType: "user", subjectId: "darek", mode: "edit" },
      ]],
    ]);
    assert.equal(mode("editor", "bartek", item, new Map(), grants), "view");
    assert.equal(mode("editor", "celina", item, new Map(), grants), "edit");
    assert.equal(mode("viewer", "darek", item, new Map(), grants), "view");
  });

  it("udział całego zespołu obejmuje członków i zostawia sufit roli", () => {
    const item = survey("s1", null, "ola");
    const grants = grantsOf([["s1", [{ subjectType: "team", subjectId: "", mode: "edit" }]]]);
    assert.equal(mode("editor", "bartek", item, new Map(), grants), "edit");
    assert.equal(mode("viewer", "bartek", item, new Map(), grants), "view");
    assert.equal(mode("editor", "ola", item, new Map(), grants), "edit");
  });

  it("w folderze milczą udziały elementu, a działa folder na wierzchu", () => {
    const root = folder("a", null, "ala");
    const nested = folder("b", "a", "basia");
    const item = survey("s1", "b", "ola");
    const folders = new Map([["a", root], ["b", nested]]);
    const grants = grantsOf([
      ["a", [{ subjectType: "user", subjectId: "bartek", mode: "edit" }]],
      ["b", [{ subjectType: "user", subjectId: "celina", mode: "edit" }]],
      ["s1", [{ subjectType: "user", subjectId: "darek", mode: "view" }]],
    ]);
    assert.equal(mode("editor", "bartek", item, folders, grants), "edit");
    assert.equal(mode("editor", "celina", item, folders, grants), "none");
    assert.equal(mode("editor", "darek", item, folders, grants), "none");
    assert.equal(mode("editor", "ola", item, folders, grants), "none");
    assert.equal(mode("editor", "ala", item, folders, grants), "edit");
    assert.equal(mode("editor", "basia", item, folders, grants), "none");
  });

  it("po wyniesieniu na wierzch wracają własne udziały", () => {
    const item = survey("s1", null, "ola");
    const grants = grantsOf([["s1", [{ subjectType: "user", subjectId: "darek", mode: "view" }]]]);
    assert.equal(mode("editor", "darek", item, new Map(), grants), "view");
    assert.equal(mode("editor", "ola", item, new Map(), grants), "edit");
  });

  it("przeniesienie do folderu odbiera autora i daje osoby z folderu", () => {
    const root = folder("a", null, "ala");
    const before = survey("s1", null, "ola");
    const after = survey("s1", "a", "ola");
    const folders = new Map([["a", root]]);
    const grants = grantsOf([
      ["s1", [{ subjectType: "user", subjectId: "darek", mode: "view" }]],
      ["a", [{ subjectType: "user", subjectId: "bartek", mode: "edit" }]],
    ]);
    const diff = accessChanges({
      members: [
        { id: "ola", name: "Ola", role: "editor" },
        { id: "darek", name: "Darek", role: "editor" },
        { id: "bartek", name: "Bartek", role: "editor" },
        { id: "ala", name: "Ala", role: "editor" },
      ],
      nodeBefore: before,
      nodeAfter: after,
      foldersBefore: folders,
      foldersAfter: folders,
      grantsByNodeId: grants,
    });
    assert.deepEqual(diff.lost.map((person) => person.id), ["ola", "darek"]);
    assert.deepEqual(diff.gained.map((person) => person.id), ["bartek", "ala"]);
    assert.deepEqual(diff.changed, []);
  });

  it("podaje powód trybu", () => {
    const item = survey("s1", null, "ola");
    const folders = new Map();
    const detail = (role, userId, grants) => accessDetail({ role, userId, node: item, foldersById: folders, grantsByNodeId: grants });
    assert.deepEqual(detail("owner", "bartek", grantsOf([])), { mode: "edit", reason: "owner" });
    assert.deepEqual(detail("editor", "ola", grantsOf([])), { mode: "edit", reason: "author" });
    assert.deepEqual(detail("viewer", "ola", grantsOf([])), { mode: "view", reason: "viewer" });
    assert.deepEqual(detail("editor", "bartek", grantsOf([])), { mode: "none", reason: "" });
    const personal = grantsOf([["s1", [{ subjectType: "user", subjectId: "bartek", mode: "view" }]]]);
    assert.deepEqual(detail("editor", "bartek", personal), { mode: "view", reason: "user" });
    const team = grantsOf([["s1", [{ subjectType: "team", subjectId: "", mode: "edit" }]]]);
    assert.deepEqual(detail("editor", "bartek", team), { mode: "edit", reason: "team" });
    assert.deepEqual(detail("viewer", "bartek", team), { mode: "view", reason: "viewer" });
    assert.deepEqual(detail("editor", "ola", team), { mode: "edit", reason: "author" });
  });

  it("nie pozwala włożyć folderu w siebie ani przekroczyć głębokości", () => {
    const folders = new Map();
    let parent = null;
    for (let index = 0; index < LIBRARY_DEPTH; index += 1) {
      const id = `f${index}`;
      folders.set(id, folder(id, parent));
      parent = id;
    }
    const top = folders.get("f0");
    assert.equal(moveRejection({ node: top, destinationId: "f1", foldersById: folders }), "Nie można przenieść folderu do niego samego ani do jego podfolderu.");
    const extra = folder("nowy", null);
    assert.equal(moveRejection({ node: extra, destinationId: `f${LIBRARY_DEPTH - 1}`, foldersById: folders }), "Folder jest zbyt głęboko.");
    assert.equal(moveRejection({ node: survey("s1", null), destinationId: "f0", foldersById: folders }), "");
  });
});
