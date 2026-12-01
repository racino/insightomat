import { createHmac, timingSafeEqual } from "crypto";
import { clampText } from "@/lib/text";

export {
  appendPick,
  embedChoices,
  embeddedQuestionHtml,
  firstAnswerQuestion,
  mailingWantsQuestion,
  parsePick,
  questionSupportsEmbed,
  seedPick,
  withoutPlainSurveyButton,
} from "@/lib/mailQuestion";

export const CAMPAIGN_ZONE = "Europe/Warsaw";
export const MAX_FOLLOWUPS = 5;
export const SEND_BATCH = 200;

const LOCAL_TIME = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/;

export function accessModeOf(collector) {
  return collector?.accessMode === "once" ? "once" : "resume";
}

function wallParts(date) {
  const formatted = new Intl.DateTimeFormat("en-GB", {
    timeZone: CAMPAIGN_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(date);
  const parts = Object.fromEntries(formatted.map((part) => [part.type, part.value]));
  const hour = parts.hour === "24" ? "00" : parts.hour;
  return `${parts.year}-${parts.month}-${parts.day}T${hour}:${parts.minute}`;
}

function wallEpoch(value) {
  const match = LOCAL_TIME.exec(value);
  if (!match) return null;
  return Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3]), Number(match[4]), Number(match[5]));
}

export function warsawInput(value) {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return wallParts(date);
}

export function warsawToUtc(value) {
  const raw = String(value || "").trim();
  if (!LOCAL_TIME.test(raw)) return null;
  let utc = wallEpoch(raw);
  for (let pass = 0; pass < 3; pass += 1) {
    const shown = wallParts(new Date(utc));
    const shownEpoch = wallEpoch(shown);
    if (shownEpoch == null) return null;
    const delta = shownEpoch - wallEpoch(raw);
    if (delta === 0) break;
    utc -= delta;
  }
  if (wallParts(new Date(utc)) !== raw) return null;
  return new Date(utc);
}

export function campaignPhase(collector, counts = {}, now = new Date()) {
  if (collector?.status === "closed") return "paused";
  if (!collector?.armedAt) return "draft";
  const pending = counts.pending || 0;
  const sent = counts.sent || 0;
  const rejected = counts.rejected || 0;
  const sendAt = collector.sendAt ? new Date(collector.sendAt) : null;
  const waiting = sendAt && sendAt > now;
  if (waiting && sent === 0) return "scheduled";
  if (pending > 0 && !waiting) return "sending";
  if (sent > 0 || rejected > 0) return "sent";
  return waiting ? "scheduled" : "sending";
}

export function launchLocked(counts = {}) {
  return (counts.sent || 0) > 0;
}

export function normalizeFollowups(value) {
  if (!Array.isArray(value)) throw new Error("Follow-upy są nieprawidłowe");
  if (value.length > MAX_FOLLOWUPS) throw new Error(`Można dodać najwyżej ${MAX_FOLLOWUPS} follow-upów`);
  return value.map((item, index) => {
    const delayDays = Number(item?.delayDays);
    if (!Number.isInteger(delayDays) || delayDays < 1 || delayDays > 90) {
      throw new Error(`Follow-up ${index + 1}: podaj liczbę dni od 1 do 90`);
    }
    const subject = clampText(item?.subject, 200);
    const html = String(item?.html || "").trim();
    if (!subject) throw new Error(`Follow-up ${index + 1}: podaj temat`);
    if (!html) throw new Error(`Follow-up ${index + 1}: podaj treść`);
    if (!html.includes("{{link}}")) throw new Error(`Follow-up ${index + 1}: w treści musi być {{link}}`);
    const id = clampText(item?.id, 40) || `f${index + 1}`;
    return { id, delayDays, subject, html, design: item?.design ?? null };
  });
}

export { followupHtml, isPlainFollowup, themedFollowupHtml, themedInvitationHtml } from "@/lib/invitationHtml";

export function suggestEmailColumn(headers) {
  const names = ["email", "e-mail", "e mail", "mail"];
  const index = (headers || []).findIndex((header) => names.includes(String(header || "").trim().toLowerCase()));
  return index >= 0 ? index : 0;
}

export function verifyResendSignature(raw, headers, secret) {
  const id = headers.get("svix-id") || "";
  const timestamp = headers.get("svix-timestamp") || "";
  const signature = headers.get("svix-signature") || "";
  if (!id || !timestamp || !signature || !secret) return false;
  const age = Math.abs(Date.now() / 1000 - Number(timestamp));
  if (!Number.isFinite(age) || age > 300) return false;
  let key;
  try {
    key = Buffer.from(String(secret).replace(/^whsec_/, ""), "base64");
  } catch {
    return false;
  }
  if (!key.length) return false;
  const expected = createHmac("sha256", key).update(`${id}.${timestamp}.${raw}`).digest("base64");
  const expectedBuffer = Buffer.from(expected);
  return signature.split(" ").some((part) => {
    const [version, value] = part.split(",");
    if (version !== "v1" || !value) return false;
    const actual = Buffer.from(value);
    return actual.length === expectedBuffer.length && timingSafeEqual(actual, expectedBuffer);
  });
}
