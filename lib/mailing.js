import sanitizeHtml from "sanitize-html";
import { plainAttributes } from "@/lib/contacts";
import { defaultEmailBody, defaultEmailSubject, fillTemplate, mailHtml } from "@/lib/mail";
import { ensureSurveyLink, hasSurveyLink } from "@/lib/mailQuestion";
import { clampText, escapeHtml } from "@/lib/text";

export const MAIL_HTML_LIMIT = 100_000;
export const MAIL_DESIGN_LIMIT = 500_000;
export const MAX_MAIL_IMAGE_BYTES = 4_000_000;

const LINK_TOKEN = "https://mailing.invalid/link-token";
const TITLE_TOKEN = "ANKIETATOKEN9F3C2A";

const ALLOWED_TAGS = [
  "a", "b", "blockquote", "br", "center", "col", "colgroup", "div", "em", "font", "h1", "h2", "h3", "h4",
  "hr", "i", "img", "li", "ol", "p", "small", "span", "strong", "sub", "sup", "table", "tbody", "td",
  "tfoot", "th", "thead", "tr", "u", "ul",
];

function unwrapPlaceholders(value) {
  return String(value || "")
    .replace(/&#123;&#123;\s*([^{}]+?)\s*&#125;&#125;/gi, (_, key) => `{{${key.trim()}}}`)
    .replace(/&#x7b;&#x7b;\s*([^{}]+?)\s*&#x7d;&#x7d;/gi, (_, key) => `{{${key.trim()}}}`)
    .replace(/%7B%7B\s*([^{}%]+?)\s*%7D%7D/gi, (_, key) => `{{${key.trim()}}}`);
}

function protectPlaceholders(value) {
  return unwrapPlaceholders(value).replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (_, raw) => {
    const key = String(raw || "").trim();
    if (key === "link") return LINK_TOKEN;
    if (key === "ankieta") return TITLE_TOKEN;
    return `MAILATTR${encodeURIComponent(key)}ENDATTR`;
  });
}

function restorePlaceholders(value) {
  return String(value || "")
    .replaceAll(LINK_TOKEN, "{{link}}")
    .replaceAll(TITLE_TOKEN, "{{ankieta}}")
    .replace(/MAILATTR([A-Za-z0-9._~%-]*)ENDATTR/g, (_, encoded) => {
      try {
        const key = decodeURIComponent(encoded);
        return key ? `{{${key}}}` : "";
      } catch {
        return "";
      }
    });
}

function replaceCssUrls(css) {
  let out = "";
  let index = 0;
  const lower = css.toLowerCase();
  while (index < css.length) {
    const start = lower.indexOf("url(", index);
    if (start < 0) {
      out += css.slice(index);
      break;
    }
    out += css.slice(index, start);
    let cursor = start + 4;
    let depth = 1;
    while (cursor < css.length && depth > 0) {
      const char = css[cursor];
      if (char === "(") depth += 1;
      else if (char === ")") depth -= 1;
      cursor += 1;
    }
    const inside = css.slice(start + 4, Math.max(start + 4, cursor - 1));
    const url = inside.trim().replace(/&quot;/gi, "").replace(/^['"]|['"]$/g, "").trim();
    out += /^https:\/\//i.test(url) ? `url("${url.replace(/"/g, "")}")` : "none";
    index = depth === 0 ? cursor : css.length;
  }
  return out;
}

function stripDangerousCss(css) {
  const withoutImport = String(css || "")
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/@import[^;]*;?/gi, "");
  return replaceCssUrls(withoutImport)
    .replace(/expression/gi, "")
    .replace(/javascript\s*:/gi, "")
    .replace(/-moz-binding/gi, "")
    .replace(/behavior/gi, "");
}

function cleanStyleAttributes(html) {
  return html.replace(/style=(["'])([\s\S]*?)\1/gi, (_, quote, css) => `style=${quote}${stripDangerousCss(css)}${quote}`);
}

function httpsBackground(tagName, attribs) {
  if (attribs.background && !/^https:\/\//i.test(attribs.background)) delete attribs.background;
  return { tagName, attribs };
}

export function sanitizeMailHtml(value) {
  const raw = String(value ?? "");
  if (raw.length > MAIL_HTML_LIMIT * 2) throw new Error("HTML mailingu jest za długi");
  const clean = sanitizeHtml(protectPlaceholders(raw), {
    allowedTags: ALLOWED_TAGS,
    allowedAttributes: {
      "*": ["style", "align", "width", "height", "valign", "bgcolor", "class", "id", "role", "cellpadding", "cellspacing", "border", "colspan", "rowspan"],
      a: ["href", "title", "target", "name"],
      img: ["src", "alt", "width", "height"],
      td: ["background"],
      th: ["background"],
      table: ["background"],
    },
    allowedSchemes: ["http", "https", "mailto"],
    allowProtocolRelative: false,
    exclusiveFilter: (frame) => frame.tag === "img" && !String(frame.attribs?.src || "").startsWith("https://"),
    transformTags: {
      td: httpsBackground,
      th: httpsBackground,
      table: httpsBackground,
    },
  });
  const restored = cleanStyleAttributes(restorePlaceholders(clean)).trim();
  if (restored.length > MAIL_HTML_LIMIT) throw new Error("HTML mailingu jest za długi");
  return restored;
}

export function legacyTemplateHtml(body) {
  const source = String(body || "").trim() || defaultEmailBody();
  const paragraphs = source.split(/\n+/).map((line) => line.trim()).filter(Boolean);
  return mailHtml({
    title: "{{ankieta}}",
    paragraphs,
    link: "{{link}}",
    linkLabel: "Wypełnij ankietę",
  });
}

export { ensureSurveyLink, hasSurveyLink, surveyButtonHtml } from "@/lib/mailQuestion";

export function mailingHasEntry(html) {
  return hasSurveyLink(html) || /\{\{\s*pierwsze_pytanie\s*\}\}/.test(String(html || ""));
}

export function htmlToText(html) {
  const text = String(html || "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h1|h2|h3|h4|tr|li|table)>/gi, "\n")
    .replace(/<a\b([^>]*)>([\s\S]*?)<\/a>/gi, (_, attrs, label) => {
      const href = /href="([^"]*)"/i.exec(attrs)?.[1] || "";
      const name = label.replace(/<[^>]+>/g, "").replace(/&nbsp;/g, " ").trim();
      if (!href || href === name) return name || href;
      return name ? `${name} (${href})` : href;
    })
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  const withLink = text.includes("{{link}}") ? text : `${text}\n\n{{link}}`.trim();
  return withLink.slice(0, 5000);
}

export function publishedMail(collector) {
  const subject = String(collector?.emailSubject || "").trim() || defaultEmailSubject();
  if (String(collector?.emailHtml || "").trim()) {
    return {
      subject,
      html: collector.emailHtml,
      text: String(collector.emailBody || "").trim() || defaultEmailBody(),
    };
  }
  const text = String(collector?.emailBody || "").trim() || defaultEmailBody();
  return { subject, html: legacyTemplateHtml(text), text };
}

export function draftMail(collector) {
  const published = publishedMail(collector);
  return {
    subject: String(collector?.emailSubjectDraft || "").trim() || published.subject,
    html: String(collector?.emailHtmlDraft || "").trim() || published.html,
  };
}

function sameHtml(left, right) {
  if (left === right) return true;
  try {
    return sanitizeMailHtml(left) === sanitizeMailHtml(right);
  } catch {
    return false;
  }
}

export function mailingDirty(collector) {
  const storedSubject = String(collector?.emailSubjectDraft || "").trim();
  const storedHtml = String(collector?.emailHtmlDraft || "").trim();
  if (!storedSubject && !storedHtml) return false;
  const published = publishedMail(collector);
  const draft = draftMail(collector);
  if (draft.subject !== published.subject) return true;
  if (collector?.emailHtml) return draft.html !== published.html;
  return !sameHtml(draft.html, published.html);
}

export function encodeDesign(design) {
  if (design == null || design === "") return "";
  const encoded = typeof design === "string" ? design : JSON.stringify(design);
  if (encoded.length > MAIL_DESIGN_LIMIT) throw new Error("Projekt edytora jest za duży");
  try {
    const parsed = JSON.parse(encoded);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("bad");
  } catch (error) {
    if (error?.message === "Projekt edytora jest za duży") throw error;
    throw new Error("Projekt edytora jest nieprawidłowy");
  }
  return encoded;
}

export function parseDesign(value) {
  if (!value || typeof value !== "string") return null;
  try {
    const parsed = JSON.parse(value);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function assignDraft(collector, { subject, html, design }) {
  const nextSubject = clampText(subject, 200);
  if (!nextSubject) throw new Error("Podaj temat");
  const nextHtml = sanitizeMailHtml(ensureSurveyLink(html));
  if (!nextHtml) throw new Error("Podaj treść mailingu");
  collector.emailSubjectDraft = nextSubject;
  collector.emailHtmlDraft = nextHtml;
  collector.emailDesignDraft = encodeDesign(design);
}

export function publishCollectorMail(collector) {
  const draft = draftMail(collector);
  const html = sanitizeMailHtml(ensureSurveyLink(draft.html));
  if (!hasSurveyLink(html)) throw new Error("W mailingu musi być link {{link}}");
  const subject = clampText(draft.subject, 200) || defaultEmailSubject();
  collector.emailSubject = subject;
  collector.emailHtml = html;
  collector.emailBody = htmlToText(html);
  collector.emailSubjectDraft = subject;
  collector.emailHtmlDraft = html;
}

export function discardCollectorMail(collector) {
  collector.emailSubjectDraft = "";
  collector.emailHtmlDraft = "";
  collector.emailDesignDraft = "";
}

const QUESTION_BLOCK = "PIERWSZEPYTANIE9F3C2A";

export function renderInvitation({ subject, html, text, surveyTitle, link, attributes = {}, questionHtml = "" }) {
  const values = { ...plainAttributes(attributes), ankieta: surveyTitle, link };
  let source = String(html || "");
  if (questionHtml) {
    if (!/\{\{\s*pierwsze_pytanie\s*\}\}/.test(source)) source += "<p>{{pierwsze_pytanie}}</p>";
    source = source.replace(/\{\{\s*pierwsze_pytanie\s*\}\}/g, QUESTION_BLOCK);
  }
  return {
    subject: fillTemplate(subject, values) || surveyTitle,
    text: fillTemplate(text, values),
    html: fillTemplate(source, values, { html: true }).replaceAll(QUESTION_BLOCK, questionHtml || ""),
  };
}

export function renderSuppliedInvitation({ subject, html, surveyTitle, link, attributes = {}, questionHtml = "" }) {
  const cleaned = sanitizeMailHtml(html);
  if (!cleaned) throw new Error("Podaj treść mailingu");
  return renderInvitation({
    subject: clampText(subject, 200) || surveyTitle,
    html: cleaned,
    text: htmlToText(cleaned),
    surveyTitle,
    link,
    attributes,
    questionHtml,
  });
}

export function invitationContent(collector, surveyTitle, link, attributes = {}, questionHtml = "") {
  const live = publishedMail(collector);
  if (!String(collector?.emailHtml || "").trim()) {
    const values = { ...plainAttributes(attributes), ankieta: surveyTitle, link };
    const subject = fillTemplate(live.subject, values) || surveyTitle;
    const text = fillTemplate(live.text, values);
    const legacy = mailHtml({
      title: surveyTitle,
      paragraphs: text.split(/\n+/).map((line) => line.trim()).filter(Boolean),
      link,
      linkLabel: "Wypełnij ankietę",
    });
    if (!questionHtml) return { subject, text, html: legacy };
    return renderInvitation({ subject: live.subject, html: legacy, text: live.text, surveyTitle, link, attributes, questionHtml });
  }
  return renderInvitation({
    subject: live.subject,
    html: live.html,
    text: live.text,
    surveyTitle,
    link,
    attributes,
    questionHtml,
  });
}

export function collectorMailView(collector, includeDesign) {
  if (collector.type !== "email") {
    return {
      emailSubject: collector.emailSubject || defaultEmailSubject(),
      emailBody: collector.emailBody || defaultEmailBody(),
    };
  }
  const published = publishedMail(collector);
  const draft = draftMail(collector);
  return {
    emailSubject: published.subject,
    emailBody: published.text,
    emailHtml: published.html,
    emailSubjectDraft: draft.subject,
    emailHtmlDraft: draft.html,
    emailDesignDraft: includeDesign ? parseDesign(collector.emailDesignDraft) : null,
    mailingUnpublished: mailingDirty(collector),
  };
}
