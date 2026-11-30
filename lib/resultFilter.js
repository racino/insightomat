import { isContentBlock } from "@/lib/labels";
import { maxDiffDesign } from "@/lib/maxdiff";
import { questionsInOrder } from "@/lib/questionOrder";
import { sourceOperators } from "@/lib/rules";

export const CLAUSE_LIMIT = 12;

const CLAUSE_JSON_LIMIT = 8000;
const TEXT_LIMIT = 200;
const OPTION_LIMIT = 50;
const DAY = /^\d{4}-\d{2}-\d{2}$/;
const OBJECT_ID = /^[a-f0-9]{24}$/i;
const SAFE_ID = /^[A-Za-z0-9_-]{1,80}$/;
const OPERATORS = new Set(["in", "not_in", "answered", "not_answered", "eq", "neq", "lt", "lte", "gt", "gte", "between", "contains"]);
const MEDIA_KEY = "^insightomat/media/[a-f0-9]{24}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(webm|mp4|m4a)$";
const FILE_KEY = "^insightomat/files/[a-f0-9]{24}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}(?:\\.[a-z0-9]{1,12})?$";
const NEVER = { $expr: { $eq: [true, false] } };

export function resultOperators(type) {
  if (type === "branch") {
    return [
      { id: "in", value: "options" },
      { id: "not_in", value: "options" },
      { id: "answered", value: "none" },
      { id: "not_answered", value: "none" },
    ];
  }
  return sourceOperators(type);
}

function read(source, key) {
  if (!source) return "";
  if (typeof source.get === "function") {
    const value = source.get(key);
    return typeof value === "string" ? value : "";
  }
  const value = source[key];
  if (typeof value === "string") return value;
  if (Array.isArray(value) && typeof value[0] === "string") return value[0];
  return "";
}

function structuralClause(item) {
  if (!item || typeof item !== "object" || Array.isArray(item)) return null;
  const source = item.source && typeof item.source === "object" ? item.source : {};
  if (source.type && source.type !== "question") return null;
  const id = String(source.id || item.questionId || "").trim().slice(0, 80);
  const operator = String(item.operator || "");
  if (!id || !OPERATORS.has(operator)) return null;
  return { source: { type: "question", id }, operator, value: item.value ?? "" };
}

export function parseClauses(raw) {
  if (raw == null || raw === "") return { clauses: [], dropped: 0 };
  let list = raw;
  if (typeof raw === "string") {
    const text = raw.trim();
    if (!text) return { clauses: [], dropped: 0 };
    if (text.length > CLAUSE_JSON_LIMIT) return { clauses: [], dropped: 1 };
    try {
      list = JSON.parse(text);
    } catch {
      return { clauses: [], dropped: 1 };
    }
  }
  if (!Array.isArray(list)) return { clauses: [], dropped: 1 };
  const clauses = [];
  let dropped = 0;
  for (const item of list) {
    if (clauses.length >= CLAUSE_LIMIT) {
      dropped += 1;
      continue;
    }
    const clause = structuralClause(item);
    if (!clause) {
      dropped += 1;
      continue;
    }
    clauses.push(clause);
  }
  return { clauses, dropped };
}

function questionsById(survey) {
  const map = new Map();
  const list = Array.isArray(survey) ? survey : questionsInOrder(survey).map((entry) => entry.question);
  for (const question of list) {
    if (!question?.id || isContentBlock(question.type)) continue;
    map.set(String(question.id), question);
  }
  return map;
}

function optionIds(question) {
  return new Set((question?.options || []).map((option) => String(option?.id || "")).filter(Boolean));
}

