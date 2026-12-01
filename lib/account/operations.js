import mongoose from "mongoose";
import { colorsFromLogo, dummyAnswerPools, generateSurveyDraft, improveQuestion, mailingFromImage, reviseMailing, suggestBranchColumns, summarizeResults, translateStrings } from "@/lib/ai";
import { extractBriefText } from "@/lib/brief";
import { WRITE_ROLES, checkPassword, createSession, destroySession, hashPassword, setActiveTeam } from "@/lib/auth";
import { operationByName } from "@/lib/account/catalog";
import { AccountError, asAccountError } from "@/lib/account/errors";
import { BRAND_NAME, resendConfigured, appUrl, mailConfigured } from "@/lib/config";
import { connectDb } from "@/lib/db";
import { exportFilename, toCsv, toXlsx } from "@/lib/export";
import {
  applyTranslated,
  applyTranslationCsv,
  autoQueue,
  isLanguage,
  languagePayload,
  normalizeI18n,
  saveLanguages,
  savePhrase,
  stringCatalog,
  translationChunks,
  translationCsv,
} from "@/lib/i18n";
import { generateApiKey } from "@/lib/keys";
import { COLLECTOR_LABELS } from "@/lib/labels";
import { defaultWidget, normalizeWidget, presentWidget } from "@/lib/widget";
import { listQuestions } from "@/lib/logic";
import { accessModeOf, embeddedQuestionHtml, firstAnswerQuestion, mailingWantsQuestion, normalizeFollowups, themedInvitationHtml, warsawToUtc } from "@/lib/campaign";
import { processDueMail, sendInviteBatch } from "@/lib/campaignSend";
import { MAIL_MISSING, defaultEmailBody, defaultEmailSubject, mailPublic, normalizeSmtp, sendMail } from "@/lib/mail";
import {
  MAX_MAIL_IMAGE_BYTES,
  assignDraft,
  discardCollectorMail,
  draftMail,
  encodeDesign,
  hasSurveyLink,
  htmlToText,
  invitationContent,
  renderSuppliedInvitation,
  legacyTemplateHtml,
  mailingDirty,
  publishCollectorMail,
  sanitizeMailHtml,
} from "@/lib/mailing";
import { exportRows, freshSlug, loadWorkspace, responsePage, resultsBundle, surveyInTeam, teamRoster, teamSurveys, createSurvey } from "@/lib/repo";
import { canonicalSubdomain, provisionSubdomain, removeSubdomain, subdomainProblem } from "@/lib/subdomain";
import { checkpointDraft, discardDraft, editorView, listRevisions, publishDraft, restoreRevision, saveDraft, setSurveyVersioning } from "@/lib/revisions";
import { compactSummary } from "@/lib/summary";
import { clampText, fileSlug, isEmail } from "@/lib/text";
import { randomToken } from "@/lib/tokens";
import { readSurveyFile, surveyFile } from "@/lib/transfer";
import { imageType } from "@/lib/logo";
import { isFileKey, uploadedFileByKey } from "@/lib/files";
import { cleanTopics, isRecordingKey, topicListIdOf } from "@/lib/recording";
import { getR2Object } from "@/lib/r2";
import { ACCOUNT_EMAIL_LIMIT_MESSAGE, ACCOUNT_TOKEN_LIMIT_MESSAGE, emailQuota, memberUsage, recordUsage, releaseEmailSlot, reserveEmailSlot, tokenQuota, usageReport } from "@/lib/usage";
import { activeBranches, branchDirectory } from "@/lib/branchDirectory";
import { attachBranchOptions, heuristicMapping, normalizeMapping, surveyUsesBranches } from "@/lib/branchList";
import { DUMMY_INSERT_BATCH, DUMMY_MAX_COUNT, completionRange, hiddenFields, openQuestions, responseDrafts } from "@/lib/dummy";
import { buildBranchRows, cleanFilename, parseBranchCsv } from "@/lib/branches";
import { contactsForEmails, copyRecipients, deleteRecipients, importRecipients, listAttributeKeys, listRecipientSources, listRecipients, parseContactUpload, plainAttributes, previewRecipients, recipientQuery, searchTokensFor, updateRecipient } from "@/lib/contacts";
import { presentTopicList, teamTopicLists, topicListNameKey, topicListUsed, TOPIC_LIST_LIMIT } from "@/lib/topicLists";
import { surveyWithBranches } from "@/lib/branchSurvey";
import { cleanCriteria, readFilters } from "@/lib/resultFilter";
import { FILTER_LIMIT, decorateSavedFilter, filterNameKey, listSavedFilters } from "@/lib/savedFilters";
import { createDashboard, collectSurveyIds, dashboardProperties, deleteDashboard, getDashboard, listDashboards, queryDashboard, updateDashboard } from "@/lib/dashboards";
import { accountNotice, limitUnlockNotice, notifyChat, surveyNotice } from "@/lib/notify";
import {
  createFolder,
  deleteFolder,
  deleteUserGrants,
  folderPlacement,
  getNodeAccess,
  listLibrary,
  memberAccessRows,
  moveNode,
  nodeAccess,
  renameFolder,
  saveNodeAccess,
  visibleNodeIds,
} from "@/lib/library";
import { ApiKey, BranchImport, Collector, Invite, Membership, Recipient, ResultFilter, Session, SurveyRevision, SurveyResponse, Team, TopicList, User } from "@/models";

function authorOf(ctx) {
  return { id: ctx.user.id, name: ctx.user.name };
}

function surveyCreatedNotice(ctx, survey, source) {
  return surveyNotice({
    title: survey?.title,
    surveyId: survey?._id,
    userName: ctx.user?.name,
    userEmail: ctx.user?.email,
    teamName: ctx.teamName,
    source,
  });
}

function assertResult(result) {
  if (result?.error) throw new AccountError(result.error, result.status || 400);
  return result;
}

async function requireSurvey(ctx, id, mode = "view") {
  const survey = await surveyInTeam(ctx.teamId, id);
  if (!survey) throw new AccountError("Nie znaleziono ankiety", 404);
  const access = await nodeAccess(ctx, "survey", id);
  if (access === "none" || (mode === "edit" && access !== "edit")) throw new AccountError("Nie znaleziono ankiety", 404);
  return survey;
}

function editorContent(view) {
  return { title: view.title, description: view.description, pages: view.pages, theme: view.theme };
}

function languageResult(survey, extra = {}) {
  const view = editorView(survey);
  return {
    ...languagePayload(editorContent(view), view.i18n, view.hasUnpublishedChanges),
    previewUrl: view.previewUrl || "",
    ...extra,
  };
}

async function loadCollector(ctx, surveyId, collectorId, mode = "edit") {
  if (!mongoose.isValidObjectId(collectorId)) throw new AccountError("Nie znaleziono zbierania", 404);
  const survey = await requireSurvey(ctx, surveyId, mode);
  const collector = await Collector.findOne({ _id: collectorId, surveyId: survey._id, teamId: ctx.teamId });
  if (!collector) throw new AccountError("Nie znaleziono zbierania", 404);
  return { survey, collector };
}

async function ownerTeam(ctx) {
  await connectDb();
  const team = await Team.findById(ctx.teamId).select("+smtp.passEnc");
  if (!team) throw new AccountError("Nie znaleziono zespołu", 404);
  return team;
}

function mailPayload(team, message) {
  const data = { mail: mailPublic(team), resendReady: resendConfigured() };
  if (message) data.message = message;
  return data;
}

function aiFailure(error) {
  if (error instanceof AccountError) return error;
  const message = error?.message || "";
  if (message === ACCOUNT_TOKEN_LIMIT_MESSAGE || message.startsWith("AI ") || message.startsWith("Nie udało") || message.startsWith("Brak")) {
    return new AccountError(message);
  }
  return new AccountError("Nie udało się uzyskać odpowiedzi AI", 500);
}

async function requireTokenBudget(teamId) {
  const quota = await tokenQuota(teamId);
  if (quota.reached) throw new AccountError(ACCOUNT_TOKEN_LIMIT_MESSAGE);
}

function mailingFailure(error) {
  if (error instanceof AccountError) return error;
  const message = String(error?.message || "");
  if (/^(AI |Nie udało|Brak |Podaj |HTML |Projekt |W mailingu|Obraz |Dozwolone |Wybrany model|Klucz OPENAI)/.test(message)) {
    return new AccountError(message);
  }
  console.error(error);
  return new AccountError("Nie udało się zapisać mailingu", 500);
}

async function loadEmailCollector(ctx, args, mode = "edit") {
  const loaded = await loadCollector(ctx, args.id, args.collectorId, mode);
  if (loaded.collector.type !== "email") throw new AccountError("To zbieranie nie wysyła zaproszeń", 404);
  return loaded;
}

function draftResult(collector, extra = {}) {
  const published = !mailingDirty(collector) && Boolean(String(collector.emailHtml || "").trim());
  return {
    ok: true,
    draft: true,
    published,
    subject: collector.emailSubjectDraft,
    mailingUnpublished: mailingDirty(collector),
    note: published
      ? "Zapisano mailing. Ta wersja jest wysyłana."
      : "Zapisano szkic mailingu. Nie opublikowano i nie wysłano.",
    ...extra,
  };
}

function mailingImage(value) {
  const raw = String(value || "").trim().replace(/^data:[^;]+;base64,/i, "").replace(/\s/g, "");
  if (!raw) throw new AccountError("Wybierz obraz");
  if (raw.length > 8_000_000) throw new AccountError("Obraz może mieć najwyżej 4 MB");
  const bytes = Buffer.from(raw, "base64");
  if (bytes.length < 12) throw new AccountError("Nie udało się odczytać obrazu");
  if (bytes.length > MAX_MAIL_IMAGE_BYTES) throw new AccountError("Obraz może mieć najwyżej 4 MB");
  return bytes;
}

async function storeGeneratedMail(collector, generated) {
  const current = draftMail(collector);
  const subject = clampText(generated.subject, 200) || current.subject;
  const cleaned = sanitizeMailHtml(generated.html);
  if (!cleaned) throw new Error("AI nie przygotowało mailingu");
  assignDraft(collector, { subject, html: cleaned, design: null });
  await collector.save();
  return draftResult(collector, { linkAdded: !hasSurveyLink(cleaned) });
}

function filtersFromArgs(args = {}) {
  return readFilters({
    collector: typeof args.collector === "string" ? args.collector : "",
    from: typeof args.from === "string" ? args.from : "",
    to: typeof args.to === "string" ? args.to : "",
    op: typeof args.op === "string" ? args.op : "",
    clauses: typeof args.clauses === "string" ? args.clauses : "",
  });
}

