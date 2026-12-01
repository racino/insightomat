import mongoose from "mongoose";
import { AccountError } from "@/lib/account/errors";
import { appUrl } from "@/lib/config";
import { parseCsvTable } from "@/lib/csv";
import { connectDb } from "@/lib/db";
import { contactToken } from "@/lib/pipe";
import { isEmail } from "@/lib/text";
import { randomToken } from "@/lib/tokens";
import { suggestEmailColumn } from "@/lib/campaign";
import { AttributeKey, Contact, Collector, Recipient, Survey } from "@/models";

export const MAX_CONTACT_FILE_BYTES = 100_000_000;
export const MAX_CONTACT_ROWS = 100_000;
export const MAX_ATTRIBUTE_COLUMNS = 60;
const MAX_ATTRIBUTE_VALUE = 500;
const MAX_ATTRIBUTE_KEY = 40;
const MAX_SEARCH_TOKENS = 250;
const MAX_TOKEN_LENGTH = 80;
const WRITE_BATCH = 1000;
const RESERVED_KEYS = new Set(["ankieta", "link", "email", "e-mail", "e mail"]);
const RECIPIENT_STATUSES = new Set(["pending", "sent", "opened", "rejected", "started", "completed", "not_completed", "unfinished"]);

export function attributeKey(header) {
  const key = String(header || "")
    .replace(/[.$]/g, "")
    .replace(/[{}]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, MAX_ATTRIBUTE_KEY)
    .trim();
  if (!key || RESERVED_KEYS.has(key.toLowerCase())) return "";
  return key;
}

export function plainAttributes(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  const source = value instanceof Map ? Object.fromEntries(value) : value;
  const next = {};
  for (const [key, cell] of Object.entries(source)) {
    const clean = attributeKey(key);
    if (!clean) continue;
    next[clean] = String(cell ?? "").slice(0, MAX_ATTRIBUTE_VALUE);
  }
  return next;
}

export function mergeAttributes(existing, incoming) {
  const next = plainAttributes(existing);
  for (const [key, cell] of Object.entries(incoming || {})) {
    const clean = attributeKey(key);
    if (!clean) continue;
    const text = String(cell ?? "").trim().slice(0, MAX_ATTRIBUTE_VALUE);
    if (!text) delete next[clean];
    else next[clean] = text;
  }
  return next;
}

function omitEmpty(attributes) {
  const next = {};
  for (const [key, cell] of Object.entries(plainAttributes(attributes))) {
    const text = String(cell ?? "").trim();
    if (text) next[key] = text;
  }
  return next;
}

export function searchTokensFor(email, attributes) {
  const tokens = new Set();
  const mail = String(email || "").trim().toLowerCase();
  if (mail) {
    tokens.add(mail.slice(0, MAX_TOKEN_LENGTH));
    const local = mail.split("@")[0];
    if (local) tokens.add(local.slice(0, MAX_TOKEN_LENGTH));
  }
  const words = [];
  for (const [key, cell] of Object.entries(plainAttributes(attributes))) {
    const text = String(cell || "").trim().toLowerCase();
    if (!text) continue;
    const short = text.slice(0, MAX_TOKEN_LENGTH);
    tokens.add(short);
    tokens.add(`${key.toLowerCase()}:${short}`);
    for (const word of text.split(/\s+/)) {
      if (word.length >= 2 && word.length <= MAX_TOKEN_LENGTH && word !== short) words.push(word);
    }
  }
  for (const word of words) {
    if (tokens.size >= MAX_SEARCH_TOKENS) break;
    tokens.add(word);
  }
  return [...tokens].slice(0, MAX_SEARCH_TOKENS);
}

export function applyAttributeText(value, attributes, { html = false } = {}) {
  if (typeof value !== "string" || !value.includes("{{")) return value;
  const source = plainAttributes(attributes);
  return value.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (match, raw) => contactToken(match, raw, source, { html }));
}

function fillList(list, attributes) {
  return (list || []).map((item) => ({ ...item, label: applyAttributeText(item?.label, attributes) }));
}