function bindOne(question, clause) {
  const spec = resultOperators(question.type).find((item) => item.id === clause.operator);
  if (!spec) return null;
  if (spec.value === "none") return { ...clause, value: "" };
  if (spec.value === "options") {
    const allowed = optionIds(question);
    const ids = [];
    const seen = new Set();
    const source = Array.isArray(clause.value) ? clause.value : clause.value == null || clause.value === "" ? [] : [clause.value];
    for (const item of source) {
      const id = String(item ?? "").trim();
      if (!id || !allowed.has(id) || seen.has(id)) continue;
      seen.add(id);
      ids.push(id);
      if (ids.length >= OPTION_LIMIT) break;
    }
    if (!ids.length) return null;
    return { ...clause, value: ids };
  }
  if (spec.value === "number") {
    const number = typeof clause.value === "number" ? clause.value : Number(String(clause.value ?? "").trim());
    if (!Number.isFinite(number)) return null;
    return { ...clause, value: number };
  }
  if (spec.value === "between") {
    const bounds = Array.isArray(clause.value) ? clause.value : [];
    const min = typeof bounds[0] === "number" ? bounds[0] : Number(String(bounds[0] ?? "").trim());
    const max = typeof bounds[1] === "number" ? bounds[1] : Number(String(bounds[1] ?? "").trim());
    if (!Number.isFinite(min) || !Number.isFinite(max) || min > max) return null;
    return { ...clause, value: [min, max] };
  }
  if (spec.value === "date") {
    const text = String(clause.value ?? "").trim().slice(0, 10);
    if (!DAY.test(text)) return null;
    return { ...clause, value: text };
  }
  if (spec.value === "text") {
    const text = String(clause.value ?? "").trim().slice(0, TEXT_LIMIT);
    if (!text) return null;
    return { ...clause, value: text };
  }
  return null;
}

export function bindClauses(survey, clauses) {
  const questions = questionsById(survey);
  const accepted = [];
  let dropped = 0;
  for (const item of Array.isArray(clauses) ? clauses : []) {
    const clause = structuralClause(item);
    const question = clause ? questions.get(clause.source.id) : null;
    const bound = clause && question ? bindOne(question, clause) : null;
    if (!bound) dropped += 1;
    else accepted.push(bound);
  }
  return { clauses: accepted, dropped };
}

export function readFilters(source) {
  const parsed = parseClauses(read(source, "clauses"));
  return {
    collector: read(source, "collector"),
    from: read(source, "from"),
    to: read(source, "to"),
    op: read(source, "op") === "or" ? "or" : "and",
    clauses: parsed.clauses,
    dropped: parsed.dropped,
    saved: read(source, "saved"),
  };
}

export function writeFilters(filters = {}, extra = {}) {
  const query = new URLSearchParams();
  if (filters.collector) query.set("collector", String(filters.collector));
  if (filters.from) query.set("from", String(filters.from));
  if (filters.to) query.set("to", String(filters.to));
  if (filters.clauses?.length) {
    query.set("clauses", JSON.stringify(filters.clauses));
    if (filters.op === "or") query.set("op", "or");
  }
  if (filters.saved && OBJECT_ID.test(filters.saved)) query.set("saved", filters.saved);
  if (extra.page > 1) query.set("page", String(extra.page));
  return query;
}

export function withQuery(path, filters, extra) {
  const suffix = writeFilters(filters, extra).toString();
  return suffix ? `${path}?${suffix}` : path;
}

export function hasCriteria(filters) {
  return Boolean(filters?.collector || filters?.from || filters?.to || filters?.clauses?.length);
}

export function cleanCriteria(survey, input = {}) {
  const collector = String(input.collector || "").trim();
  const from = String(input.from || "").trim();
  const to = String(input.to || "").trim();
  if (collector && !OBJECT_ID.test(collector)) return { error: "Wybierz zbieranie" };
  if ((from && !DAY.test(from)) || (to && !DAY.test(to))) return { error: "Podaj datę w formacie RRRR-MM-DD" };
  if (from && to && from > to) return { error: "Data od jest późniejsza niż data do" };
  const parsed = parseClauses(input.clauses);
  if (parsed.dropped) return { error: "Warunek nie pasuje do pytań ankiety" };
  const bound = bindClauses(survey, parsed.clauses);
  if (bound.dropped) return { error: "Warunek nie pasuje do pytań ankiety" };
  const op = input.op === "or" && bound.clauses.length ? "or" : "and";
  if (!collector && !from && !to && !bound.clauses.length) return { error: "Podaj kryteria filtra" };
  return { criteria: { collector, from, to, op, clauses: bound.clauses } };
}

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function elem(questionId, fields) {
  return { answers: { $elemMatch: { questionId: String(questionId), ...fields } } };
}