async function teamWrite(work) {
  try {
    await connectDb();
    return await work();
  } catch (error) {
    throw asAccountError(error, "Nie udało się zapisać zmian w zespole");
  }
}

function publicKey(key) {
  return {
    id: String(key._id),
    name: key.name,
    prefix: key.prefix,
    createdAt: key.createdAt ? new Date(key.createdAt).toISOString() : null,
    lastUsedAt: key.lastUsedAt ? new Date(key.lastUsedAt).toISOString() : null,
  };
}

function wantedEmail(value) {
  const email = String(value || "").trim().toLowerCase();
  if (!email) return "";
  if (!isEmail(email)) throw new AccountError("Podaj poprawny e-mail");
  return email;
}

function wantsSingle(value) {
  return value === true || value === "true" || value === 1 || value === "1";
}

async function requireMail(ctx) {
  await connectDb();
  const team = await Team.findById(ctx.teamId).select("smtp").lean();
  if (!mailConfigured(team)) throw new AccountError(MAIL_MISSING);
  return team;
}

function limitedSendPayload({ sent, failed, remaining }) {
  const details = (failed || []).map((item) => `${item.email}: ${item.error}`).join(" ");
  const message = [`Wysłano ${sent}.`, remaining ? `Pozostało ${remaining}.` : "", details, ACCOUNT_EMAIL_LIMIT_MESSAGE].filter(Boolean).join(" ");
  return { sent, failed, remaining, limited: true, message };
}

async function deliverMail({ ctx, survey, collector, recipients, remind }) {
  const sent = [];
  const failed = [];
  let limited = false;
  for (const recipient of recipients) {
    const slot = await reserveEmailSlot(ctx.teamId);
    if (!slot.ok) {
      limited = true;
      break;
    }
    const link = `${appUrl()}/a/${collector.slug}?r=${recipient.token}`;
    const message = invitationContent(collector, survey.title, link, recipient.attributes);
    let sentMail = false;
    try {
      await sendMail({
        teamId: ctx.teamId,
        to: recipient.email,
        subject: message.subject,
        text: message.text,
        html: message.html,
      });
      sentMail = true;
      if (remind) {
        recipient.reminderCount = (recipient.reminderCount || 0) + 1;
        recipient.lastRemindedAt = new Date();
      } else {
        recipient.status = "sent";
        recipient.sentAt = new Date();
      }
      await recipient.save();
      await recordUsage({
        teamId: ctx.teamId,
        userId: ctx.user.id,
        surveyId: survey._id,
        emailsSent: 1,
        surveysSent: remind ? 0 : 1,
      });
      sent.push(recipient.email);
    } catch {
      if (!sentMail) await releaseEmailSlot(ctx.teamId);
      failed.push({ email: recipient.email, error: "Nie udało się wysłać wiadomości" });
    }
  }
  return { sent, failed, limited };
}

const limitUnlockAt = new Map();

