import { appUrl, mailConfigured } from "@/lib/config";
import { connectDb } from "@/lib/db";
import { accessModeOf, embeddedQuestionHtml, firstAnswerQuestion, mailingWantsQuestion, SEND_BATCH } from "@/lib/campaign";
import { MAIL_MISSING, sendMail } from "@/lib/mail";
import { invitationContent, renderInvitation } from "@/lib/mailing";
import { recordUsage } from "@/lib/usage";
import { Collector, Recipient, Survey, Team } from "@/models";

const CLAIM_MS = 120_000;
const HOLD_MS = 15 * 60_000;
let running = false;

function claimWindow(now) {
  return { $or: [{ claimUntil: null }, { claimUntil: { $lt: now } }, { claimUntil: { $exists: false } }] };
}

function questionHtmlFor(collector, survey, link) {
  if (!mailingWantsQuestion(collector.emailHtml, collector.embeddedQuestion)) return "";
  return embeddedQuestionHtml(firstAnswerQuestion(survey), link, survey.theme);
}

function messageFor(collector, survey, recipient, wave) {
  const link = `${appUrl()}/a/${collector.slug}?r=${recipient.token}`;
  const questionHtml = wave === 0 ? questionHtmlFor(collector, survey, link) : "";
  if (wave === 0) return invitationContent(collector, survey.title, link, recipient.attributes, questionHtml);
  const followup = (Array.isArray(collector.followups) ? collector.followups : [])[wave - 1];
  if (!followup) return null;
  return renderInvitation({
    subject: followup.subject,
    html: followup.html,
    text: followup.subject,
    surveyTitle: survey.title,
    link,
    attributes: recipient.attributes,
    questionHtml: "",
  });
}

async function claimNext(query, now) {
  return Recipient.findOneAndUpdate(
    { $and: [query, claimWindow(now)] },
    { $set: { claimUntil: new Date(now.getTime() + CLAIM_MS) } },
    { sort: { email: 1 }, new: true }
  );
}

async function markSent(recipient, wave, providerId) {
  const now = new Date();
  const update = {
    claimUntil: null,
    providerId: providerId || "",
    rejectReason: "",
    lastWaveAt: now,
    followupHoldUntil: null,
  };
  if (wave === 0) {
    update.status = "sent";
    update.sentAt = now;
  }
  await Recipient.updateOne(
    { _id: recipient._id },
    { $set: update, $addToSet: { sentWaves: wave }, $unset: { queuedWave: "" } }
  );
}

async function markFailed(recipient, wave, reason) {
  if (wave === 0) {
    await Recipient.updateOne(
      { _id: recipient._id },
      { $set: { status: "rejected", rejectReason: reason, claimUntil: null } }
    );
    return;
  }
  await Recipient.updateOne(
    { _id: recipient._id },
    { $set: { claimUntil: null, followupHoldUntil: new Date(Date.now() + HOLD_MS) } }
  );
}

async function deliverClaimed({ collector, survey, recipient, wave, teamId, userId }) {
  const message = messageFor(collector, survey, recipient, wave);
  if (!message) {
    await Recipient.updateOne({ _id: recipient._id }, { $set: { claimUntil: null }, $unset: { queuedWave: "" } });
    return "skipped";
  }
  try {
    const result = await sendMail({
      teamId,
      to: recipient.email,
      subject: message.subject,
      text: message.text,
      html: message.html,
    });
    await markSent(recipient, wave, result?.id || "");
    await recordUsage({
      teamId,
      userId,
      surveyId: survey._id,
      emailsSent: 1,
      surveysSent: wave === 0 ? 1 : 0,
    });
    return "sent";
  } catch (error) {
    const reason = String(error?.message || "Nie udało się wysłać wiadomości").slice(0, 300);
    await markFailed(recipient, wave, reason);
    return { failed: true, email: recipient.email, error: reason };
  }
}

function inviteQuery(collectorId) {
  return { collectorId, status: "pending" };
}

function followupQuery(collector, wave, now) {
  const followup = collector.followups[wave - 1];
  const delayMs = Number(followup?.delayDays || 0) * 24 * 60 * 60 * 1000;
  const dueBefore = new Date(now.getTime() - delayMs);
  const once = accessModeOf(collector) === "once";
  const base = {
    collectorId: collector._id,
    sentWaves: { $all: [wave - 1], $nin: [wave] },
    $or: [
      { followupHoldUntil: null },
      { followupHoldUntil: { $lt: now } },
      { followupHoldUntil: { $exists: false } },
    ],
  };
  if (once) base.status = { $in: ["sent", "opened"] };
  else base.status = { $in: ["sent", "opened", "started"] };
  if (once) base.startedAt = null;
  return {
    ...base,
    $and: [{
      $or: [
        { lastWaveAt: { $lte: dueBefore } },
        { lastWaveAt: null, sentAt: { $lte: dueBefore } },
      ],
    }],
  };
}