function respondentText(questionId) {
  return {
    $let: {
      vars: {
        answer: {
          $first: {
            $filter: {
              input: { $ifNull: ["$answers", []] },
              as: "item",
              cond: { $eq: ["$$item.questionId", questionId] },
            },
          },
        },
      },
      in: {
        $let: {
          vars: { raw: "$$answer.value" },
          in: {
            $cond: [
              { $eq: [{ $type: "$$raw" }, "string"] },
              { $toLower: { $trim: { input: "$$raw" } } },
              {
                $toLower: {
                  $reduce: {
                    input: {
                      $filter: {
                        input: { $ifNull: ["$$raw.turns", []] },
                        as: "turn",
                        cond: {
                          $and: [
                            { $eq: ["$$turn.role", "respondent"] },
                            { $gt: [{ $strLenCP: { $trim: { input: { $ifNull: ["$$turn.text", ""] } } } }, 0] },
                          ],
                        },
                      },
                    },
                    initialValue: "",
                    in: {
                      $cond: [
                        { $eq: ["$$value", ""] },
                        { $trim: { input: { $ifNull: ["$$this.text", ""] } } },
                        { $concat: ["$$value", "\n", { $trim: { input: { $ifNull: ["$$this.text", ""] } } }] },
                      ],
                    },
                  },
                },
              },
            ],
          },
        },
      },
    },
  };
}

function matrixFilled(question) {
  const questionId = String(question.id);
  const rows = (question.rows || []).map((row) => String(row?.id || "")).filter(Boolean);
  if (rows.every((id) => SAFE_ID.test(id))) {
    const match = { questionId, value: { $type: "object" } };
    for (const rowId of rows) match[`value.${rowId}`] = { $exists: true, $nin: [null, ""] };
    return { answers: { $elemMatch: match } };
  }
  return {
    $expr: {
      $let: {
        vars: {
          answer: {
            $first: {
              $filter: {
                input: { $ifNull: ["$answers", []] },
                as: "item",
                cond: { $eq: ["$$item.questionId", questionId] },
              },
            },
          },
        },
        in: {
          $and: [
            { $eq: [{ $type: "$$answer.value" }, "object"] },
            ...rows.map((rowId) => ({
              $not: {
                $in: [{ $ifNull: [{ $getField: { field: rowId, input: "$$answer.value" } }, ""] }, [null, ""]],
              },
            })),
          ],
        },
      },
    },
  };
}

function maxDiffFilled(question) {
  const { sets } = maxDiffDesign(question);
  if (!sets.length) return NEVER;
  const questionId = String(question.id);
  const match = { questionId, value: { $size: sets.length } };
  sets.forEach((set, index) => {
    const ids = set.map((id) => String(id));
    match[`value.${index}.best`] = { $in: ids };
    match[`value.${index}.worst`] = { $in: ids };
  });
  return {
    $and: [
      { answers: { $elemMatch: match } },
      {
        $expr: {
          $let: {
            vars: {
              picked: {
                $let: {
                  vars: {
                    answer: {
                      $first: {
                        $filter: {
                          input: { $ifNull: ["$answers", []] },
                          as: "item",
                          cond: { $eq: ["$$item.questionId", questionId] },
                        },
                      },
                    },
                  },
                  in: { $ifNull: ["$$answer.value", []] },
                },
              },
            },
            in: {
              $allElementsTrue: sets.map((_, index) => ({
                $ne: [
                  { $getField: { field: "best", input: { $ifNull: [{ $arrayElemAt: ["$$picked", index] }, {}] } } },
                  { $getField: { field: "worst", input: { $ifNull: [{ $arrayElemAt: ["$$picked", index] }, {}] } } },
                ],
              })),
            },
          },
        },
      },
    ],
  };
}