export function applyAttributesToSurvey(survey, attributes) {
  const source = plainAttributes(attributes);
  if (!Object.keys(source).length || !survey) return survey;
  const fill = (value) => applyAttributeText(value, source);
  const i18n = survey.i18n?.messages
    ? {
        ...survey.i18n,
        messages: Object.fromEntries(Object.entries(survey.i18n.messages).map(([code, dict]) => [
          code,
          Object.fromEntries(Object.entries(dict || {}).map(([key, value]) => [key, typeof value === "string" ? fill(value) : value])),
        ])),
      }
    : survey.i18n;
  return {
    ...survey,
    title: fill(survey.title),
    description: fill(survey.description),
    pages: (survey.pages || []).map((page) => ({
      ...page,
      title: fill(page.title),
      description: fill(page.description),
      questions: (page.questions || []).map((question) => ({
        ...question,
        title: fill(question.title),
        description: fill(question.description),
        options: fillList(question.options, source),
        rows: fillList(question.rows, source),
        columns: fillList(question.columns, source),
        settings: typeof question.settings?.html === "string"
          ? { ...question.settings, html: applyAttributeText(question.settings.html, source, { html: true }) }
          : question.settings,
      })),
    })),
    theme: survey.theme
      ? {
          ...survey.theme,
          buttonText: fill(survey.theme.buttonText),
          thankYouTitle: fill(survey.theme.thankYouTitle),
          thankYouText: fill(survey.theme.thankYouText),
          screenOutTitle: fill(survey.theme.screenOutTitle),
          screenOutText: fill(survey.theme.screenOutText),
        }
      : survey.theme,
    i18n,
  };
}

export async function attributesFromInvite(invite) {
  if (!invite) return {};
  if (invite.contactId) {
    const contact = await Contact.findOne({ _id: invite.contactId, teamId: invite.teamId }).select("attributes").lean();
    if (contact) return plainAttributes(contact.attributes);
  }
  return plainAttributes(invite.attributes);
}

function contactMatrix(table) {
  const matrix = (Array.isArray(table) ? table : [])
    .map((row) => (Array.isArray(row) ? row : [row]).map((cell) => String(cell ?? "").trim()));
  const filled = matrix.filter((row) => row.some((cell) => cell));
  if (filled.length < 2) throw new AccountError("Plik musi mieć nagłówki i przynajmniej jeden adres");
  if (isEmail(filled[0][0])) throw new AccountError("Pierwszy wiersz musi zawierać nazwy kolumn.");
  return filled;
}

export function inspectContactTable(table) {
  const filled = contactMatrix(table);
  const headers = filled[0];
  const data = filled.slice(1);
  if (data.length > MAX_CONTACT_ROWS) throw new AccountError("Plik może mieć najwyżej 100 000 wierszy");
  return {
    columns: headers.map((header, index) => ({ index, header: header || `Kolumna ${index + 1}` })),
    sampleRows: data.slice(0, 5),
    suggestedEmailColumn: suggestEmailColumn(headers),
    rowCount: data.length,
  };
}

export function columnMapping(value) {
  if (value == null || value === "") return null;
  let source = value;
  if (typeof value === "string") {
    try {
      source = JSON.parse(value);
    } catch {
      throw new AccountError("Mapowanie kolumn jest nieprawidłowe");
    }
  }
  const emailColumn = Number(source?.emailColumn);
  if (!Number.isInteger(emailColumn) || emailColumn < 0 || emailColumn > 200) throw new AccountError("Wskaż kolumnę e-mail");
  const attributes = [];
  for (const item of Array.isArray(source?.attributes) ? source.attributes : []) {
    const column = Number(item?.column);
    const key = attributeKey(item?.key);
    if (!Number.isInteger(column) || column < 0 || column === emailColumn || !key) continue;
    attributes.push({ column, key });
  }
  if (attributes.length > MAX_ATTRIBUTE_COLUMNS) throw new AccountError(`Plik może mieć najwyżej ${MAX_ATTRIBUTE_COLUMNS} atrybutów`);
  return { emailColumn, attributes };
}

