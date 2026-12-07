import mongoose from "mongoose";
import { defaultTheme } from "@/lib/theme";

const { Schema } = mongoose;

function model(name, schema) {
  const existing = mongoose.models[name];
  // W dev mongoose zostawia pierwszy model. Bez podmiany nowe pola nie zapisują się do restartu serwera.
  if (existing && process.env.NODE_ENV !== "production") {
    const smtpPass = existing.schema.path("smtp.passEnc");
    const collectorType = existing.schema.path("type");
    const stale =
      (name === "SurveyResponse" && (!existing.schema.path("params") || !existing.schema.path("locale") || !existing.schema.path("attributes") || !existing.schema.path("source") || !existing.schema.indexes().some((item) => item[0]?.teamId === 1 && item[0]?.completedAt === -1))) ||
      (name === "Dashboard" && (!existing.schema.path("widgets") || !existing.schema.path("folderId"))) ||
      (name === "Recipient" && (!existing.schema.path("searchTokens") || !existing.schema.path("contactId") || !existing.schema.path("reminderCount") || !existing.schema.path("startedAt") || !existing.schema.path("draftAnswers"))) ||
      (name === "Contact" && !existing.schema.path("searchTokens")) ||
      (name === "AttributeKey" && !existing.schema.path("key")) ||
      (name === "Survey" && (!existing.schema.path("draft") || !existing.schema.path("logo.key") || !existing.schema.path("i18n") || !existing.schema.path("versioning") || !existing.schema.path("folderId"))) ||
      (name === "SurveyRevision" && (!existing.schema.path("contentHash") || !existing.schema.path("i18n") || !existing.schema.path("logo"))) ||
      (name === "Team" && (!existing.schema.path("smtp") || smtpPass?.options?.select !== false || !existing.schema.path("activeBranchImportId") || !existing.schema.path("emailsSent") || !existing.schema.path("tokensUsed"))) ||
      (name === "ApiKey" && !existing.schema.path("hash")) ||
      (name === "Session" && !existing.schema.path("lastSeenAt")) ||
      (name === "UsageDay" && (!existing.schema.path("apiOperations") || !existing.schema.path("storageBytes"))) ||
      (name === "Collector" && (!existing.schema.path("widget") || !existing.schema.path("accessMode") || !collectorType?.enumValues?.includes("widget"))) ||
      (name === "ResultFilter" && (!existing.schema.path("clauses") || !existing.schema.path("nameKey") || !existing.schema.path("op"))) ||
      (name === "User" && !existing.schema.path("locale"));
    if (stale) mongoose.deleteModel(name);
  }
  return mongoose.models[name] || mongoose.model(name, schema);
}

const userSchema = new Schema(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    passwordHash: { type: String, required: true },
    name: { type: String, required: true, trim: true },
    locale: { type: String, enum: ["en", "pl"], default: "en" },
  },
  { timestamps: true }
);

