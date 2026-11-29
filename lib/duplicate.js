import { nid, plain } from "@/lib/text";

function assign(map, id) {
  const next = nid();
  if (id != null && id !== "") map.set(id, next);
  return next;
}

function renewList(list, map) {
  return list.map((item) => ({ ...item, id: assign(map, item?.id) }));
}

function remapValue(value, map) {
  if (Array.isArray(value)) {
    return value.map((item) => (typeof item === "string" && map.has(item) ? map.get(item) : item));
  }
  if (typeof value === "string" && map.has(value)) return map.get(value);
  return value;
}

function remapCondition(node, map) {
  if (!node || typeof node !== "object") return node;
  if (node.source) {
    const sourceId = node.source.id;
    const source = sourceId != null && map.has(sourceId) ? { ...node.source, id: map.get(sourceId) } : node.source;
    return { ...node, id: nid(), source, value: remapValue(node.value, map) };
  }
  if (Array.isArray(node.clauses)) {
    const next = { ...node, clauses: node.clauses.map((clause) => remapCondition(clause, map)) };
    if (next.id) next.id = nid();
    return next;
  }
  return node;
}

function remapLogic(rule, map) {
  const targetId = rule?.targetId;
  return {
    ...rule,
    id: nid(),
    value: remapValue(rule?.value, map),
    targetId: targetId != null && map.has(targetId) ? map.get(targetId) : targetId,
  };
}

function stampQuestion(question, map) {
  const next = { ...question, id: assign(map, question?.id) };
  if (Array.isArray(question?.options)) next.options = renewList(question.options, map);
  if (Array.isArray(question?.rows)) next.rows = renewList(question.rows, map);
  if (Array.isArray(question?.columns)) next.columns = renewList(question.columns, map);
  if (Array.isArray(question?.settings?.topics)) {
    next.settings = { ...question.settings, topics: renewList(question.settings.topics, map) };
  }
  return next;
}

function finishQuestion(question, map) {
  const next = { ...question };
  if (next.displayCondition) next.displayCondition = remapCondition(next.displayCondition, map);
  if (Array.isArray(next.logic)) next.logic = next.logic.map((rule) => remapLogic(rule, map));
  return next;
}

export function duplicateQuestion(question) {
  const copy = plain(question);
  const map = new Map();
  return finishQuestion(stampQuestion(copy, map), map);
}

export function duplicatePage(page) {
  const copy = plain(page);
  const map = new Map();
  copy.id = assign(map, page?.id);
  copy.questions = (copy.questions || []).map((question) => stampQuestion(question, map));
  if (copy.displayCondition) copy.displayCondition = remapCondition(copy.displayCondition, map);
  if (Array.isArray(copy.jumps)) copy.jumps = copy.jumps.map((jump) => {
    const target = jump?.target;
    const targetId = target?.id;
    return {
      ...jump,
      id: nid(),
      when: remapCondition(jump?.when, map),
      target: target && targetId != null && map.has(targetId) ? { ...target, id: map.get(targetId) } : target,
    };
  });
  copy.questions = copy.questions.map((question) => finishQuestion(question, map));
  return copy;
}