function queuedQuery(collector, wave) {
  const once = accessModeOf(collector) === "once";
  const query = {
    collectorId: collector._id,
    queuedWave: wave,
    sentWaves: { $nin: [wave] },
    status: once ? { $in: ["sent", "opened"] } : { $in: ["sent", "opened", "started"] },
  };
  if (once) query.startedAt = null;
  return query;
}

async function drain(query, context, limit) {
  const sent = [];
  const failed = [];
  let count = 0;
  const started = Date.now();
  while (count < limit && Date.now() - started < 25_000) {
    const recipient = await claimNext(query, context.now);
    if (!recipient) break;
    count += 1;
    const result = await deliverClaimed({ ...context, recipient });
    if (result === "sent") sent.push(recipient.email);
    else if (result?.failed) failed.push({ email: result.email, error: result.error });
  }
  return { sent, failed, count };
}

export async function sendInviteBatch({ collector, survey, teamId, userId, email = "", single = false, limit = SEND_BATCH, now = new Date() }) {
  await connectDb();
  const team = await Team.findById(teamId).select("smtp").lean();
  if (!mailConfigured(team)) throw new Error(MAIL_MISSING);
  const cap = single ? 1 : limit;
  if (email) {
    const recipient = await claimNext({ ...inviteQuery(collector._id), email }, now);
    if (!recipient) return { sent: [], failed: [], count: 0, missing: true };
    const result = await deliverClaimed({ collector, survey, recipient, wave: 0, teamId, userId, now });
    return {
      sent: result === "sent" ? [recipient.email] : [],
      failed: result?.failed ? [{ email: result.email, error: result.error }] : [],
      count: 1,
    };
  }
  return drain(inviteQuery(collector._id), { collector, survey, teamId, userId, wave: 0, now }, cap);
}

async function drainCollector(collector, survey, now, room) {
  let used = 0;
  const inviteDue = !collector.sendAt || new Date(collector.sendAt) <= now;
  if (inviteDue && room > 0) {
    const batch = await drain(inviteQuery(collector._id), {
      collector,
      survey,
      teamId: collector.teamId,
      wave: 0,
      now,
    }, Math.min(SEND_BATCH, room));
    used += batch.count;
  }
  if (!collector.followupsEnabled || !Array.isArray(collector.followups)) return used;
  for (let index = 0; index < collector.followups.length; index += 1) {
    if (used >= room) break;
    const wave = index + 1;
    const manual = await drain(queuedQuery(collector, wave), {
      collector,
      survey,
      teamId: collector.teamId,
      wave,
      now,
    }, Math.min(SEND_BATCH, room - used));
    used += manual.count;
    if (used >= room) break;
    const automatic = await drain(followupQuery(collector, wave, now), {
      collector,
      survey,
      teamId: collector.teamId,
      wave,
      now,
    }, Math.min(SEND_BATCH, room - used));
    used += automatic.count;
  }
  return used;
}

export async function processDueMail({ now = new Date(), limit = SEND_BATCH } = {}) {
  if (running) return { processed: 0, skipped: true };
  running = true;
  try {
    await connectDb();
    const collectors = await Collector.find({ type: "email", status: "active", armedAt: { $ne: null } }).lean();
    let processed = 0;
    for (const collector of collectors) {
      if (processed >= limit) break;
      const survey = await Survey.findById(collector.surveyId).select("title theme pages status teamId").lean();
      if (!survey || survey.status !== "open") continue;
      const team = await Team.findById(collector.teamId).select("smtp").lean();
      if (!mailConfigured(team)) continue;
      processed += await drainCollector(collector, survey, now, limit - processed);
    }
    return { processed };
  } finally {
    running = false;
  }
}

export function startCampaignWorker() {
  if (globalThis.__campaignWorker) return;
  const timer = setInterval(() => {
    processDueMail().catch((error) => {
      console.error("Wysyłka kampanii:", error?.message || error);
    });
  }, 60_000);
  timer.unref?.();
  globalThis.__campaignWorker = timer;
}
