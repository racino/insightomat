import mongoose from "mongoose";
import { AccountError } from "@/lib/account/errors";
import { appUrl } from "@/lib/config";
import { parseCsvTable } from "@/lib/csv";
import { connectDb } from "@/lib/db";
import { escapeHtml, isEmail } from "@/lib/text";
import { randomToken } from "@/lib/tokens";
import { AttributeKey, Contact, Recipient } from "@/models";

export const MAX_CONTACT_FILE_BYTES = 100_000_000;
export const MAX_CONTACT_ROWS = 100_000;
export const MAX_ATTRIBUTE_COLUMNS = 60;
const MAX_ATTRIBUTE_VALUE = 500;
const MAX_ATTRIBUTE_KEY = 40;
const MAX_SEARCH_TOKENS = 250;
const MAX_TOKEN_LENGTH = 80;
const WRITE_BATCH = 1000;
const RESERVED_KEYS = new Set(["ankieta", "link", "email", "e-mail", "e mail"]);
const RECIPIENT_STATUSES = new Set(["pending", "sent", "opened", "completed", "not_completed"]);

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
  return value.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (_, raw) => {
    const key = String(raw || "").trim();
    if (!Object.prototype.hasOwnProperty.call(source, key)) return "";
    const text = String(source[key] ?? "");
    return html ? escapeHtml(text) : text;
  });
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

function parseRows(table) {
  const matrix = (Array.isArray(table) ? table : [])
    .map((row) => (Array.isArray(row) ? row : [row]).map((cell) => String(cell ?? "").trim()));
  const filled = matrix.filter((row) => row.some((cell) => cell));
  if (filled.length < 2) throw new AccountError("Plik musi mieć nagłówki i przynajmniej jeden adres");
  if (isEmail(filled[0][0])) throw new AccountError("Pierwszy wiersz musi zawierać nazwy kolumn. Pierwsza kolumna to e-mail.");
  const keys = [];
  for (let index = 1; index < filled[0].length; index += 1) keys.push(attributeKey(filled[0][index]));
  const used = [...new Set(keys.filter(Boolean))];
  if (used.length > MAX_ATTRIBUTE_COLUMNS) throw new AccountError(`Plik może mieć najwyżej ${MAX_ATTRIBUTE_COLUMNS} atrybutów`);
  const data = filled.slice(1);
  if (data.length > MAX_CONTACT_ROWS) throw new AccountError("Plik może mieć najwyżej 100 000 wierszy");
  const byEmail = new Map();
  let invalid = 0;
  for (const row of data) {
    const email = String(row[0] || "").trim().toLowerCase();
    if (!isEmail(email)) {
      invalid += 1;
      continue;
    }
    const attributes = {};
    for (let index = 0; index < keys.length; index += 1) {
      const key = keys[index];
      if (!key || index + 1 >= row.length) continue;
      attributes[key] = String(row[index + 1] ?? "").trim().slice(0, MAX_ATTRIBUTE_VALUE);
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

async function parseExcel(buffer) {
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
  const rows = XLSX.utils.sheet_to_json(workbook.Sheets[sheetName], { header: 1, raw: false, defval: "", blankrows: false });
  return parseRows(rows);
}

export async function parseContactUpload({ filename = "", contentBase64 = "", csv = "" } = {}) {
  if (String(csv || "").trim()) {
    const text = String(csv);
    if (Buffer.byteLength(text) > MAX_CONTACT_FILE_BYTES) throw new AccountError(`Plik jest za duży. Limit to ${Math.round(MAX_CONTACT_FILE_BYTES / 1_000_000)} MB.`);
    return parseRows(parseCsvTable(text));
  }
  const buffer = decodeBase64(contentBase64);
  const name = String(filename || "").trim().toLowerCase();
  if (name.endsWith(".xlsx") || name.endsWith(".xls")) return parseExcel(buffer);
  if (name.endsWith(".csv") || name.endsWith(".txt")) return parseRows(parseCsvTable(buffer.toString("utf8")));
  throw new AccountError("Dozwolone pliki: CSV, XLS i XLSX");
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
  if (picked === "not_completed") query.status = { $in: ["pending", "sent", "opened"] };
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
    completedAt: iso(recipient.completedAt),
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
    ? "email status sentAt openedAt completedAt lastRemindedAt reminderCount attributes token"
    : "email status sentAt openedAt completedAt lastRemindedAt reminderCount attributes";
  const [rows, total, remindable] = await Promise.all([
    Recipient.find(paged).sort({ email: 1, _id: 1 }).limit(size + 1).select(fields).lean(),
    Recipient.countDocuments(base),
    Recipient.countDocuments({ collectorId, status: { $in: ["sent", "opened"] } }),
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