const handlers = {
  async login(_ctx, args) {
    try {
      const email = String(args.email || "").trim().toLowerCase();
      const password = String(args.password || "");
      if (!isEmail(email) || !password) throw new AccountError("Nieprawidłowy e-mail lub hasło", 401);
      await connectDb();
      const user = await User.findOne({ email });
      if (!user || !(await checkPassword(password, user.passwordHash))) throw new AccountError("Nieprawidłowy e-mail lub hasło", 401);
      const membership = await Membership.findOne({ userId: user._id });
      if (!membership) throw new AccountError("Konto nie ma zespołu", 403);
      await createSession(user._id, membership.teamId);
      return { ok: true };
    } catch (error) {
      throw asAccountError(error, "Nie udało się zalogować");
    }
  },

  async register(_ctx, args) {
    try {
      const name = clampText(args.name, 80);
      const email = String(args.email || "").trim().toLowerCase();
      const password = String(args.password || "");
      if (name.length < 2) throw new AccountError("Podaj imię");
      if (!isEmail(email)) throw new AccountError("Podaj poprawny e-mail");
      if (password.length < 8) throw new AccountError("Hasło musi mieć co najmniej 8 znaków");
      await connectDb();
      let invite = null;
      if (args.inviteToken) {
        invite = await Invite.findOne({ token: String(args.inviteToken), status: "pending", expiresAt: { $gt: new Date() } });
        if (!invite) throw new AccountError("Zaproszenie wygasło");
        if (invite.email !== email) throw new AccountError("Załóż konto na adres z zaproszenia");
      }
      if (await User.exists({ email })) throw new AccountError("Ten e-mail jest już zajęty", 409);
      const user = await User.create({ name, email, passwordHash: await hashPassword(password) });
      let activeTeam;
      let teamName = "";
      if (invite) {
        await Membership.create({ userId: user._id, teamId: invite.teamId, role: invite.role });
        invite.status = "accepted";
        await invite.save();
        activeTeam = invite.teamId;
        const team = await Team.findById(invite.teamId).select("name").lean();
        teamName = team?.name || "";
      } else {
        teamName = clampText(args.teamName, 80) || `Zespół ${name}`.slice(0, 80);
        const team = await Team.create({ name: teamName, ownerId: user._id });
        await Membership.create({ userId: user._id, teamId: team._id, role: "owner" });
        activeTeam = team._id;
      }
      await createSession(user._id, activeTeam);
      await notifyChat(accountNotice({ name, email, teamName, invited: Boolean(invite) }));
      return { ok: true };
    } catch (error) {
      if (error instanceof AccountError) throw error;
      if (error?.code === 11000) throw new AccountError("Ten e-mail jest już zajęty", 409);
      throw asAccountError(error, "Nie udało się założyć konta");
    }
  },

  async logout() {
    await destroySession();
    return { ok: true };
  },

  async get_me(ctx) {
    return {
      user: ctx.user,
      teamId: ctx.teamId,
      teamName: ctx.teamName,
      role: ctx.role,
      teams: ctx.teams,
    };
  },

  async get_team(ctx) {
    const roster = await teamRoster(ctx.teamId, { invites: ctx.role === "owner" });
    if (!roster) throw new AccountError("Nie znaleziono zespołu", 404);
    return { ...roster, role: ctx.role };
  },

  async get_member_access(ctx, args) {
    await connectDb();
    const userId = String(args.userId || "");
    if (!mongoose.isValidObjectId(userId)) throw new AccountError("Nie znaleziono osoby", 404);
    const membership = await Membership.findOne({ teamId: ctx.teamId, userId }).select("role").lean();
    if (!membership) throw new AccountError("Nie znaleziono osoby", 404);
    const user = await User.findById(userId).select("name email").lean();
    if (!user) throw new AccountError("Nie znaleziono osoby", 404);
    const member = { id: userId, role: membership.role };
    const [access, usage, seen, revision, keys] = await Promise.all([
      memberAccessRows(ctx.teamId, member),
      memberUsage({ teamId: ctx.teamId, userId }),
      Session.find({ userId }).select("lastSeenAt").lean(),
      SurveyRevision.findOne({ teamId: ctx.teamId, authorId: userId }).sort({ createdAt: -1 }).select("surveyId title createdAt").lean(),
      ApiKey.find({ teamId: ctx.teamId, userId }).select("name prefix lastUsedAt").lean(),
    ]);
    const seenAt = seen.reduce((latest, item) => {
      const time = item.lastSeenAt ? new Date(item.lastSeenAt).getTime() : 0;
      return time > latest ? time : latest;
    }, 0);
    const apiKeys = keys
      .map((key) => ({
        name: key.name,
        prefix: key.prefix,
        lastUsedAt: key.lastUsedAt ? new Date(key.lastUsedAt).toISOString() : null,
      }))
      .sort((left, right) => new Date(right.lastUsedAt || 0).getTime() - new Date(left.lastUsedAt || 0).getTime());
    return {
      member: { id: userId, name: user.name, email: user.email, role: membership.role },
      activity: {
        lastSeenAt: seenAt ? new Date(seenAt).toISOString() : null,
        lastEdit: revision
          ? {
              surveyId: String(revision.surveyId),
              title: revision.title || "Ankieta",
              at: revision.createdAt ? new Date(revision.createdAt).toISOString() : null,
            }
          : null,
        apiKeys,
        usage,
      },
      access,
    };
  },

  async switch_team(ctx, args) {
    return teamWrite(async () => {
      if (!ctx.sessionId) throw new AccountError("Przełączanie zespołu działa w sesji przeglądarki");
      const teamId = String(args.teamId || "");
      if (!ctx.teams.some((team) => team.id === teamId)) throw new AccountError("Nie należysz do tego zespołu", 403);
      await setActiveTeam(ctx.sessionId, teamId);
      return { ok: true };
    });
  },

  async rename_team(ctx, args) {
    return teamWrite(async () => {
      const name = clampText(args.name, 80);
      if (name.length < 2) throw new AccountError("Podaj nazwę zespołu");
      await Team.updateOne({ _id: ctx.teamId }, { name });
      return { message: "Zapisano nazwę" };
    });
  },

  async invite_member(ctx, args) {
    return teamWrite(async () => {
      const email = String(args.email || "").trim().toLowerCase();
      const role = args.role === "viewer" ? "viewer" : args.role === "editor" ? "editor" : "";
      if (!isEmail(email)) throw new AccountError("Podaj poprawny e-mail");
      if (!role) throw new AccountError("Wybierz rolę");
      const existingUser = await User.findOne({ email });
      if (existingUser) {
        const membership = await Membership.findOne({ userId: existingUser._id, teamId: ctx.teamId });
        if (membership) throw new AccountError("Ta osoba jest już w zespole");
      }
      await Invite.deleteMany({ teamId: ctx.teamId, email, status: "pending" });
      const token = randomToken();
      await Invite.create({
        teamId: ctx.teamId,
        email,
        role,
        token,
        status: "pending",
        expiresAt: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000),
      });
      const link = `${appUrl()}/zaproszenie/${token}`;
      const team = await Team.findById(ctx.teamId).lean();
      let warning = "";
      const slot = await reserveEmailSlot(ctx.teamId);
      if (!slot.ok) {
        warning = ACCOUNT_EMAIL_LIMIT_MESSAGE;
      } else {
        try {
          const roleLabel = role === "editor" ? "edytor" : "obserwator";
          const text = `Zostałeś zaproszony do zespołu „${team?.name || BRAND_NAME}” jako ${roleLabel}.\n\n${link}`;
          await sendMail({
            teamId: ctx.teamId,
            to: email,
            subject: `Zaproszenie do zespołu w ${BRAND_NAME}`,
            text,
            html: mailHtml({
              title: "Zaproszenie do zespołu",
              paragraphs: [`Zostałeś zaproszony do zespołu „${team?.name || BRAND_NAME}” jako ${roleLabel}.`],
              link,
              linkLabel: "Przyjmij zaproszenie",
            }),
          });
          await recordUsage({ teamId: ctx.teamId, userId: ctx.user.id, emailsSent: 1 });
        } catch (error) {
          await releaseEmailSlot(ctx.teamId);
          warning = String(error?.message || "").includes("Poczta nie jest skonfigurowana")
            ? "Poczta nie jest skonfigurowana. Skopiuj link zaproszenia."
            : "Nie udało się wysłać zaproszenia. Skopiuj link.";
        }
      }
      return { link, warning, message: warning ? "" : "Wysłano zaproszenie." };
    });
  },

  async change_member_role(ctx, args) {
    return teamWrite(async () => {
      const role = args.role === "viewer" ? "viewer" : args.role === "editor" ? "editor" : "";
      if (!role) throw new AccountError("Wybierz rolę");
      const membership = await Membership.findOne({ userId: args.userId, teamId: ctx.teamId });
      if (!membership || membership.role === "owner") throw new AccountError("Tej roli nie można zmienić");
      membership.role = role;
      await membership.save();
      return { message: "Zmieniono rolę" };
    });
  },

  async remove_member(ctx, args) {
    return teamWrite(async () => {
      if (String(args.userId) === ctx.user.id) throw new AccountError("Właściciel zostaje w zespole");
      const membership = await Membership.findOne({ userId: args.userId, teamId: ctx.teamId });
      if (!membership || membership.role === "owner") throw new AccountError("Tej osoby nie można usunąć");
      await membership.deleteOne();
      await deleteUserGrants(ctx.teamId, args.userId);
      return { message: "Usunięto osobę" };
    });
  },

  async revoke_invite(ctx, args) {
    return teamWrite(async () => {
      await Invite.updateOne({ _id: args.inviteId, teamId: ctx.teamId, status: "pending" }, { status: "revoked" });
      return { message: "Cofnięto zaproszenie" };
    });
  },

  async accept_invite(ctx, args) {
    await connectDb();
    const invite = await Invite.findOne({ token: String(args.token || ""), status: "pending", expiresAt: { $gt: new Date() } });
    if (!invite) throw new AccountError("Zaproszenie wygasło", 404);
    if (invite.email !== ctx.user.email) throw new AccountError("To zaproszenie jest dla innego adresu e-mail", 403);
    const existing = await Membership.findOne({ userId: ctx.user.id, teamId: invite.teamId });
    if (!existing) await Membership.create({ userId: ctx.user.id, teamId: invite.teamId, role: invite.role });
    invite.status = "accepted";
    await invite.save();
    if (ctx.sessionId) await setActiveTeam(ctx.sessionId, invite.teamId);
    return { ok: true };
  },

  async get_mail_settings(ctx) {
    return mailPayload(await ownerTeam(ctx));
  },

  async save_mail_settings(ctx, args) {
    try {
      const team = await ownerTeam(ctx);
      const parsed = normalizeSmtp(args, team.smtp);
      if (parsed.error) throw new AccountError(parsed.error);
      team.set("smtp", parsed.smtp);
      await team.save();
      return mailPayload(team, "Zapisano SMTP");
    } catch (error) {
      throw asAccountError(error, "Nie udało się zapisać poczty");
    }
  },

  async delete_mail_settings(ctx) {
    try {
      const team = await ownerTeam(ctx);
      await Team.updateOne({ _id: team._id }, { $unset: { smtp: 1 } });
      const fresh = await Team.findById(team._id).select("+smtp.passEnc").lean();
      const message = resendConfigured() ? "Własny SMTP usunięty. Wysyłka wraca do Resend." : "Własny SMTP usunięty.";
      return mailPayload(fresh, message);
    } catch (error) {
      throw asAccountError(error, "Nie udało się usunąć SMTP");
    }
  },

  async send_test_mail(ctx) {
    const team = await ownerTeam(ctx);
    const slot = await reserveEmailSlot(ctx.teamId);
    if (!slot.ok) throw new AccountError(ACCOUNT_EMAIL_LIMIT_MESSAGE);
    try {
      await sendMail({
        teamId: ctx.teamId,
        to: ctx.user.email,
        subject: `Test poczty w ${BRAND_NAME}`,
        text: "To jest wiadomość testowa. Poczta zespołu działa.",
        html: mailHtml({
          title: "Wiadomość testowa",
          paragraphs: ["To jest wiadomość testowa. Poczta zespołu działa."],
        }),
      });
      await recordUsage({ teamId: ctx.teamId, userId: ctx.user.id, emailsSent: 1 });
      return mailPayload(team, `Wysłano test na ${ctx.user.email}`);
    } catch (error) {
      await releaseEmailSlot(ctx.teamId);
      if (error instanceof AccountError) throw error;
      const message = String(error?.message || "");
      if (message.includes(MAIL_MISSING) || message.includes("AUTH_SECRET") || message.includes("hasła SMTP")) {
        throw new AccountError(message);
      }
      throw new AccountError(message.slice(0, 300) || "Nie udało się wysłać wiadomości testowej");
    }
  },

  async list_api_keys(ctx) {
    await connectDb();
    const keys = await ApiKey.find({ teamId: ctx.teamId }).sort({ createdAt: -1 }).select("name prefix createdAt lastUsedAt");
    return { keys: keys.map(publicKey) };
  },

  async create_api_key(ctx, args) {
    await connectDb();
    const name = clampText(args.name, 80);
    if (name.length < 2) throw new AccountError("Podaj nazwę klucza");
    const count = await ApiKey.countDocuments({ teamId: ctx.teamId });
    if (count >= 20) throw new AccountError("Można mieć najwyżej 20 kluczy API");
    const generated = generateApiKey();
    const key = await ApiKey.create({
      teamId: ctx.teamId,
      userId: ctx.user.id,
      name,
      prefix: generated.prefix,
      hash: generated.hash,
    });
    return { ...publicKey(key), key: generated.token };
  },

  async delete_api_key(ctx, args) {
    await connectDb();
    if (!mongoose.isValidObjectId(args.id)) throw new AccountError("Nie znaleziono klucza", 404);
    const key = await ApiKey.findOneAndDelete({ _id: args.id, teamId: ctx.teamId });
    if (!key) throw new AccountError("Nie znaleziono klucza", 404);
    return { ok: true };
  },

  async list_surveys(ctx) {
    const data = await teamSurveys(ctx.teamId);
    const allowed = new Set(await visibleNodeIds(ctx, "survey"));
    const items = data.items.filter((item) => allowed.has(item.id));
    return {
      items,
      responses: items.reduce((sum, item) => sum + item.responses, 0),
      open: items.filter((item) => item.status === "open").length,
    };
  },

  async create_survey(ctx, args) {
    try {
      let draft = null;
      let usage = null;
      const prompt = String(args.prompt || "");
      const filename = String(args.filename || "");
      const contentBase64 = String(args.contentBase64 || "");
      let material = "";
      if (filename.trim() || contentBase64.trim()) {
        material = await extractBriefText({ filename, contentBase64 });
      }
      if (prompt.trim() || material) {
        await requireTokenBudget(ctx.teamId);
        const generated = await generateSurveyDraft({ prompt, material });
        draft = generated.survey;
        usage = generated.usage;
      }
      const place = await folderPlacement(ctx, args.folderId);
      const survey = await createSurvey({ teamId: ctx.teamId, userId: ctx.user.id, draft, folderId: place.folderId, position: place.position });
      await recordTokens(ctx, survey._id, usage);
      await notifyChat(surveyCreatedNotice(ctx, survey, prompt.trim() || material ? "z opisu" : "pusta"));
      return { id: String(survey._id) };
    } catch (error) {
      if (error instanceof AccountError) throw error;
      const message = error?.message || "";
      if (/^(Opisz|Opis|AI |Nie udało|Brak|Ankieta|Klucz|Wybrany)/.test(message)) throw new AccountError(message);
      throw new AccountError("Nie udało się utworzyć ankiety", 500);
    }
  },

  async import_survey(ctx, args) {
    const parsed = readSurveyFile(args);
    if (!parsed.ok) throw new AccountError(parsed.error || "Nie udało się odczytać pliku");
    try {
      const place = await folderPlacement(ctx, args.folderId);
      const survey = await createSurvey({
        teamId: ctx.teamId,
        userId: ctx.user.id,
        draft: parsed.survey,
        preserveStatus: true,
        folderId: place.folderId,
        position: place.position,
      });
      await notifyChat(surveyCreatedNotice(ctx, survey, "import"));
      return { id: String(survey._id) };
    } catch (error) {
      if (error instanceof AccountError) throw error;
      const message = error?.message || "";
      if (/^(Ankieta|Nie udało)/.test(message)) throw new AccountError(message);
      throw new AccountError("Nie udało się zaimportować ankiety", 500);
    }
  },

  async get_survey(ctx, args) {
    const workspace = await loadWorkspace(ctx, args.id);
    if (!workspace) throw new AccountError("Nie znaleziono ankiety", 404);
    return workspace;
  },

  async update_survey(ctx, args) {
    const survey = await requireSurvey(ctx, args.id, "edit");
    if (args.status != null) {
      if (!["draft", "open", "closed"].includes(args.status)) throw new AccountError("Nieprawidłowy status");
      survey.status = args.status === "open" ? "open" : "closed";
    }
    const hasContent = ["title", "description", "pages", "theme", "variables"].some((key) => args[key] != null);
    if (hasContent) {
      const result = await saveDraft(survey, args, authorOf(ctx));
      if (result.error) throw new AccountError(result.error);
      return { ok: true, hasUnpublishedChanges: result.hasUnpublishedChanges, previewUrl: result.previewUrl };
    }
    if (args.status != null) await survey.save();
    const view = editorView(survey);
    return { ok: true, hasUnpublishedChanges: view.hasUnpublishedChanges, previewUrl: view.previewUrl };
  },

  async publish_survey(ctx, args) {
    const survey = await requireSurvey(ctx, args.id, "edit");
    return assertResult(await publishDraft(survey, authorOf(ctx)));
  },

  async discard_draft(ctx, args) {
    const survey = await requireSurvey(ctx, args.id, "edit");
    return assertResult(await discardDraft(survey, authorOf(ctx)));
  },

  async set_survey_versioning(ctx, args) {
    const survey = await requireSurvey(ctx, args.id, "edit");
    if (typeof args.versioning !== "boolean") throw new AccountError("Podaj, czy wersjonowanie ma być włączone");
    return assertResult(await setSurveyVersioning(survey, args.versioning, authorOf(ctx)));
  },

  async download_structure(ctx, args) {
    const survey = await requireSurvey(ctx, args.id);
    const view = editorView(survey);
    return surveyFile({
      title: view.title,
      description: view.description,
      status: survey.status,
      theme: view.theme,
      pages: view.pages,
      i18n: view.i18n,
    });
  },

  async get_languages(ctx, args) {
    const survey = await requireSurvey(ctx, args.id);
    return languageResult(survey);
  },

  async update_languages(ctx, args) {
    const survey = await requireSurvey(ctx, args.id, "edit");
    const view = editorView(survey);
    const content = editorContent(view);
    const catalog = stringCatalog(content);
    const current = normalizeI18n(view.i18n);
    const result = args.key != null && String(args.key)
      ? savePhrase(current, catalog, { key: String(args.key), locale: args.locale, text: args.text })
      : saveLanguages(current, catalog, {
          source: args.source || current.source,
          locales: Array.isArray(args.locales) ? args.locales : current.locales,
        });
    if (result.error) throw new AccountError(result.error);
    const saved = await saveDraft(survey, { i18n: result.i18n }, authorOf(ctx));
    if (saved.error) throw new AccountError(saved.error);
    return languageResult(survey);
  },

  async translate_survey(ctx, args) {
    const survey = await requireSurvey(ctx, args.id, "edit");
    const locale = String(args.locale || "").toLowerCase();
    if (!isLanguage(locale)) throw new AccountError("Nieznany język");
    const view = editorView(survey);
    let i18n = normalizeI18n(view.i18n);
    if (!i18n.locales.includes(locale)) throw new AccountError("Ten język nie jest włączony");
    const content = editorContent(view);
    const catalog = stringCatalog(content);
    const queue = autoQueue(catalog, i18n, locale);
    if (!queue.length) return { ...languageResult(survey), translated: 0 };
    const chunks = translationChunks(queue).slice(0, 8);
    let translated = 0;
    const usage = { tokens: 0, promptTokens: 0, completionTokens: 0 };
    try {
      for (const chunk of chunks) {
        await requireTokenBudget(ctx.teamId);
        const groups = new Map();
        for (const item of chunk) {
          const from = item.from || i18n.source;
          if (!groups.has(from)) groups.set(from, []);
          groups.get(from).push(item);
        }
        const texts = {};
        for (const [from, items] of groups) {
          const generated = await translateStrings({ sourceLang: from, targetLang: locale, items });
          Object.assign(texts, generated.texts);
          usage.tokens += generated.usage?.tokens || 0;
          usage.promptTokens += generated.usage?.promptTokens || 0;
          usage.completionTokens += generated.usage?.completionTokens || 0;
        }
        const applied = applyTranslated(i18n, locale, chunk, texts);
        i18n = applied.i18n;
        translated += applied.translated;
        const saved = await saveDraft(survey, { i18n }, authorOf(ctx));
        if (saved.error) throw new AccountError(saved.error);
      }
    } catch (error) {
      if (translated) await recordTokens(ctx, survey._id, usage);
      if (error instanceof AccountError) throw error;
      throw aiFailure(error);
    }
    await recordTokens(ctx, survey._id, usage);
    return { ...languageResult(survey), translated };
  },

  async export_translations(ctx, args) {
    const survey = await requireSurvey(ctx, args.id);
    const view = editorView(survey);
    return {
      attachment: {
        body: translationCsv(editorContent(view), view.i18n),
        contentType: "text/csv; charset=utf-8",
        filename: `${fileSlug(view.title)}-jezyki.csv`,
      },
    };
  },

  async import_translations(ctx, args) {
    const csv = String(args.csv || "");
    if (!csv.trim()) throw new AccountError("Plik CSV jest pusty");
    if (csv.length > 1500000) throw new AccountError("Plik CSV jest za duży");
    const survey = await requireSurvey(ctx, args.id, "edit");
    const view = editorView(survey);
    const content = editorContent(view);
    const result = applyTranslationCsv(csv, content, normalizeI18n(view.i18n));
    if (result.error) throw new AccountError(result.error);
    const saved = await saveDraft(survey, { i18n: result.i18n }, authorOf(ctx));
    if (saved.error) throw new AccountError(saved.error);
    return {
      updated: result.updated,
      skipped: result.skipped,
      ...languageResult(survey),
    };
  },

  async list_revisions(ctx, args) {
    const survey = await requireSurvey(ctx, args.id);
    return { revisions: await listRevisions(survey) };
  },

  async save_revision(ctx, args) {
    const survey = await requireSurvey(ctx, args.id, "edit");
    return assertResult(await checkpointDraft(survey, authorOf(ctx)));
  },

  async restore_revision(ctx, args) {
    const survey = await requireSurvey(ctx, args.id, "edit");
    if (args.target !== "draft" && args.target !== "live") {
      throw new AccountError("Wybierz, czy wczytać kopię roboczą, czy opublikować");
    }
    return assertResult(await restoreRevision(survey, args.revisionId, args.target, authorOf(ctx)));
  },

  async create_collector(ctx, args) {
    const survey = await requireSurvey(ctx, args.id, "edit");
    if (!["link", "email", "embed", "widget"].includes(args.type)) throw new AccountError("Wybierz rodzaj zbierania");
    const count = await Collector.countDocuments({ surveyId: survey._id });
    if (count >= 20) throw new AccountError("Można mieć najwyżej 20 sposobów zbierania");
    const subject = defaultEmailSubject();
    const html = args.type === "email" ? themedInvitationHtml(survey.theme) : "";
    const created = await Collector.create({
      surveyId: survey._id,
      teamId: ctx.teamId,
      type: args.type,
      name: COLLECTOR_LABELS[args.type],
      slug: await freshSlug(),
      status: "active",
      emailSubject: subject,
      emailBody: args.type === "email" ? htmlToText(html) : defaultEmailBody(),
      emailHtml: html,
      emailSubjectDraft: subject,
      emailHtmlDraft: html,
      accessMode: "resume",
      ...(args.type === "widget" ? { widget: defaultWidget() } : {}),
    });
    return { ok: true, id: String(created._id) };
  },

  async update_collector(ctx, args) {
    const { collector } = await loadCollector(ctx, args.id, args.collectorId);
    if (args.name != null) {
      const name = clampText(args.name, 80);
      if (!name) throw new AccountError("Podaj nazwę");
      collector.name = name;
    }
    if (args.status != null) {
      if (!["active", "closed"].includes(args.status)) throw new AccountError("Nieprawidłowy stan");
      collector.status = args.status;
    }
    if (collector.type === "email") collector.password = "";
    else if (args.password != null) collector.password = clampText(args.password, 80);
    if ("responseLimit" in args) {
      if (args.responseLimit === "" || args.responseLimit == null) collector.responseLimit = null;
      else {
        const limit = Number(args.responseLimit);
        if (!Number.isInteger(limit) || limit < 1 || limit > 1000000) throw new AccountError("Limit odpowiedzi jest nieprawidłowy");
        collector.responseLimit = limit;
      }
    }
    if ("closeAt" in args) {
      if (!args.closeAt) collector.closeAt = null;
      else {
        const date = new Date(args.closeAt);
        if (Number.isNaN(date.getTime())) throw new AccountError("Nieprawidłowa data zakończenia");
        collector.closeAt = date;
      }
    }
    if (args.widget != null) {
      if (collector.type !== "widget") throw new AccountError("To zbieranie nie jest widgetem");
      const normalized = normalizeWidget({ ...presentWidget(collector.widget), ...args.widget });
      if (!normalized.ok) throw new AccountError(normalized.error);
      collector.widget = normalized.widget;
      collector.markModified("widget");
    }
    if ("subdomain" in args) {
      if (collector.type !== "link") throw new AccountError("Adres w domenie jest dostępny tylko dla kolektora linków.");
      const next = canonicalSubdomain(args.subdomain);
      const problem = subdomainProblem(next);
      if (problem) throw new AccountError(problem);
      const current = canonicalSubdomain(collector.subdomain);
      if (next !== current) {
        if (next) {
          const taken = await Collector.exists({ subdomain: next, _id: { $ne: collector._id } });
          if (taken) throw new AccountError("Ten adres jest już zajęty.");
          try {
            await provisionSubdomain(next, collector.slug);
          } catch (error) {
            throw new AccountError(error?.message || "Nie udało się wystawić certyfikatu.");
          }
        }
        if (current) {
          try {
            await removeSubdomain(current);
          } catch (error) {
            throw new AccountError(error?.message || "Nie udało się zdjąć poprzedniego adresu.");
          }
        }
        if (next) collector.subdomain = next;
        else collector.set("subdomain", undefined);
      }
    }
    if (args.emailSubject != null || args.emailBody != null) {
      if (collector.type !== "email") throw new AccountError("To zbieranie nie wysyła zaproszeń");
      const current = draftMail(collector);
      try {
        assignDraft(collector, {
          subject: args.emailSubject != null ? args.emailSubject : current.subject,
          html: args.emailBody != null ? legacyTemplateHtml(String(args.emailBody || "").slice(0, 5000)) : current.html,
          design: args.emailBody != null ? null : collector.emailDesignDraft || null,
        });
      } catch (error) {
        throw mailingFailure(error);
      }
    }
    try {
      await collector.save();
    } catch (error) {
      if (error?.code === 11000 && error?.keyPattern?.subdomain) throw new AccountError("Ten adres jest już zajęty.");
      throw error;
    }
    return { ok: true };
  },

  async delete_collector(ctx, args) {
    const { collector } = await loadCollector(ctx, args.id, args.collectorId);
    const responses = await SurveyResponse.countDocuments({ collectorId: collector._id });
    if (responses) throw new AccountError("Nie usuniesz kolektora, który ma już odpowiedzi. Możesz go wyłączyć.");
    if (collector.subdomain) {
      try {
        await removeSubdomain(collector.subdomain);
      } catch (error) {
        throw new AccountError(error?.message || "Nie udało się zdjąć adresu.");
      }
    }
    await Recipient.deleteMany({ collectorId: collector._id });
    await collector.deleteOne();
    return { ok: true };
  },

  async add_recipients(ctx, args) {
    const survey = await requireSurvey(ctx, args.id, "edit");
    if (!mongoose.isValidObjectId(args.collectorId)) throw new AccountError("Nie znaleziono zbierania", 404);
    const collector = await Collector.findOne({ _id: args.collectorId, surveyId: survey._id, type: "email" });
    if (!collector) throw new AccountError("To zbieranie nie wysyła zaproszeń", 404);
    const parsed = [...new Set(String(args.emails || "").split(/[\s,;]+/).map((item) => item.trim().toLowerCase()).filter(Boolean))];
    if (!parsed.length) throw new AccountError("Wklej przynajmniej jeden adres");
    if (parsed.length > 500) throw new AccountError("Jednorazowo można dodać 500 adresów");
    const valid = parsed.filter((email) => isEmail(email));
    const invalid = parsed.length - valid.length;
    const existing = valid.length ? await Recipient.find({ collectorId: collector._id, email: { $in: valid } }).select("email").lean() : [];
    const have = new Set(existing.map((item) => item.email));
    const fresh = valid.filter((email) => !have.has(email));
    if (fresh.length) {
      const contacts = await contactsForEmails(ctx.teamId, fresh);
      await Recipient.insertMany(fresh.map((email) => {
        const contact = contacts.get(email);
        const attributes = plainAttributes(contact?.attributes);
        return {
          collectorId: collector._id,
          surveyId: survey._id,
          teamId: ctx.teamId,
          contactId: contact?._id || null,
          email,
          token: randomToken(),
          status: "pending",
          attributes,
          searchTokens: searchTokensFor(email, attributes),
        };
      }));
    }
    const skipped = have.size;
    return {
      message: `Dodano ${fresh.length}.${skipped ? ` Pominięto ${skipped} już zapisanych.` : ""}${invalid ? ` Pominięto ${invalid} niepoprawnych.` : ""}`,
    };
  },

  async send_invitations(ctx, args) {
    await requireMail(ctx);
    const survey = await requireSurvey(ctx, args.id, "edit");
    if (!mongoose.isValidObjectId(args.collectorId)) throw new AccountError("Nie znaleziono zbierania", 404);
    const collector = await Collector.findOne({ _id: args.collectorId, surveyId: survey._id, type: "email" });
    if (!collector) throw new AccountError("To zbieranie nie wysyła zaproszeń", 404);
    if (!collector.armedAt) throw new AccountError("Najpierw zakończ kreator kampanii");
    if (collector.sendAt && new Date(collector.sendAt) > new Date()) {
      throw new AccountError("Wysyłka jest zaplanowana na później");
    }
    const email = wantedEmail(args.email);
    let result;
    try {
      result = await sendInviteBatch({
        collector,
        survey,
        teamId: ctx.teamId,
        userId: ctx.user.id,
        email,
        single: wantsSingle(args.single),
      });
    } catch (error) {
      if (String(error?.message || "") === MAIL_MISSING) throw new AccountError(MAIL_MISSING);
      throw new AccountError(String(error?.message || "Nie udało się wysłać wiadomości").slice(0, 300));
    }
    if (result.limited && !result.sent.length) throw new AccountError(ACCOUNT_EMAIL_LIMIT_MESSAGE);
    if (email && result.missing) throw new AccountError("To zaproszenie nie oczekuje na wysyłkę");
    if (!email && !result.count) throw new AccountError("Nie ma oczekujących wysyłek");
    const remaining = await Recipient.countDocuments({ collectorId: collector._id, status: "pending" });
    if (result.limited) return limitedSendPayload({ sent: result.sent.length, failed: result.failed, remaining });
    return { sent: result.sent.length, failed: result.failed, remaining };
  },

  async send_mailing_test(ctx, args) {
    await requireMail(ctx);
    const { survey, collector } = await loadEmailCollector(ctx, args);
    const to = wantedEmail(args.email) || String(ctx.user.email || "").trim().toLowerCase();
    if (!isEmail(to)) throw new AccountError("Podaj poprawny e-mail");
    const sample = await Recipient.findOne({ collectorId: collector._id }).sort({ email: 1 }).select("email attributes token").lean();
    const link = sample?.token ? `${appUrl()}/a/${collector.slug}?r=${sample.token}` : `${appUrl()}/a/${collector.slug}`;
    const supplied = typeof args.html === "string";
    const sourceHtml = supplied ? args.html : collector.emailHtml;
    const question = mailingWantsQuestion(sourceHtml, collector.embeddedQuestion) ? firstAnswerQuestion(survey) : null;
    const questionHtml = question ? embeddedQuestionHtml(question, link, survey.theme) : "";
    let message;
    try {
      message = supplied
        ? renderSuppliedInvitation({
          subject: args.subject,
          html: args.html,
          surveyTitle: survey.title,
          link,
          attributes: sample?.attributes || {},
          questionHtml,
        })
        : invitationContent(collector, survey.title, link, sample?.attributes || {}, questionHtml);
    } catch (error) {
      throw mailingFailure(error);
    }
    const subject = message.subject.startsWith("[Test]") ? message.subject : `[Test] ${message.subject}`;
    const slot = await reserveEmailSlot(ctx.teamId);
    if (!slot.ok) throw new AccountError(ACCOUNT_EMAIL_LIMIT_MESSAGE);
    try {
      await sendMail({
        teamId: ctx.teamId,
        to,
        subject,
        text: message.text,
        html: message.html,
      });
    } catch (error) {
      await releaseEmailSlot(ctx.teamId);
      if (error instanceof AccountError) throw error;
      const detail = String(error?.message || "");
      if (detail.includes(MAIL_MISSING) || detail.includes("AUTH_SECRET") || detail.includes("hasła SMTP")) {
        throw new AccountError(detail);
      }
      throw new AccountError(detail.slice(0, 300) || "Nie udało się wysłać wiadomości testowej");
    }
    await recordUsage({ teamId: ctx.teamId, userId: ctx.user.id, surveyId: survey._id, emailsSent: 1 });
    const sampleNote = sample ? ` Atrybuty w treści jak u ${sample.email}.` : "";
    return { message: `Wysłano test na ${to}.${sampleNote} Status odbiorców się nie zmienia.` };
  },

  async update_recipient(ctx, args) {
    const { collector } = await loadEmailCollector(ctx, args);
    return updateRecipient({
      teamId: ctx.teamId,
      collectorId: collector._id,
      recipientId: args.recipientId,
      email: args.email,
      attributes: args.attributes,
    });
  },

  async delete_recipients(ctx, args) {
    const { collector } = await loadEmailCollector(ctx, args);
    return deleteRecipients({
      teamId: ctx.teamId,
      collectorId: collector._id,
      ids: args.ids,
    });
  },

  async list_recipients(ctx, args) {
    const access = await nodeAccess(ctx, "survey", args.id);
    if (access === "none") throw new AccountError("Nie znaleziono ankiety", 404);
    const { collector } = await loadEmailCollector(ctx, args, "view");
    return listRecipients({
      collectorId: collector._id,
      slug: collector.slug,
      includeUrl: access === "edit",
      status: args.status || "",
      q: args.q || "",
      attribute: args.attribute || "",
      value: args.value || "",
      after: args.after || "",
      limit: args.limit,
    });
  },

  async preview_recipient_import(ctx, args) {
    const { collector } = await loadEmailCollector(ctx, args);
    const parsed = await parseContactUpload(args);
    if (args.inspect === true || args.inspect === "true") {
      return {
        columns: parsed.columns,
        sampleRows: parsed.sampleRows,
        suggestedEmailColumn: parsed.suggestedEmailColumn,
        rowCount: parsed.rowCount,
      };
    }
    return previewRecipients({ teamId: ctx.teamId, collectorId: collector._id, parsed });
  },

  async import_recipients(ctx, args) {
    const { survey, collector } = await loadEmailCollector(ctx, args);
    const parsed = await parseContactUpload(args);
    return importRecipients({
      teamId: ctx.teamId,
      surveyId: survey._id,
      collectorId: collector._id,
      parsed,
      duplicates: args.duplicates,
    });
  },

  async send_reminders(ctx, args) {
    await requireMail(ctx);
    const quota = await emailQuota(ctx.teamId);
    if (quota.reached) throw new AccountError(ACCOUNT_EMAIL_LIMIT_MESSAGE);
    const { survey, collector } = await loadEmailCollector(ctx, args);
    const email = wantedEmail(args.email);
    let waiting;
    if (email) {
      const recipient = await Recipient.findOne({ collectorId: collector._id, email });
      if (!recipient) throw new AccountError("Tego adresu nie ma na liście");
      if (recipient.status === "pending") throw new AccountError("Ta osoba nie dostała jeszcze zaproszenia");
      if (recipient.status === "completed") throw new AccountError("Ta osoba już wypełniła ankietę");
      if (!["sent", "opened"].includes(recipient.status)) throw new AccountError("Tej osobie nie można wysłać przypomnienia");
      waiting = [recipient];
    } else {
      waiting = await Recipient.find({ collectorId: collector._id, status: { $in: ["sent", "opened"] } })
        .sort({ lastRemindedAt: 1, email: 1 })
        .limit(200);
      if (!waiting.length) throw new AccountError("Nie ma osób do przypomnienia");
    }
    const { sent, failed, limited } = await deliverMail({ ctx, survey, collector, recipients: waiting, remind: true });
    if (limited && !sent.length) throw new AccountError(ACCOUNT_EMAIL_LIMIT_MESSAGE);
    const remaining = await Recipient.countDocuments({ collectorId: collector._id, status: { $in: ["sent", "opened"] } });
    if (limited) return limitedSendPayload({ sent: sent.length, failed, remaining });
    return { sent: sent.length, failed, remaining };
  },

  async list_attribute_keys(ctx) {
    return { keys: await listAttributeKeys(ctx.teamId) };
  },

  async list_recipient_sources(ctx, args) {
    await requireSurvey(ctx, args.id);
    return { sources: await listRecipientSources({ teamId: ctx.teamId, exceptCollectorId: args.collectorId || "" }) };
  },

  async copy_recipients(ctx, args) {
    const { survey, collector } = await loadEmailCollector(ctx, args);
    return copyRecipients({
      teamId: ctx.teamId,
      surveyId: survey._id,
      collectorId: collector._id,
      sourceCollectorId: args.sourceCollectorId,
    });
  },

  async save_campaign(ctx, args) {
    const { collector } = await loadEmailCollector(ctx, args);
    const sent = await Recipient.countDocuments({ collectorId: collector._id, sentAt: { $ne: null } });
    const locked = sent > 0;
    if (args.name != null) {
      const name = clampText(args.name, 80);
      if (!name) throw new AccountError("Podaj nazwę");
      collector.name = name;
    }
    if (args.status != null) {
      if (!["active", "closed"].includes(args.status)) throw new AccountError("Nieprawidłowy stan");
      collector.status = args.status;
    }
    collector.password = "";
    if ("responseLimit" in args) {
      if (args.responseLimit === "" || args.responseLimit == null) collector.responseLimit = null;
      else {
        const limit = Number(args.responseLimit);
        if (!Number.isInteger(limit) || limit < 1 || limit > 1000000) throw new AccountError("Limit odpowiedzi jest nieprawidłowy");
        collector.responseLimit = limit;
      }
    }
    if ("closeAt" in args) {
      if (!args.closeAt) collector.closeAt = null;
      else {
        const date = new Date(args.closeAt);
        if (Number.isNaN(date.getTime())) throw new AccountError("Nieprawidłowa data zakończenia");
        collector.closeAt = date;
      }
    }
    if (!locked && args.accessMode != null) {
      if (!["once", "resume"].includes(args.accessMode)) throw new AccountError("Wybierz rodzaj kodu");
      collector.accessMode = args.accessMode;
    }
    if (!locked && (args.schedule != null || "sendAt" in args)) {
      if (args.schedule === "now" || !args.sendAt) collector.sendAt = null;
      else {
        const date = warsawToUtc(args.sendAt);
        if (!date) throw new AccountError("Podaj prawidłową datę i godzinę w czasie polskim");
        collector.sendAt = date;
      }
    }
    if ("embeddedQuestion" in args) collector.embeddedQuestion = args.embeddedQuestion === true || args.embeddedQuestion === "true";
    if ("followupsEnabled" in args) collector.followupsEnabled = args.followupsEnabled === true || args.followupsEnabled === "true";
    if (args.followups != null) {
      try {
        const followups = normalizeFollowups(args.followups).map((item) => ({
          id: item.id,
          delayDays: item.delayDays,
          subject: item.subject,
          html: sanitizeMailHtml(item.html),
          design: item.design ? encodeDesign(item.design) : "",
        }));
        collector.followups = followups;
        collector.markModified("followups");
      } catch (error) {
        throw mailingFailure(error);
      }
    }
    await collector.save();
    if (collector.armedAt && !locked && !collector.sendAt) {
      processDueMail().catch((error) => console.error("Wysyłka kampanii:", error?.message || error));
    }
    return { ok: true, launchLocked: locked, accessMode: accessModeOf(collector) };
  },

  async arm_campaign(ctx, args) {
    const { collector } = await loadEmailCollector(ctx, args);
    try {
      if (mailingDirty(collector) || !String(collector.emailHtml || "").trim()) publishCollectorMail(collector);
    } catch (error) {
      throw mailingFailure(error);
    }
    if (!collector.armedAt) collector.armedAt = new Date();
    await collector.save();
    if (!collector.sendAt || new Date(collector.sendAt) <= new Date()) {
      processDueMail().catch((error) => console.error("Wysyłka kampanii:", error?.message || error));
    }
    const base = collector.sendAt ? "Kampania została zaplanowana." : "Kampania wysyła zaproszenia.";
    const quota = await emailQuota(ctx.teamId);
    return { ok: true, message: quota.reached ? `${base} ${ACCOUNT_EMAIL_LIMIT_MESSAGE}` : base };
  },

  async queue_followup(ctx, args) {
    const { collector } = await loadEmailCollector(ctx, args);
    if (!collector.armedAt) throw new AccountError("Najpierw zakończ kreator kampanii");
    const followups = Array.isArray(collector.followups) ? collector.followups : [];
    const wave = Number(args.wave);
    if (!Number.isInteger(wave) || wave < 1 || wave > followups.length) throw new AccountError("Wybierz follow-up");
    const base = recipientQuery({
      collectorId: collector._id,
      status: args.status || "",
      q: args.q || "",
      attribute: args.attribute || "",
      value: args.value || "",
    });
    const once = accessModeOf(collector) === "once";
    const eligible = {
      sentAt: { $ne: null },
      sentWaves: { $nin: [wave] },
      status: once ? { $in: ["sent", "opened"] } : { $in: ["sent", "opened", "started"] },
    };
    if (once) eligible.startedAt = null;
    const result = await Recipient.updateMany({ $and: [base, eligible] }, { $set: { queuedWave: wave } });
    processDueMail().catch((error) => console.error("Wysyłka kampanii:", error?.message || error));
    const queued = result.modifiedCount || 0;
    const quota = await emailQuota(ctx.teamId);
    const message = quota.reached
      ? `Do wysyłki follow-upu ustawiono ${queued} osób. ${ACCOUNT_EMAIL_LIMIT_MESSAGE}`
      : `Do wysyłki follow-upu ustawiono ${queued} osób.`;
    return { queued, message };
  },

  async save_mailing_draft(ctx, args) {
    const { collector } = await loadEmailCollector(ctx, args);
    try {
      const linkAdded = !hasSurveyLink(args.html);
      assignDraft(collector, { subject: args.subject, html: args.html, design: args.design });
      if (args.publish === true || args.publish === "true") publishCollectorMail(collector);
      await collector.save();
      return draftResult(collector, { linkAdded });
    } catch (error) {
      throw mailingFailure(error);
    }
  },

  async revise_mailing_draft(ctx, args) {
    const { survey, collector } = await loadEmailCollector(ctx, args);
    const instruction = clampText(args.instruction, 2000);
    if (!instruction) throw new AccountError("Napisz, co zmienić w mailingu");
    const current = draftMail(collector);
    try {
      await requireTokenBudget(ctx.teamId);
      const generated = await reviseMailing({ subject: current.subject, html: current.html, instruction });
      await recordTokens(ctx, survey._id, generated.usage);
      return await storeGeneratedMail(collector, generated);
    } catch (error) {
      throw mailingFailure(error);
    }
  },

  async mailing_from_image(ctx, args) {
    const { survey, collector } = await loadEmailCollector(ctx, args);
    const bytes = mailingImage(args.image);
    const contentType = imageType(bytes, MAX_MAIL_IMAGE_BYTES);
    if (!["image/png", "image/jpeg", "image/webp"].includes(contentType)) {
      throw new AccountError("Dozwolone formaty: PNG, JPEG i WebP");
    }
    try {
      await requireTokenBudget(ctx.teamId);
      const generated = await mailingFromImage({ bytes, contentType });
      await recordTokens(ctx, survey._id, generated.usage);
      return await storeGeneratedMail(collector, generated);
    } catch (error) {
      throw mailingFailure(error);
    }
  },

  async publish_mailing(ctx, args) {
    const { collector } = await loadEmailCollector(ctx, args);
    try {
      publishCollectorMail(collector);
      await collector.save();
      return { ok: true, published: true, mailingUnpublished: false, subject: collector.emailSubject };
    } catch (error) {
      throw mailingFailure(error);
    }
  },

  async discard_mailing_draft(ctx, args) {
    const { collector } = await loadEmailCollector(ctx, args);
    discardCollectorMail(collector);
    await collector.save();
    return { ok: true, published: false, mailingUnpublished: false };
  },

  async get_results(ctx, args) {
    await requireSurvey(ctx, args.id, "view");
    const bundle = await resultsBundle(ctx.teamId, args.id, filtersFromArgs(args));
    if (!bundle) throw new AccountError("Nie znaleziono ankiety", 404);
    return bundle;
  },

  async list_responses(ctx, args) {
    await requireSurvey(ctx, args.id, "view");
    const page = await responsePage(ctx.teamId, args.id, filtersFromArgs(args), args.page);
    if (!page) throw new AccountError("Nie znaleziono ankiety", 404);
    return page;
  },

  async create_dummy_responses(ctx, args) {
    const survey = await requireSurvey(ctx, args.id, "edit");
    const count = Math.round(Number(args.count));
    if (!Number.isInteger(count) || count < 1 || count > DUMMY_MAX_COUNT) {
      throw new AccountError(`Podaj liczbę od 1 do ${DUMMY_MAX_COUNT}`);
    }
    const dates = completionRange(args.from, args.to);
    if (!dates.ok) throw new AccountError(dates.error);
    if (!mongoose.isValidObjectId(args.collectorId)) throw new AccountError("Wybierz zbieranie", 404);
    const collector = await Collector.findOne({ _id: args.collectorId, surveyId: survey._id, teamId: ctx.teamId });
    if (!collector) throw new AccountError("Nie znaleziono zbierania", 404);
    const plain = survey.toObject();
    if (!(plain.pages || []).length) throw new AccountError("Ankieta nie ma pytań");
    const branches = surveyUsesBranches(plain) ? await activeBranches(ctx.teamId) : [];
    const prepared = attachBranchOptions({ pages: plain.pages || [], variables: plain.variables || [] }, branches);
    const questions = openQuestions(prepared);
    const fields = hiddenFields(prepared);
    let pools = {};
    if (questions.length || fields.length) {
      try {
        await requireTokenBudget(ctx.teamId);
        const generated = await dummyAnswerPools({ questions, fields, language: plain.i18n?.source || "pl" });
        pools = generated.pools;
        await recordTokens(ctx, survey._id, generated.usage);
      } catch (error) {
        throw aiFailure(error);
      }
    }
    const drafted = responseDrafts(prepared, pools, count, Math.random, { from: args.from, to: args.to });
    if (!drafted.ok) throw new AccountError(drafted.error);
    const locale = plain.i18n?.source || "";
    const rows = drafted.drafts.map((draft) => ({
      ...draft,
      surveyId: survey._id,
      teamId: survey.teamId,
      collectorId: collector._id,
      locale,
    }));
    for (let index = 0; index < rows.length; index += DUMMY_INSERT_BATCH) {
      await SurveyResponse.insertMany(rows.slice(index, index + DUMMY_INSERT_BATCH));
    }
    const dummyCount = await SurveyResponse.countDocuments({ surveyId: survey._id, teamId: survey.teamId, source: "dummy" });
    return { created: drafted.drafts.length, dummyCount };
  },

  async delete_dummy_responses(ctx, args) {
    const survey = await requireSurvey(ctx, args.id, "edit");
    const result = await SurveyResponse.deleteMany({ surveyId: survey._id, teamId: survey.teamId, source: "dummy" });
    return { deleted: result.deletedCount || 0, dummyCount: 0 };
  },

  async export_results(ctx, args) {
    await requireSurvey(ctx, args.id, "view");
    const format = args.format === "xlsx" ? "xlsx" : "csv";
    const data = await exportRows(ctx.teamId, args.id, filtersFromArgs(args));
    if (!data) throw new AccountError("Nie znaleziono ankiety", 404);
    const filename = exportFilename(data.survey.title, format);
    if (format === "csv") {
      return {
        attachment: {
          body: toCsv(data.survey, data.rows, data.names),
          contentType: "text/csv; charset=utf-8",
          filename,
        },
      };
    }
    const file = await toXlsx(data.survey, data.rows, data.names, data.summary);
    return {
      attachment: {
        body: file,
        binary: true,
        contentType: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        filename,
      },
    };
  },

  async get_response_media(ctx, args) {
    const survey = await requireSurvey(ctx, args.id, "view");
    const key = String(args.key || "");
    const fileKey = isFileKey(survey._id, key);
    if (!fileKey && !isRecordingKey(survey._id, key)) throw new AccountError("Nie znaleziono nagrania", 404);
    const response = await SurveyResponse.findOne({ surveyId: survey._id, "answers.value.key": key }).select("answers").lean();
    if (fileKey) {
      const file = uploadedFileByKey(response?.answers, key);
      if (!file) throw new AccountError("Nie znaleziono pliku", 404);
      try {
        const stored = await getR2Object(key);
        return {
          inline: {
            body: stored.body,
            contentType: file.contentType || stored.contentType,
            key,
            filename: file.name || "plik",
          },
        };
      } catch {
        throw new AccountError("Nie udało się odczytać pliku", 404);
      }
    }
    const answer = (response?.answers || []).find((item) => item?.value?.key === key);
    if (!answer) throw new AccountError("Nie znaleziono nagrania", 404);
    try {
      const file = await getR2Object(key);
      return { inline: { body: file.body, contentType: answer.value.contentType || file.contentType, key } };
    } catch {
      throw new AccountError("Nie udało się odczytać nagrania", 404);
    }
  },

  async summarize_results(ctx, args) {
    const survey = await requireSurvey(ctx, args.id, "edit");
    const bundle = await resultsBundle(ctx.teamId, args.id, {});
    if (!bundle) throw new AccountError("Nie znaleziono ankiety", 404);
    if (!bundle.total) throw new AccountError("Brak odpowiedzi do podsumowania");
    try {
      await requireTokenBudget(ctx.teamId);
      const generated = await summarizeResults(compactSummary(bundle.survey.title, bundle.summary, bundle.total));
      const text = generated.text;
      await recordTokens(ctx, args.id, generated.usage);
      survey.aiSummary = { text, responseCount: bundle.total, createdAt: new Date().toISOString() };
      survey.markModified("aiSummary");
      await survey.save();
      return { summary: survey.aiSummary };
    } catch (error) {
      throw aiFailure(error);
    }
  },

  async theme_from_logo(ctx, args) {
    const survey = await requireSurvey(ctx, args.id, "edit");
    const logo = editorView(survey).logo;
    const key = String(logo?.key || "");
    if (!key) throw new AccountError("Najpierw wgraj logo");
    try {
      await requireTokenBudget(ctx.teamId);
      const file = await getR2Object(key);
      const generated = await colorsFromLogo({
        bytes: file.body,
        contentType: logo?.contentType || file.contentType,
      });
      await recordTokens(ctx, survey._id, generated.usage);
      return generated.colors;
    } catch (error) {
      throw aiFailure(error);
    }
  },

  async improve_question(ctx, args) {
    const survey = await requireSurvey(ctx, args.id, "edit");
    const question = listQuestions(survey).find((item) => item.id === args.question?.id);
    if (!question) throw new AccountError("Nie znaleziono pytania", 404);
    try {
      await requireTokenBudget(ctx.teamId);
      const generated = await improveQuestion(question);
      await recordTokens(ctx, survey._id, generated.usage);
      return { suggestion: generated.suggestion };
    } catch (error) {
      throw aiFailure(error);
    }
  },

  async list_branch_imports(ctx) {
    const directory = await branchDirectory(ctx.teamId);
    if (!directory) throw new AccountError("Nie znaleziono zespołu", 404);
    return directory;
  },

  async preview_branch_import(ctx, args) {
    const parsed = parseBranchCsv(args.csv);
    if (parsed.error) throw new AccountError(parsed.error);
    const quota = await tokenQuota(ctx.teamId);
    const suggestion = quota.reached
      ? { mapping: heuristicMapping(parsed.headers), source: "heuristic", usage: null }
      : await suggestBranchColumns({ headers: parsed.headers, samples: parsed.samples });
    if (suggestion.usage) await recordTokens(ctx, null, suggestion.usage);
    return {
      filename: cleanFilename(args.filename),
      headers: parsed.headers,
      samples: parsed.samples.slice(0, 5),
      rowCount: parsed.rowCount,
      mapping: suggestion.mapping,
      mappingSource: suggestion.source,
      ...(quota.reached ? { message: ACCOUNT_TOKEN_LIMIT_MESSAGE } : {}),
    };
  },

  async import_branches(ctx, args) {
    const parsed = parseBranchCsv(args.csv);
    if (parsed.error) throw new AccountError(parsed.error);
    const normalized = normalizeMapping(args.mapping, parsed.headers);
    if (normalized.error) throw new AccountError(normalized.error);
    const rows = buildBranchRows(parsed.headers, parsed.rows, normalized.mapping);
    if (!rows.length) throw new AccountError("W pliku nie ma oddziałów z nazwą");
    return teamWrite(async () => {
      const last = await BranchImport.findOne({ teamId: ctx.teamId }).sort({ number: -1 }).select("number").lean();
      const created = await BranchImport.create({
        teamId: ctx.teamId,
        number: (last?.number || 0) + 1,
        filename: cleanFilename(args.filename),
        headers: parsed.headers,
        mapping: normalized.mapping,
        rowCount: rows.length,
        rows,
        authorId: ctx.user.id,
        authorName: ctx.user.name || "",
      });
      await Team.updateOne({ _id: ctx.teamId }, { $set: { activeBranchImportId: created._id } });
      const directory = await branchDirectory(ctx.teamId);
      if (!directory) throw new AccountError("Nie znaleziono zespołu", 404);
      return directory;
    });
  },

  async activate_branch_import(ctx, args) {
    if (!mongoose.isValidObjectId(args.id)) throw new AccountError("Nie znaleziono wersji", 404);
    return teamWrite(async () => {
      const doc = await BranchImport.findOne({ _id: args.id, teamId: ctx.teamId }).select("_id");
      if (!doc) throw new AccountError("Nie znaleziono wersji", 404);
      await Team.updateOne({ _id: ctx.teamId }, { $set: { activeBranchImportId: doc._id } });
      const directory = await branchDirectory(ctx.teamId);
      if (!directory) throw new AccountError("Nie znaleziono zespołu", 404);
      return directory;
    });
  },

  async list_topic_lists(ctx) {
    return { lists: await teamTopicLists(ctx.teamId) };
  },

  async create_topic_list(ctx, args) {
    const name = clampText(args.name, 80);
    if (!name) throw new AccountError("Podaj nazwę listy");
    const topics = cleanTopics(args.topics);
    return teamWrite(async () => {
      const count = await TopicList.countDocuments({ teamId: ctx.teamId });
      if (count >= TOPIC_LIST_LIMIT) throw new AccountError("Zespół może mieć najwyżej 50 list tematów");
      const nameKey = topicListNameKey(name);
      const clash = await TopicList.exists({ teamId: ctx.teamId, nameKey });
      if (clash) throw new AccountError("Taka lista już jest");
      const created = await TopicList.create({ teamId: ctx.teamId, name, nameKey, topics });
      return { list: presentTopicList(created) };
    });
  },

  async update_topic_list(ctx, args) {
    if (!topicListIdOf(args.id)) throw new AccountError("Nie znaleziono listy", 404);
    const name = args.name == null ? null : clampText(args.name, 80);
    if (args.name != null && !name) throw new AccountError("Podaj nazwę listy");
    return teamWrite(async () => {
      const doc = await TopicList.findOne({ _id: args.id, teamId: ctx.teamId });
      if (!doc) throw new AccountError("Nie znaleziono listy", 404);
      if (name) {
        const nameKey = topicListNameKey(name);
        const clash = await TopicList.exists({ teamId: ctx.teamId, nameKey, _id: { $ne: doc._id } });
        if (clash) throw new AccountError("Taka lista już jest");
        doc.name = name;
        doc.nameKey = nameKey;
      }
      if (args.topics != null) doc.topics = cleanTopics(args.topics);
      await doc.save();
      return { list: presentTopicList(doc) };
    });
  },

  async delete_topic_list(ctx, args) {
    if (!topicListIdOf(args.id)) throw new AccountError("Nie znaleziono listy", 404);
    return teamWrite(async () => {
      if (await topicListUsed(ctx.teamId, args.id)) throw new AccountError("Ta lista jest używana w ankiecie");
      const removed = await TopicList.findOneAndDelete({ _id: args.id, teamId: ctx.teamId });
      if (!removed) throw new AccountError("Nie znaleziono listy", 404);
      return { ok: true };
    });
  },

  async list_result_filters(ctx, args) {
    if (args.surveyId) await requireSurvey(ctx, args.surveyId, "view");
    const filters = await listSavedFilters(ctx.teamId, args.surveyId || "");
    if (args.surveyId) return { filters };
    const allowed = new Set(await visibleNodeIds(ctx, "survey"));
    return { filters: filters.filter((filter) => allowed.has(String(filter.surveyId))) };
  },

  async create_result_filter(ctx, args) {
    const survey = await requireSurvey(ctx, args.surveyId, "edit");
    const prepared = await surveyWithBranches(survey);
    const cleaned = cleanCriteria(prepared, args);
    if (cleaned.error) throw new AccountError(cleaned.error);
    const name = clampText(args.name, 80);
    if (!name) throw new AccountError("Podaj nazwę filtra");
    if (cleaned.criteria.collector) {
      const exists = await Collector.exists({ _id: cleaned.criteria.collector, surveyId: survey._id, teamId: ctx.teamId });
      if (!exists) throw new AccountError("Wybierz zbieranie");
    }
    return teamWrite(async () => {
      const count = await ResultFilter.countDocuments({ teamId: ctx.teamId, surveyId: survey._id });
      if (count >= FILTER_LIMIT) throw new AccountError("Ankieta może mieć najwyżej 40 zapisanych filtrów");
      const nameKey = filterNameKey(name);
      const clash = await ResultFilter.exists({ teamId: ctx.teamId, surveyId: survey._id, nameKey });
      if (clash) throw new AccountError("Taki filtr już jest");
      let created;
      try {
        created = await ResultFilter.create({ teamId: ctx.teamId, surveyId: survey._id, name, nameKey, ...cleaned.criteria });
      } catch (error) {
        if (error?.code === 11000) throw new AccountError("Taki filtr już jest");
        throw error;
      }
      const collectorName = cleaned.criteria.collector
        ? (await Collector.findById(cleaned.criteria.collector).select("name").lean())?.name || ""
        : "";
      return { filter: decorateSavedFilter(created, prepared, collectorName) };
    });
  },

  async update_result_filter(ctx, args) {
    if (!mongoose.isValidObjectId(args.id)) throw new AccountError("Nie znaleziono filtra", 404);
    return teamWrite(async () => {
      const doc = await ResultFilter.findOne({ _id: args.id, teamId: ctx.teamId });
      if (!doc) throw new AccountError("Nie znaleziono filtra", 404);
      if (args.name != null) {
        const name = clampText(args.name, 80);
        if (!name) throw new AccountError("Podaj nazwę filtra");
        const nameKey = filterNameKey(name);
        const clash = await ResultFilter.exists({ teamId: ctx.teamId, surveyId: doc.surveyId, nameKey, _id: { $ne: doc._id } });
        if (clash) throw new AccountError("Taki filtr już jest");
        doc.name = name;
        doc.nameKey = nameKey;
      }
      const touches = ["clauses", "collector", "from", "to", "op"].some((key) => args[key] != null);
      let prepared = null;
      if (!touches) await requireSurvey(ctx, doc.surveyId, "edit");
      if (touches) {
        const survey = await requireSurvey(ctx, doc.surveyId, "edit");
        prepared = await surveyWithBranches(survey);
        const cleaned = cleanCriteria(prepared, {
          collector: args.collector != null ? args.collector : doc.collector,
          from: args.from != null ? args.from : doc.from,
          to: args.to != null ? args.to : doc.to,
          op: args.op != null ? args.op : doc.op,
          clauses: args.clauses != null ? args.clauses : doc.clauses,
        });
        if (cleaned.error) throw new AccountError(cleaned.error);
        if (cleaned.criteria.collector) {
          const exists = await Collector.exists({ _id: cleaned.criteria.collector, surveyId: survey._id, teamId: ctx.teamId });
          if (!exists) throw new AccountError("Wybierz zbieranie");
        }
        doc.collector = cleaned.criteria.collector;
        doc.from = cleaned.criteria.from;
        doc.to = cleaned.criteria.to;
        doc.op = cleaned.criteria.op;
        doc.clauses = cleaned.criteria.clauses;
        doc.markModified("clauses");
      }
      try {
        await doc.save();
      } catch (error) {
        if (error?.code === 11000) throw new AccountError("Taki filtr już jest");
        throw error;
      }
      if (!prepared) {
        const survey = await requireSurvey(ctx, doc.surveyId, "edit");
        prepared = await surveyWithBranches(survey);
      }
      const collectorName = doc.collector ? (await Collector.findById(doc.collector).select("name").lean())?.name || "" : "";
      return { filter: decorateSavedFilter(doc, prepared, collectorName) };
    });
  },

  async delete_result_filter(ctx, args) {
    if (!mongoose.isValidObjectId(args.id)) throw new AccountError("Nie znaleziono filtra", 404);
    return teamWrite(async () => {
      const removed = await ResultFilter.findOne({ _id: args.id, teamId: ctx.teamId });
      if (!removed) throw new AccountError("Nie znaleziono filtra", 404);
      await requireSurvey(ctx, removed.surveyId, "edit");
      await removed.deleteOne();
      return { ok: true };
    });
  },

  async list_dashboards(ctx) {
    const data = await listDashboards(ctx.teamId);
    const allowed = new Set(await visibleNodeIds(ctx, "dashboard"));
    return { items: data.items.filter((item) => allowed.has(item.id)) };
  },

  async dashboard_properties(ctx) {
    const allowed = new Set(await visibleNodeIds(ctx, "survey"));
    return dashboardProperties(ctx.teamId, allowed);
  },

  async query_dashboard(ctx, args) {
    const allowed = new Set(await visibleNodeIds(ctx, "survey"));
    return assertResult(await queryDashboard(ctx.teamId, args, allowed));
  },

  async create_dashboard(ctx, args) {
    const place = await folderPlacement(ctx, args.folderId);
    if (Array.isArray(args.widgets) && args.widgets.length) {
      const allowed = new Set(await visibleNodeIds(ctx, "survey"));
      for (const surveyId of collectSurveyIds(args.widgets)) {
        if (!allowed.has(surveyId)) throw new AccountError("Nie znaleziono ankiety", 404);
      }
    }
    return assertResult(await createDashboard(ctx.teamId, ctx.user.id, { ...args, folderId: place.folderId, position: place.position }));
  },

  async get_dashboard(ctx, args) {
    if ((await nodeAccess(ctx, "dashboard", args.id)) === "none") throw new AccountError("Nie znaleziono dashboardu", 404);
    return assertResult(await getDashboard(ctx.teamId, args.id));
  },

  async update_dashboard(ctx, args) {
    if ((await nodeAccess(ctx, "dashboard", args.id)) !== "edit") throw new AccountError("Nie znaleziono dashboardu", 404);
    const allowed = new Set(await visibleNodeIds(ctx, "survey"));
    return assertResult(await updateDashboard(ctx.teamId, args.id, args, { allowedSurveyIds: allowed }));
  },

  async delete_dashboard(ctx, args) {
    if ((await nodeAccess(ctx, "dashboard", args.id)) !== "edit") throw new AccountError("Nie znaleziono dashboardu", 404);
    return assertResult(await deleteDashboard(ctx.teamId, args.id));
  },

  async list_library(ctx, args) {
    return listLibrary(ctx, args.folderId || "");
  },

  async create_folder(ctx, args) {
    return createFolder(ctx, args);
  },

  async rename_folder(ctx, args) {
    return renameFolder(ctx, args.id, args.name);
  },

  async delete_folder(ctx, args) {
    return deleteFolder(ctx, args.id);
  },

  async move_node(ctx, args) {
    return moveNode(ctx, args);
  },

  async get_node_access(ctx, args) {
    return getNodeAccess(ctx, args.type, args.id);
  },

  async save_node_access(ctx, args) {
    return saveNodeAccess(ctx, args);
  },

  async request_limit_unlock(ctx, args) {
    const kind = String(args.kind || "");
    if (!["email", "tokens", "both"].includes(kind)) throw new AccountError("Podaj rodzaj limitu");
    const key = `${ctx.teamId}:${kind}`;
    const now = Date.now();
    if (now - (limitUnlockAt.get(key) || 0) < 2 * 60 * 1000) {
      return { ok: true, message: "Daliśmy znać. Odezwiemy się w sprawie limitu." };
    }
    const [emails, tokens] = await Promise.all([emailQuota(ctx.teamId), tokenQuota(ctx.teamId)]);
    const sent = await notifyChat(
      limitUnlockNotice({
        kind,
        name: ctx.user?.name,
        email: ctx.user?.email,
        teamName: ctx.teamName,
        emailsUsed: emails.used,
        emailLimit: emails.limit,
        tokensUsed: tokens.used,
        tokenLimit: tokens.limit,
      }),
    );
    if (!sent) throw new AccountError("Nie udało się wysłać prośby. Spróbuj ponownie.", 502);
    limitUnlockAt.set(key, now);
    return { ok: true, message: "Daliśmy znać. Odezwiemy się w sprawie limitu." };
  },

  async get_usage(ctx, args) {
    const teamId = memberTeamId(ctx, args.teamId);
    const surveyId = String(args.surveyId || "");
    const team = (ctx.teams || []).find((item) => item.id === teamId);
    if (surveyId && surveyId !== "none") {
      await requireSurvey({ ...ctx, teamId, role: team?.role || ctx.role }, surveyId, "view");
    }
    return usageReport({ teamId, surveyId, from: args.from || "", to: args.to || "" });
  },
};