function parseRows(table, mapping) {
  const filled = contactMatrix(table);
  const headers = filled[0];
  const mapped = mapping || null;
  const emailColumn = mapped ? mapped.emailColumn : 0;
  if (emailColumn >= headers.length) throw new AccountError("Wskaż kolumnę e-mail");
  const attributeColumns = mapped
    ? mapped.attributes.filter((item) => item.column < headers.length)
    : headers.slice(1).map((header, index) => ({ column: index + 1, key: attributeKey(header) })).filter((item) => item.key);
  const used = [...new Set(attributeColumns.map((item) => item.key))];
  if (used.length > MAX_ATTRIBUTE_COLUMNS) throw new AccountError(`Plik może mieć najwyżej ${MAX_ATTRIBUTE_COLUMNS} atrybutów`);
  const data = filled.slice(1);
  if (data.length > MAX_CONTACT_ROWS) throw new AccountError("Plik może mieć najwyżej 100 000 wierszy");
  const byEmail = new Map();
  let invalid = 0;
  for (const row of data) {
    const email = String(row[emailColumn] || "").trim().toLowerCase();
    if (!isEmail(email)) {
      invalid += 1;
      continue;
    }
    const attributes = {};
    for (const item of attributeColumns) {
      attributes[item.key] = String(row[item.column] ?? "").trim().slice(0, MAX_ATTRIBUTE_VALUE);
    }
    byEmail.set(email, attributes);
  }
  if (!byEmail.size) throw new AccountError("W pliku nie ma poprawnych adresów e-mail");
  return {
    rows: [...byEmail.entries()].map(([email, attributes]) => ({ email, attributes })),
    invalid,
    keys: used,
  };
}

function decodeBase64(contentBase64) {
  const clean = String(contentBase64 || "").replace(/\s/g, "");
  if (!clean) throw new AccountError("Brak pliku");
  const buffer = Buffer.from(clean, "base64");
  if (!buffer.length) throw new AccountError("Brak pliku");
  if (buffer.length > MAX_CONTACT_FILE_BYTES) throw new AccountError(`Plik jest za duży. Limit to ${Math.round(MAX_CONTACT_FILE_BYTES / 1_000_000)} MB.`);
  return buffer;
}

async function excelTable(buffer) {
  const loaded = await import("xlsx");
  const XLSX = loaded.read ? loaded : loaded.default;
  if (!XLSX?.read || !XLSX.utils?.sheet_to_json) throw new AccountError("Nie udało się odczytać pliku Excela");
  let workbook;
  try {
    workbook = XLSX.read(buffer, { type: "buffer", cellDates: false, dense: true });
  } catch {
    throw new AccountError("Nie udało się odczytać pliku Excela");
  }
  const sheetName = workbook.SheetNames?.[0];
  if (!sheetName) throw new AccountError("Plik Excela nie ma arkusza");
  return XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, raw: false, defval: "", blankrows: false });
}

async function readContactTable({ filename = "", contentBase64 = "", csv = "" } = {}) {
  if (String(csv || "").trim()) {
    const text = String(csv);
    if (Buffer.byteLength(text) > MAX_CONTACT_FILE_BYTES) throw new AccountError(`Plik jest za duży. Limit to ${Math.round(MAX_CONTACT_FILE_BYTES / 1_000_000)} MB.`);
    return parseCsvTable(text);
  }
  const buffer = decodeBase64(contentBase64);
  const name = String(filename || "").trim().toLowerCase();
  if (name.endsWith(".xlsx") || name.endsWith(".xls")) return excelTable(buffer);
  if (name.endsWith(".csv") || name.endsWith(".txt")) return parseCsvTable(buffer.toString("utf8"));
  throw new AccountError("Dozwolone pliki: CSV, XLS i XLSX");
}

export async function parseContactUpload({ filename = "", contentBase64 = "", csv = "", mapping = null, inspect = false } = {}) {
  const table = await readContactTable({ filename, contentBase64, csv });
  const inspection = inspectContactTable(table);
  if (inspect) return { ...inspection, rows: [], keys: [], invalid: 0 };
  const parsed = parseRows(table, columnMapping(mapping));
  return { ...parsed, ...inspection };
}

async function writeBulk(model, ops) {
  for (let index = 0; index < ops.length; index += WRITE_BATCH) {
    const chunk = ops.slice(index, index + WRITE_BATCH);
    if (!chunk.length) continue;
    await model.bulkWrite(chunk, { ordered: false });
  }
}

async function loadEmailMap(model, base, emails, fields) {
  const map = new Map();
  for (let index = 0; index < emails.length; index += WRITE_BATCH) {
    const chunk = emails.slice(index, index + WRITE_BATCH);
    if (!chunk.length) continue;
    const rows = await model.find({ ...base, email: { $in: chunk } }).select(fields).lean();
    for (const row of rows) map.set(row.email, row);
  }
  return map;
}

