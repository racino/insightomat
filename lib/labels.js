import { normalizeLocale, translate } from "@/lib/locale";

export const QUESTION_TYPES = [
  { id: "single", label: "Single choice", description: "One answer from a list." },
  { id: "multi", label: "Multiple choice", description: "Several answers from a list." },
  { id: "dropdown", label: "Dropdown", description: "One answer from a dropdown." },
  { id: "branch", label: "Choose a branch", description: "A branch from the company directory." },
  { id: "short_text", label: "Short text", description: "A short answer on one line." },
  { id: "long_text", label: "Long text", description: "A longer answer." },
  { id: "probe", label: "AI follow-up", description: "Asks again when the answer is too short." },
  { id: "rating", label: "Rating", description: "A star rating." },
  { id: "nps", label: "NPS", description: "A scale from 0 to 10." },
  { id: "matrix", label: "Matrix", description: "The same answers for several rows." },
  { id: "ranking", label: "Ranking", description: "Order the options from most important." },
  { id: "maxdiff", label: "MaxDiff", description: "The most and least important trait." },
  { id: "date", label: "Date", description: "A date." },
  { id: "email", label: "Email", description: "An email address." },
  { id: "number", label: "Number", description: "A numeric answer." },
  { id: "audio", label: "Audio", description: "A voice recording." },
  { id: "video", label: "Video", description: "A video recording." },
  { id: "file", label: "File", description: "A file upload." },
  { id: "html", label: "HTML", description: "Custom HTML, CSS and JavaScript." },
  { id: "text", label: "Paragraph", description: "A title and description on the page." },
];

export const TYPE_IDS = new Set(QUESTION_TYPES.map((item) => item.id));

export function isContentBlock(type) {
  return type === "html" || type === "text";
}
export const CHOICE_TYPES = new Set(["single", "multi", "dropdown", "ranking"]);

export const ROLE_LABELS = {
  owner: "Owner",
  editor: "Editor",
  viewer: "Viewer",
};

export const STATUS_LABELS = {
  draft: "Off",
  open: "On",
  closed: "Off",
};

export const RECIPIENT_LABELS = {
  pending: "Not sent",
  sent: "Sent",
  opened: "Opened",
  rejected: "Rejected",
  started: "Started",
  completed: "Completed",
};

export const CAMPAIGN_PHASES = {
  draft: "Draft",
  scheduled: "Scheduled",
  sending: "Sending",
  sent: "Sent out",
  paused: "Paused",
};

export const COLLECTOR_LABELS = {
  link: "Link",
  email: "Email",
  embed: "Iframe",
  widget: "Widget",
};

export function typeLabel(type, locale = "en") {
  return translate(locale, QUESTION_TYPES.find((item) => item.id === type)?.label || "Question");
}

export function statusLabel(status, locale = "en") {
  return translate(locale, STATUS_LABELS[status] || status);
}

export function roleLabel(role, locale = "en") {
  return translate(locale, ROLE_LABELS[role] || role);
}

export function recipientLabel(status, locale = "en") {
  return translate(locale, RECIPIENT_LABELS[status] || status);
}

export function campaignPhaseLabel(phase, locale = "en") {
  return translate(locale, CAMPAIGN_PHASES[phase] || phase);
}

export function formatDate(value, locale = "en") {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const tag = normalizeLocale(locale) === "pl" ? "pl-PL" : "en-GB";
  return new Intl.DateTimeFormat(tag, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}
