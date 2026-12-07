import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { ACCOUNT_OPERATIONS, AUTH_LABELS, GROUP_TEXT, RESPONDENT_OPERATIONS } from "./account/catalog.js";
import { dictionaryFor } from "./locale/index.js";

const ROOTS = ["app", "components", "lib"];
const SKIP_DIR = join("lib", "locale");

function filesIn(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (path === SKIP_DIR || path.startsWith(`${SKIP_DIR}/`)) continue;
    const stat = statSync(path);
    if (stat.isDirectory()) {
      if (name === "node_modules" || name === ".next") continue;
      filesIn(path, out);
    } else if (/\.(js|jsx|mjs)$/.test(name)) out.push(path);
  }
  return out;
}

function unescapeLiteral(value) {
  return value.replace(/\\n/g, "\n").replace(/\\r/g, "\r").replace(/\\t/g, "\t").replace(/\\(["'`\\])/g, "$1");
}

function calledKeys(source) {
  const keys = [];
  const patterns = [
    /\bt\(\s*(["'`])((?:\\.|(?!\1)[\s\S])*?)\1/g,
    /\btranslate\(\s*[^,]+,\s*(["'`])((?:\\.|(?!\1)[\s\S])*?)\1/g,
    /\bpresentMessage\(\s*[^,]+,\s*(["'`])((?:\\.|(?!\1)[\s\S])*?)\1/g,
  ];
  for (const pattern of patterns) {
    for (const match of source.matchAll(pattern)) keys.push(unescapeLiteral(match[2]));
  }
  return keys;
}

const sources = ROOTS.flatMap((dir) => filesIn(dir));
const blob = sources.map((path) => readFileSync(path, "utf8")).join("\n");
const dictionary = dictionaryFor("pl");

describe("słownik polski", () => {
  it("ma tłumaczenie każdego wywołania t() i translate()", () => {
    const missing = new Set();
    for (const path of sources) {
      for (const key of calledKeys(readFileSync(path, "utf8"))) {
        if (!key || key.includes("${") || /^chrome\.[a-z0-9_.]+$/.test(key)) continue;
        if (!Object.prototype.hasOwnProperty.call(dictionary, key)) missing.add(key);
      }
    }
    assert.deepEqual([...missing].sort(), []);
  });

  it("nie trzyma kluczy, których kod nie używa", () => {
    const used = new Set();
    for (const operation of [...ACCOUNT_OPERATIONS, ...RESPONDENT_OPERATIONS]) {
      for (const value of [operation.summary, operation.note, operation.group]) {
        if (typeof value === "string") used.add(value);
      }
      for (const spec of Object.values(operation.args || {})) {
        if (typeof spec?.description === "string") used.add(spec.description);
      }
    }
    for (const value of [...Object.values(AUTH_LABELS), ...Object.values(GROUP_TEXT)]) {
      if (typeof value === "string") used.add(value);
    }
    const unused = [];
    for (const key of Object.keys(dictionary)) {
      if (used.has(key)) continue;
      const quoted = JSON.stringify(key);
      const single = `'${key.replace(/\\/g, "\\\\").replace(/'/g, "\\'")}'`;
      if (!blob.includes(quoted) && !blob.includes(single) && !blob.includes(`\`${key}\``)) unused.push(key);
    }
    assert.deepEqual(unused.sort(), []);
  });
});