function filledQuery(question) {
  const questionId = String(question.id);
  const type = question.type;
  if (["single", "dropdown", "branch", "short_text", "long_text", "email", "date"].includes(type)) {
    return elem(questionId, { value: { $type: "string", $regex: "\\S" } });
  }
  if (type === "probe") {
    return elem(questionId, {
      $or: [
        { value: { $type: "string", $regex: "\\S" } },
        { "value.turns": { $elemMatch: { role: "respondent", text: { $regex: "\\S" } } } },
      ],
    });
  }
  if (["rating", "nps", "number"].includes(type)) return elem(questionId, { value: { $type: "number" } });
  if (type === "multi") return elem(questionId, { "value.0": { $exists: true } });
  if (type === "ranking") {
    const ids = (question.options || []).map((option) => String(option?.id || "")).filter(Boolean);
    if (!ids.length) return elem(questionId, { value: { $size: 0 } });
    return elem(questionId, { value: { $all: ids, $size: ids.length } });
  }
  if (type === "matrix") return matrixFilled(question);
  if (type === "maxdiff") return maxDiffFilled(question);
  if (type === "audio" || type === "video") {
    return elem(questionId, { "value.key": { $regex: MEDIA_KEY, $options: "i" } });
  }
  if (type === "file") {
    return elem(questionId, { value: { $elemMatch: { key: { $regex: FILE_KEY, $options: "i" } } } });
  }
  return NEVER;
}

function choiceIn(question, ids) {
  return elem(question.id, { value: { $in: ids } });
}

function numberQuery(questionId, operator, value) {
  if (operator === "eq") return elem(questionId, { value });
  if (operator === "neq") return elem(questionId, { value: { $type: "number", $ne: value } });
  if (operator === "between") return elem(questionId, { value: { $type: "number", $gte: value[0], $lte: value[1] } });
  return elem(questionId, { value: { $type: "number", [`$${operator}`]: value } });
}

function dateQuery(questionId, operator, value) {
  if (operator === "eq") return elem(questionId, { value });
  return elem(questionId, { value: { $regex: "^\\d{4}-\\d{2}-\\d{2}", [`$${operator}`]: value } });
}

function textQuery(questionId, operator, value) {
  const pattern = operator === "eq" ? `^\\s*${escapeRegex(value)}\\s*$` : escapeRegex(value);
  return elem(questionId, { value: { $regex: pattern, $options: "i" } });
}

function probeQuery(questionId, operator, value) {
  const text = respondentText(String(questionId));
  const lowered = String(value).toLowerCase();
  if (operator === "eq") return { $expr: { $eq: [text, lowered] } };
  return { $expr: { $gte: [{ $indexOfCP: [text, lowered] }, 0] } };
}

function clauseMongo(question, clause) {
  if (!question) return NEVER;
  if (clause.operator === "answered") return filledQuery(question);
  if (clause.operator === "not_answered") return { $nor: [filledQuery(question)] };
  if (clause.operator === "in") return choiceIn(question, clause.value);
  if (clause.operator === "not_in") return { $nor: [choiceIn(question, clause.value)] };
  if (question.type === "probe" && (clause.operator === "eq" || clause.operator === "contains")) {
    return probeQuery(question.id, clause.operator, clause.value);
  }
  if (["short_text", "long_text", "email"].includes(question.type)) return textQuery(question.id, clause.operator, clause.value);
  if (["rating", "nps", "number"].includes(question.type)) return numberQuery(question.id, clause.operator, clause.value);
  if (question.type === "date") return dateQuery(question.id, clause.operator, clause.value);
  return NEVER;
}

export function responseQuestionQuery(survey, filters = {}) {
  const { clauses } = bindClauses(survey, filters.clauses);
  if (!clauses.length) return null;
  const questions = questionsById(survey);
  const parts = clauses.map((clause) => clauseMongo(questions.get(clause.source.id), clause));
  if (parts.length === 1) return parts[0];
  return { [filters.op === "or" ? "$or" : "$and"]: parts };
}

export function applyQuestionFilter(query, survey, filters = {}) {
  const question = responseQuestionQuery(survey, filters);
  if (!question) return query;
  return { ...query, $and: [...(query.$and || []), question] };
}