const teamSchema = new Schema(
  {
    name: { type: String, required: true, trim: true },
    ownerId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    smtp: {
      host: { type: String, default: "" },
      port: { type: Number, default: null },
      user: { type: String, default: "" },
      passEnc: { type: String, default: "", select: false },
      from: { type: String, default: "" },
    },
    activeBranchImportId: { type: Schema.Types.ObjectId, ref: "BranchImport", default: null },
    emailsSent: { type: Number, default: 0 },
    tokensUsed: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const membershipSchema = new Schema(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    teamId: { type: Schema.Types.ObjectId, ref: "Team", required: true },
    role: { type: String, enum: ["owner", "editor", "viewer"], required: true },
  },
  { timestamps: true }
);
membershipSchema.index({ userId: 1, teamId: 1 }, { unique: true });

const inviteSchema = new Schema(
  {
    teamId: { type: Schema.Types.ObjectId, ref: "Team", required: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    role: { type: String, enum: ["editor", "viewer"], required: true },
    token: { type: String, required: true, unique: true },
    status: { type: String, enum: ["pending", "accepted", "revoked"], default: "pending" },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

const sessionSchema = new Schema({
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
  activeTeamId: { type: Schema.Types.ObjectId, ref: "Team" },
  expiresAt: { type: Date, required: true },
  lastSeenAt: { type: Date, default: null },
});

const surveySchema = new Schema(
  {
    teamId: { type: Schema.Types.ObjectId, ref: "Team", required: true, index: true },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    folderId: { type: Schema.Types.ObjectId, ref: "Folder", default: null },
    position: { type: Number, default: 0 },
    title: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    status: { type: String, enum: ["draft", "open", "closed"], default: "open" },
    theme: { type: Schema.Types.Mixed, default: defaultTheme },
    pages: { type: Schema.Types.Mixed, default: [] },
    variables: { type: Schema.Types.Mixed, default: [] },
    aiSummary: { type: Schema.Types.Mixed, default: null },
    draft: { type: Schema.Types.Mixed, default: null },
    logo: {
      key: { type: String, default: "" },
      contentType: { type: String, default: "" },
      updatedAt: { type: Date, default: null },
    },
    draftPreviewToken: { type: String },
    publishedRevisionId: { type: Schema.Types.ObjectId, default: null },
    versioning: { type: Boolean, default: true },
    i18n: {
      source: { type: String, default: "en" },
      locales: { type: [String], default: () => ["en"] },
      translations: { type: Schema.Types.Mixed, default: () => ({}) },
    },
  },
  { timestamps: true }
);
surveySchema.index({ draftPreviewToken: 1 }, { unique: true, sparse: true });
surveySchema.index({ teamId: 1, folderId: 1, position: 1 });

const revisionSchema = new Schema(
  {
    surveyId: { type: Schema.Types.ObjectId, ref: "Survey", required: true },
    teamId: { type: Schema.Types.ObjectId, ref: "Team", required: true },
    number: { type: Number, required: true },
    title: { type: String, required: true },
    description: { type: String, default: "" },
    pages: { type: Schema.Types.Mixed, default: [] },
    variables: { type: Schema.Types.Mixed, default: [] },
    theme: { type: Schema.Types.Mixed, default: {} },
    i18n: { type: Schema.Types.Mixed },
    logo: { type: Schema.Types.Mixed },
    contentHash: { type: String, required: true },
    summary: { type: String, default: "" },
    authorId: { type: Schema.Types.ObjectId, ref: "User" },
    authorName: { type: String, default: "" },
    previewToken: { type: String, required: true, unique: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
revisionSchema.index({ surveyId: 1, number: 1 }, { unique: true });

const collectorSchema = new Schema(
  {
    surveyId: { type: Schema.Types.ObjectId, ref: "Survey", required: true, index: true },
    teamId: { type: Schema.Types.ObjectId, ref: "Team", required: true },
    type: { type: String, enum: ["link", "email", "embed", "widget"], required: true },
    name: { type: String, required: true },
    slug: { type: String, required: true, unique: true },
    subdomain: { type: String },
    status: { type: String, enum: ["active", "closed"], default: "active" },
    password: { type: String, default: "" },
    responseLimit: { type: Number, default: null },
    closeAt: { type: Date, default: null },
    emailSubject: { type: String, default: "" },
    emailBody: { type: String, default: "" },
    emailHtml: { type: String, default: "" },
    emailSubjectDraft: { type: String, default: "" },
    emailHtmlDraft: { type: String, default: "" },
    emailDesignDraft: { type: String, default: "" },
    accessMode: { type: String, enum: ["once", "resume"], default: "resume" },
    sendAt: { type: Date, default: null },
    armedAt: { type: Date, default: null },
    embeddedQuestion: { type: Boolean, default: false },
    followupsEnabled: { type: Boolean, default: false },
    followups: { type: Schema.Types.Mixed, default: () => [] },
    widget: { type: Schema.Types.Mixed },
  },
  { timestamps: true }
);
collectorSchema.index({ subdomain: 1 }, { unique: true, sparse: true });

const recipientSchema = new Schema(
  {
    collectorId: { type: Schema.Types.ObjectId, ref: "Collector", required: true },
    surveyId: { type: Schema.Types.ObjectId, ref: "Survey", required: true },
    teamId: { type: Schema.Types.ObjectId, ref: "Team", required: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    token: { type: String, required: true, unique: true },
    status: { type: String, enum: ["pending", "sent", "opened", "rejected", "started", "completed"], default: "pending" },
    sentAt: { type: Date, default: null },
    openedAt: { type: Date, default: null },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    codeUsedAt: { type: Date, default: null },
    rejectReason: { type: String, default: "" },
    providerId: { type: String, default: "" },
    sentWaves: { type: [Number], default: [] },
    lastWaveAt: { type: Date, default: null },
    queuedWave: { type: Number, default: null },
    claimUntil: { type: Date, default: null },
    followupHoldUntil: { type: Date, default: null },
    sessionNonce: { type: String, default: "" },
    draftAnswers: { type: Schema.Types.Mixed, default: null },
    draftPageId: { type: String, default: "" },
    draftUpdatedAt: { type: Date, default: null },
    contactId: { type: Schema.Types.ObjectId, ref: "Contact", default: null },
    attributes: { type: Schema.Types.Mixed, default: () => ({}) },
    searchTokens: { type: [String], default: [] },
    reminderCount: { type: Number, default: 0 },
    lastRemindedAt: { type: Date, default: null },
  },
  { timestamps: true }
);
recipientSchema.index({ collectorId: 1, email: 1 }, { unique: true });
recipientSchema.index({ collectorId: 1, status: 1, email: 1 });
recipientSchema.index({ collectorId: 1, searchTokens: 1 });
recipientSchema.index({ collectorId: 1, status: 1, lastRemindedAt: 1 });
recipientSchema.index({ collectorId: 1, status: 1, claimUntil: 1 });
recipientSchema.index({ providerId: 1 }, { sparse: true });
recipientSchema.index({ teamId: 1, email: 1 });
recipientSchema.index({ surveyId: 1, status: 1 });

const responseSchema = new Schema(
  {
    surveyId: { type: Schema.Types.ObjectId, ref: "Survey", required: true },
    teamId: { type: Schema.Types.ObjectId, ref: "Team", required: true },
    collectorId: { type: Schema.Types.ObjectId, ref: "Collector", required: true },
    recipientId: { type: Schema.Types.ObjectId, ref: "Recipient", default: null },
    recipientEmail: { type: String, default: "" },
    attributes: { type: Schema.Types.Mixed, default: () => ({}) },
    answers: { type: Schema.Types.Mixed, default: [] },
    params: { type: Schema.Types.Mixed, default: () => ({}) },
    path: { type: Schema.Types.Mixed, default: [] },
    startedAt: { type: Date, required: true },
    completedAt: { type: Date, required: true },
    durationMs: { type: Number, default: 0 },
    locale: { type: String, default: "" },
    status: { type: String, default: "completed" },
    source: { type: String, default: "" },
  },
  { timestamps: true }
);
responseSchema.index({ surveyId: 1, completedAt: -1 });
responseSchema.index({ teamId: 1, completedAt: -1 });
responseSchema.index({ collectorId: 1 });
responseSchema.index({ surveyId: 1, source: 1 });

const apiKeySchema = new Schema(
  {
    teamId: { type: Schema.Types.ObjectId, ref: "Team", required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
    name: { type: String, required: true, trim: true },
    prefix: { type: String, required: true },
    hash: { type: String, required: true, unique: true },
    lastUsedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

const usageDaySchema = new Schema({
  teamId: { type: Schema.Types.ObjectId, ref: "Team", required: true },
  surveyId: { type: Schema.Types.ObjectId, ref: "Survey", default: null },
  day: { type: String, required: true },
  tokens: { type: Number, default: 0 },
  promptTokens: { type: Number, default: 0 },
  completionTokens: { type: Number, default: 0 },
  surveysSent: { type: Number, default: 0 },
  emailsSent: { type: Number, default: 0 },
  apiOperations: { type: Number, default: 0 },
  storageBytes: { type: Number, default: 0 },
});
usageDaySchema.index({ teamId: 1, day: 1, surveyId: 1 }, { unique: true });

const memberUsageDaySchema = new Schema({
  teamId: { type: Schema.Types.ObjectId, ref: "Team", required: true },
  userId: { type: Schema.Types.ObjectId, ref: "User", required: true },
  surveyId: { type: Schema.Types.ObjectId, ref: "Survey", default: null },
  day: { type: String, required: true },
  tokens: { type: Number, default: 0 },
  promptTokens: { type: Number, default: 0 },
  completionTokens: { type: Number, default: 0 },
  surveysSent: { type: Number, default: 0 },
  emailsSent: { type: Number, default: 0 },
  apiOperations: { type: Number, default: 0 },
  storageBytes: { type: Number, default: 0 },
});
memberUsageDaySchema.index({ teamId: 1, userId: 1, day: 1, surveyId: 1 }, { unique: true });

const branchImportSchema = new Schema(
  {
    teamId: { type: Schema.Types.ObjectId, ref: "Team", required: true, index: true },
    number: { type: Number, required: true },
    filename: { type: String, default: "" },
    headers: { type: [String], default: [] },
    mapping: { type: Schema.Types.Mixed, default: {} },
    rowCount: { type: Number, default: 0 },
    rows: { type: Schema.Types.Mixed, default: [] },
    authorId: { type: Schema.Types.ObjectId, ref: "User" },
    authorName: { type: String, default: "" },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
branchImportSchema.index({ teamId: 1, number: 1 }, { unique: true });

const contactSchema = new Schema(
  {
    teamId: { type: Schema.Types.ObjectId, ref: "Team", required: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    attributes: { type: Schema.Types.Mixed, default: () => ({}) },
    searchTokens: { type: [String], default: [] },
  },
  { timestamps: true }
);
contactSchema.index({ teamId: 1, email: 1 }, { unique: true });
contactSchema.index({ teamId: 1, searchTokens: 1 });

const attributeKeySchema = new Schema(
  {
    teamId: { type: Schema.Types.ObjectId, ref: "Team", required: true },
    key: { type: String, required: true, trim: true },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);
attributeKeySchema.index({ teamId: 1, key: 1 }, { unique: true });

const topicListSchema = new Schema(
  {
    teamId: { type: Schema.Types.ObjectId, ref: "Team", required: true },
    name: { type: String, required: true, trim: true },
    nameKey: { type: String, required: true },
    topics: { type: Schema.Types.Mixed, default: [] },
  },
  { timestamps: true }
);
topicListSchema.index({ teamId: 1, nameKey: 1 }, { unique: true });

const resultFilterSchema = new Schema(
  {
    teamId: { type: Schema.Types.ObjectId, ref: "Team", required: true },
    surveyId: { type: Schema.Types.ObjectId, ref: "Survey", required: true },
    name: { type: String, required: true, trim: true },
    nameKey: { type: String, required: true },
    collector: { type: String, default: "" },
    from: { type: String, default: "" },
    to: { type: String, default: "" },
    op: { type: String, enum: ["and", "or"], default: "and" },
    clauses: { type: Schema.Types.Mixed, default: [] },
  },
  { timestamps: true }
);
resultFilterSchema.index({ teamId: 1, surveyId: 1, nameKey: 1 }, { unique: true });

const dashboardSchema = new Schema(
  {
    teamId: { type: Schema.Types.ObjectId, ref: "Team", required: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
    folderId: { type: Schema.Types.ObjectId, ref: "Folder", default: null },
    position: { type: Number, default: 0 },
    range: { type: Schema.Types.Mixed, default: () => ({ preset: "30d", from: "", to: "" }) },
    widgets: { type: Schema.Types.Mixed, default: [] },
  },
  { timestamps: true }
);
dashboardSchema.index({ teamId: 1, updatedAt: -1 });
dashboardSchema.index({ teamId: 1, folderId: 1, position: 1 });

const folderSchema = new Schema(
  {
    teamId: { type: Schema.Types.ObjectId, ref: "Team", required: true },
    parentId: { type: Schema.Types.ObjectId, ref: "Folder", default: null },
    name: { type: String, required: true, trim: true },
    position: { type: Number, default: 0 },
    createdBy: { type: Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);
folderSchema.index({ teamId: 1, parentId: 1, position: 1 });

const accessGrantSchema = new Schema(
  {
    teamId: { type: Schema.Types.ObjectId, ref: "Team", required: true },
    nodeType: { type: String, enum: ["folder", "survey", "dashboard"], required: true },
    nodeId: { type: Schema.Types.ObjectId, required: true },
    subjectType: { type: String, enum: ["user", "team"], required: true },
    subjectId: { type: Schema.Types.ObjectId, ref: "User", default: null },
    mode: { type: String, enum: ["edit", "view"], required: true },
  },
  { timestamps: true }
);
accessGrantSchema.index({ teamId: 1, nodeType: 1, nodeId: 1, subjectType: 1, subjectId: 1 }, { unique: true });

export const User = model("User", userSchema);
export const Team = model("Team", teamSchema);
export const Membership = model("Membership", membershipSchema);
export const Invite = model("Invite", inviteSchema);
export const Session = model("Session", sessionSchema);
export const Survey = model("Survey", surveySchema);
export const SurveyRevision = model("SurveyRevision", revisionSchema);
export const Collector = model("Collector", collectorSchema);
export const Recipient = model("Recipient", recipientSchema);
export const SurveyResponse = model("SurveyResponse", responseSchema);
export const ApiKey = model("ApiKey", apiKeySchema);
export const UsageDay = model("UsageDay", usageDaySchema);
export const MemberUsageDay = model("MemberUsageDay", memberUsageDaySchema);
export const BranchImport = model("BranchImport", branchImportSchema);
export const Contact = model("Contact", contactSchema);
export const AttributeKey = model("AttributeKey", attributeKeySchema);
export const TopicList = model("TopicList", topicListSchema);
export const ResultFilter = model("ResultFilter", resultFilterSchema);
export const Dashboard = model("Dashboard", dashboardSchema);
export const Folder = model("Folder", folderSchema);
export const AccessGrant = model("AccessGrant", accessGrantSchema);