function assertAccess(operation, ctx) {
  if (operation.auth === "public") return;
  if (!ctx) throw new AccountError("Wymagane logowanie", 401);
  if (operation.auth === "owner" && ctx.role !== "owner") throw new AccountError("Brak uprawnień", 403);
  if (operation.auth === "write" && !WRITE_ROLES.includes(ctx.role)) throw new AccountError("Brak uprawnień", 403);
}

function memberTeamId(ctx, requested) {
  const teamId = String(requested || ctx.teamId || "");
  if (!teamId) throw new AccountError("Nie znaleziono zespołu", 404);
  if (ctx.apiKeyId && teamId !== String(ctx.teamId)) throw new AccountError("Brak uprawnień", 403);
  if (!(ctx.teams || []).some((team) => team.id === teamId)) throw new AccountError("Brak uprawnień", 403);
  return teamId;
}

function surveyIdFrom(operation, args) {
  if (!String(operation?.path || "").includes("/surveys/{id}")) return null;
  const id = args?.id;
  return mongoose.isValidObjectId(id) ? id : null;
}

async function recordTokens(ctx, surveyId, usage) {
  if (!usage?.tokens) return;
  await recordUsage({
    teamId: ctx.teamId,
    userId: ctx.user?.id,
    surveyId,
    tokens: usage.tokens,
    promptTokens: usage.promptTokens,
    completionTokens: usage.completionTokens,
  });
}

export async function runOperation(name, ctx, args) {
  const operation = operationByName(name);
  const handler = handlers[name];
  if (!operation || !handler) throw new AccountError("Nieznana operacja", 404);
  assertAccess(operation, ctx);
  const result = await handler(ctx, args || {});
  if (name !== "get_usage" && ctx?.teamId) {
    await recordUsage({
      teamId: ctx.teamId,
      userId: ctx.user?.id,
      surveyId: surveyIdFrom(operation, args),
      apiOperations: 1,
    });
  }
  return result;
}