async function rememberAttributeKeys(teamId, keys) {
  const unique = [...new Set((keys || []).map((key) => attributeKey(key)).filter(Boolean))];
  if (!unique.length) return;
  await writeBulk(AttributeKey, unique.map((key) => ({
    updateOne: {
      filter: { teamId, key },
      update: { $setOnInsert: { teamId, key } },
      upsert: true,
    },
  })));
}

export async function listAttributeKeys(teamId) {
  await connectDb();
  const rows = await AttributeKey.find({ teamId }).sort({ key: 1 }).select("key").lean();
  return rows.map((row) => row.key);
}

export async function previewRecipients({ teamId, collectorId, parsed }) {
  await connectDb();
  const emails = parsed.rows.map((row) => row.email);
  const [contacts, recipients] = await Promise.all([
    loadEmailMap(Contact, { teamId }, emails, "email"),
    loadEmailMap(Recipient, { collectorId }, emails, "email"),
  ]);
  let existingContacts = 0;
  let alreadyOnCollector = 0;
  for (const row of parsed.rows) {
    if (contacts.has(row.email)) existingContacts += 1;
    if (recipients.has(row.email)) alreadyOnCollector += 1;
  }
  return {
    total: parsed.rows.length,
    invalid: parsed.invalid,
    newContacts: parsed.rows.length - existingContacts,
    existingContacts,
    alreadyOnCollector,
    headers: parsed.keys,
    sample: parsed.rows.slice(0, 20).map((row) => ({ email: row.email, attributes: omitEmpty(row.attributes) })),
  };
}

function contactWrite(teamId, email, attributes) {
  return {
    updateOne: {
      filter: { teamId, email },
      update: {
        $set: { attributes, searchTokens: searchTokensFor(email, attributes) },
        $setOnInsert: { teamId, email },
      },
      upsert: true,
    },
  };
}

export async function importRecipients({ teamId, surveyId, collectorId, parsed, duplicates }) {
  await connectDb();
  if (duplicates !== "skip" && duplicates !== "update") throw new AccountError("Wybierz, co zrobić z duplikatami");
  const emails = parsed.rows.map((row) => row.email);
  const [contacts, recipients] = await Promise.all([
    loadEmailMap(Contact, { teamId }, emails, "email attributes"),
    loadEmailMap(Recipient, { collectorId }, emails, "email attributes"),
  ]);
  const contactOps = [];
  const plan = [];
  let updated = 0;
  let skipped = 0;
  for (const row of parsed.rows) {
    const contact = contacts.get(row.email);
    const recipient = recipients.get(row.email);
    const known = Boolean(contact || recipient);
    let attributes;
    if (known && duplicates === "skip") {
      attributes = plainAttributes(contact?.attributes || recipient?.attributes);
      skipped += 1;
    } else if (duplicates === "update" && known) {
      attributes = mergeAttributes(contact?.attributes || recipient?.attributes, row.attributes);
      updated += 1;
    } else {
      attributes = omitEmpty(row.attributes);
    }
    const writeContact = !contact || duplicates === "update";
    if (writeContact) contactOps.push(contactWrite(teamId, row.email, attributes));
    plan.push({ email: row.email, attributes, onList: Boolean(recipient), refresh: Boolean(recipient) && duplicates === "update" });
  }
  await writeBulk(Contact, contactOps);
  const saved = await loadEmailMap(Contact, { teamId }, emails, "email");
  const recipientUpdates = [];
  const recipientInserts = [];
  let added = 0;
  for (const item of plan) {
    const contactId = saved.get(item.email)?._id || null;
    const tokens = searchTokensFor(item.email, item.attributes);
    if (item.onList) {
      if (item.refresh) {
        recipientUpdates.push({
          updateMany: {
            filter: { teamId, email: item.email },
            update: { $set: { attributes: item.attributes, searchTokens: tokens, contactId } },
          },
        });
      } else if (contactId) {
        recipientUpdates.push({
          updateMany: {
            filter: { teamId, email: item.email, contactId: null },
            update: { $set: { contactId } },
          },
        });
      }
      continue;
    }
    added += 1;
    recipientInserts.push({
      collectorId,
      surveyId,
      teamId,
      contactId,
      email: item.email,
      token: randomToken(),
      status: "pending",
      attributes: item.attributes,
      searchTokens: tokens,
      reminderCount: 0,
    });
  }
  await writeBulk(Recipient, recipientUpdates);
  for (let index = 0; index < recipientInserts.length; index += WRITE_BATCH) {
    const chunk = recipientInserts.slice(index, index + WRITE_BATCH);
    if (!chunk.length) continue;
    try {
      await Recipient.insertMany(chunk, { ordered: false });
    } catch (error) {
      const errors = error?.writeErrors || [];
      const duplicate = error?.code === 11000 || (errors.length > 0 && errors.every((item) => (item?.code || item?.err?.code) === 11000));
      if (!duplicate) throw error;
    }
  }
  await rememberAttributeKeys(teamId, parsed.keys);
  return {
    added,
    updated,
    skipped,
    invalid: parsed.invalid,
    total: parsed.rows.length,
    message: importMessage({ added, updated, skipped, invalid: parsed.invalid }),
  };
}

function importMessage({ added, updated, skipped, invalid }) {
  const parts = [`Dodano ${added}.`];
  if (updated) parts.push(`Zaktualizowano ${updated}.`);
  if (skipped) parts.push(`Pominięto ${skipped} duplikatów.`);
  if (invalid) parts.push(`Pominięto ${invalid} niepoprawnych.`);
  return parts.join(" ");
}

export async function contactsForEmails(teamId, emails) {
  await connectDb();
  const unique = [...new Set(emails.map((email) => String(email || "").trim().toLowerCase()).filter(isEmail))];
  if (!unique.length) return new Map();
  await writeBulk(Contact, unique.map((email) => ({
    updateOne: {
      filter: { teamId, email },
      update: {
        $setOnInsert: {
          teamId,
          email,
          attributes: {},
          searchTokens: searchTokensFor(email, {}),
        },
      },
      upsert: true,
    },
  })));
  return loadEmailMap(Contact, { teamId }, unique, "email attributes");
}

function escapeRegex(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function pairToken(key, value) {
  return `${String(key || "").trim().toLowerCase()}:${String(value || "").trim().toLowerCase().slice(0, MAX_TOKEN_LENGTH)}`;
}

export function recipientQuery({ collectorId, status = "", q = "", attribute = "", value = "" }) {
  const query = { collectorId };
  const picked = String(status || "").trim();
  if (picked === "not_completed") query.status = { $in: ["pending", "sent", "opened", "started"] };
  else if (picked === "unfinished") query.status = { $in: ["sent", "opened", "started"] };
  else if (picked) {
    if (!RECIPIENT_STATUSES.has(picked)) throw new AccountError("Nieprawidłowy status");
    query.status = picked;
  }
  const parts = [];
  const attributeName = String(attribute || "").trim();
  const attributeValue = String(value || "").trim();
  if (attributeName || attributeValue) {
    if (!attributeName || !attributeValue) throw new AccountError("Podaj atrybut i wartość");
    parts.push({ searchTokens: pairToken(attributeName, attributeValue) });
  }
  const term = String(q || "").trim().toLowerCase().slice(0, 200);
  if (term) {
    const ors = [{ searchTokens: term.slice(0, MAX_TOKEN_LENGTH) }];
    if (!/\s/.test(term)) ors.unshift({ email: new RegExp(`^${escapeRegex(term)}`) });
    parts.push(ors.length === 1 ? ors[0] : { $or: ors });
  }
  if (parts.length === 1) Object.assign(query, parts[0]);
  else if (parts.length > 1) query.$and = parts;
  return query;
}

function encodeCursor(email, id) {
  return Buffer.from(`${email}\n${id}`).toString("base64url");
}

function decodeCursor(cursor) {
  if (!cursor) return null;
  let text = "";
  try {
    text = Buffer.from(String(cursor), "base64url").toString("utf8");
  } catch {
    throw new AccountError("Nieprawidłowy kursor");
  }
  const split = text.indexOf("\n");
  if (split <= 0) throw new AccountError("Nieprawidłowy kursor");
  const email = text.slice(0, split);
  const id = text.slice(split + 1);
  if (!email || !mongoose.isValidObjectId(id)) throw new AccountError("Nieprawidłowy kursor");
  return { email, id };
}

function iso(value) {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}

export function presentRecipient(recipient, { slug, includeUrl }) {
  return {
    id: String(recipient._id),
    email: recipient.email,
    status: recipient.status,
    sentAt: iso(recipient.sentAt),
    openedAt: iso(recipient.openedAt),
    startedAt: iso(recipient.startedAt),
    completedAt: iso(recipient.completedAt),
    rejectReason: recipient.rejectReason || "",
    sentWaves: Array.isArray(recipient.sentWaves) ? recipient.sentWaves : [],
    lastRemindedAt: iso(recipient.lastRemindedAt),
    reminderCount: recipient.reminderCount || 0,
    attributes: plainAttributes(recipient.attributes),
    url: includeUrl && slug ? `${appUrl()}/a/${slug}?r=${recipient.token}` : "",
  };
}

export async function listRecipients({ collectorId, slug, includeUrl, status, q, attribute, value, after, limit }) {
  await connectDb();
  const size = Math.min(100, Math.max(1, Number(limit) || 50));
  const base = recipientQuery({ collectorId, status, q, attribute, value });
  const paged = { ...base };
  if (base.$and) paged.$and = [...base.$and];
  if (after) {
    const cursor = decodeCursor(after);
    const clause = { $or: [{ email: { $gt: cursor.email } }, { email: cursor.email, _id: { $gt: cursor.id } }] };
    paged.$and = [...(paged.$and || []), clause];
  }
  const fields = includeUrl
    ? "email status sentAt openedAt startedAt completedAt lastRemindedAt reminderCount attributes token rejectReason sentWaves"
    : "email status sentAt openedAt startedAt completedAt lastRemindedAt reminderCount attributes rejectReason sentWaves";
  const [rows, total, remindable] = await Promise.all([
    Recipient.find(paged).sort({ email: 1, _id: 1 }).limit(size + 1).select(fields).lean(),
    Recipient.countDocuments(base),
    Recipient.countDocuments({ collectorId, status: { $in: ["sent", "opened", "started"] } }),
  ]);
  const hasMore = rows.length > size;
  const page = hasMore ? rows.slice(0, size) : rows;
  const last = page[page.length - 1];
  return {
    items: page.map((recipient) => presentRecipient(recipient, { slug, includeUrl })),
    total,
    limit: size,
    remindable,
    nextCursor: hasMore && last ? encodeCursor(last.email, last._id) : "",
  };
}

export async function listRecipientSources({ teamId, exceptCollectorId }) {
  await connectDb();
  const collectors = await Collector.find({ teamId, type: "email" }).select("name surveyId").lean();
  const visible = collectors.filter((item) => String(item._id) !== String(exceptCollectorId || ""));
  if (!visible.length) return [];
  const surveyIds = [...new Set(visible.map((item) => String(item.surveyId)))];
  const [surveys, counts] = await Promise.all([
    Survey.find({ teamId, _id: { $in: surveyIds } }).select("title").lean(),
    Recipient.aggregate([
      { $match: { collectorId: { $in: visible.map((item) => item._id) } } },
      { $group: { _id: "$collectorId", n: { $sum: 1 } } },
    ]),
  ]);
  const titles = new Map(surveys.map((item) => [String(item._id), item.title || "Ankieta"]));
  const totals = new Map(counts.map((item) => [String(item._id), item.n]));
  return visible
    .map((item) => ({
      id: String(item._id),
      surveyId: String(item.surveyId),
      surveyTitle: titles.get(String(item.surveyId)) || "Ankieta",
      name: item.name,
      recipients: totals.get(String(item._id)) || 0,
    }))
    .filter((item) => item.recipients > 0)
    .sort((left, right) => left.surveyTitle.localeCompare(right.surveyTitle, "pl") || left.name.localeCompare(right.name, "pl"));
}

export async function copyRecipients({ teamId, surveyId, collectorId, sourceCollectorId }) {
  await connectDb();
  if (!mongoose.isValidObjectId(sourceCollectorId)) throw new AccountError("Wybierz listę odbiorców");
  const source = await Collector.findOne({ _id: sourceCollectorId, teamId, type: "email" }).select("_id").lean();
  if (!source) throw new AccountError("Nie znaleziono listy odbiorców", 404);
  if (String(source._id) === String(collectorId)) throw new AccountError("To jest ta sama lista");
  const rows = await Recipient.find({ collectorId: source._id }).select("email attributes contactId").lean();
  if (!rows.length) throw new AccountError("Wybrana lista nie ma odbiorców");
  const existing = await loadEmailMap(Recipient, { collectorId }, rows.map((row) => row.email), "email");
  const fresh = rows.filter((row) => !existing.has(row.email));
  let added = 0;
  for (let index = 0; index < fresh.length; index += WRITE_BATCH) {
    const chunk = fresh.slice(index, index + WRITE_BATCH);
    if (!chunk.length) continue;
    const docs = chunk.map((row) => {
      const attributes = plainAttributes(row.attributes);
      return {
        collectorId,
        surveyId,
        teamId,
        contactId: row.contactId || null,
        email: row.email,
        token: randomToken(),
        status: "pending",
        attributes,
        searchTokens: searchTokensFor(row.email, attributes),
        reminderCount: 0,
      };
    });
    try {
      const inserted = await Recipient.insertMany(docs, { ordered: false });
      added += inserted.length;
    } catch (error) {
      const errors = error?.writeErrors || [];
      const duplicate = error?.code === 11000 || (errors.length > 0 && errors.every((item) => (item?.code || item?.err?.code) === 11000));
      if (!duplicate) throw error;
      added += Math.max(0, docs.length - errors.length);
    }
  }
  await rememberAttributeKeys(teamId, fresh.flatMap((row) => Object.keys(plainAttributes(row.attributes))));
  return {
    added,
    skipped: rows.length - fresh.length,
    message: `Dodano ${added}.${rows.length - fresh.length ? ` Pominięto ${rows.length - fresh.length} już zapisanych.` : ""}`,
  };
}

export async function updateRecipient({ teamId, collectorId, recipientId, email, attributes }) {
  await connectDb();
  if (!mongoose.isValidObjectId(recipientId)) throw new AccountError("Nie znaleziono odbiorcy", 404);
  const recipient = await Recipient.findOne({ _id: recipientId, collectorId, teamId });
  if (!recipient) throw new AccountError("Nie znaleziono odbiorcy", 404);

  let nextEmail = recipient.email;
  if (email != null) {
    nextEmail = String(email).trim().toLowerCase();
    if (!isEmail(nextEmail)) throw new AccountError("Podaj poprawny e-mail");
    if (nextEmail !== recipient.email) {
      const clash = await Recipient.exists({ collectorId, email: nextEmail, _id: { $ne: recipient._id } });
      if (clash) throw new AccountError("Ten adres jest już na liście");
    }
  }

  if (attributes != null && (typeof attributes !== "object" || Array.isArray(attributes))) {
    throw new AccountError("Nieprawidłowe atrybuty");
  }
  const nextAttributes = attributes == null ? plainAttributes(recipient.attributes) : omitEmpty(attributes);

  if (recipient.contactId) {
    const contact = await Contact.findOne({ _id: recipient.contactId, teamId });
    if (contact) {
      if (nextEmail !== contact.email) {
        const taken = await Contact.exists({ teamId, email: nextEmail, _id: { $ne: contact._id } });
        if (taken) throw new AccountError("Ten adres jest już w kontaktach zespołu");
        contact.email = nextEmail;
      }
      contact.attributes = nextAttributes;
      contact.searchTokens = searchTokensFor(nextEmail, nextAttributes);
      await contact.save();
    }
  }

  recipient.email = nextEmail;
  recipient.attributes = nextAttributes;
  recipient.searchTokens = searchTokensFor(nextEmail, nextAttributes);
  await recipient.save();
  if (attributes != null) await rememberAttributeKeys(teamId, Object.keys(nextAttributes));
  return {
    ok: true,
    id: String(recipient._id),
    email: recipient.email,
    attributes: plainAttributes(recipient.attributes),
  };
}

export async function deleteRecipients({ teamId, collectorId, ids }) {
  await connectDb();
  const unique = [...new Set((Array.isArray(ids) ? ids : []).map((id) => String(id || "").trim()))].filter((id) => mongoose.isValidObjectId(id));
  if (!unique.length) throw new AccountError("Zaznacz odbiorców");
  if (unique.length > 500) throw new AccountError("Jednorazowo można usunąć 500 odbiorców");
  const result = await Recipient.deleteMany({ teamId, collectorId, _id: { $in: unique } });
  const removed = result.deletedCount || 0;
  if (!removed) throw new AccountError("Nie znaleziono odbiorców", 404);
  return { removed, message: removed === 1 ? "Usunięto kontakt." : `Usunięto ${removed}.` };
}
