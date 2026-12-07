import { NextResponse } from "next/server";
import { operationByName } from "@/lib/account/catalog";
import { AccountError } from "@/lib/account/errors";
import { runOperation } from "@/lib/account/operations";
import { guard, WRITE_ROLES } from "@/lib/auth";
import { downloadContentType } from "@/lib/files";
import { fail, ok, readJson } from "@/lib/http";
import { normalizeLocale } from "@/lib/locale";
import { readLangCookie } from "@/lib/locale/server";
import { presentMessage } from "@/lib/usage";
import { fileSlug } from "@/lib/text";

function rolesFor(operation) {
  if (operation.auth === "owner") return ["owner"];
  if (operation.auth === "write") return WRITE_ROLES;
  return undefined;
}

function pickArgs(operation, params, query, body) {
  if (operation.body === "raw") return body ?? {};
  const args = {};
  for (const [key, spec] of Object.entries(operation.args || {})) {
    const source = spec.in === "path" ? params : spec.in === "query" ? query : body || {};
    const field = spec.from || key;
    if (source && Object.prototype.hasOwnProperty.call(source, field)) args[key] = source[field];
  }
  return args;
}

const MEDIA_TYPES = new Set(["audio/webm", "audio/mp4", "video/webm", "video/mp4"]);

function mediaType(contentType, key) {
  const base = String(contentType || "").split(";")[0].trim().toLowerCase();
  if (MEDIA_TYPES.has(base)) return base;
  if (String(key || "").endsWith(".m4a")) return "audio/mp4";
  if (String(key || "").endsWith(".mp4")) return "video/mp4";
  return "application/octet-stream";
}

function contentDisposition(name) {
  const raw = String(name || "plik").replace(/[\r\n"]/g, "").slice(0, 180) || "plik";
  const ascii = raw.replace(/[^\x20-\x7e]/g, "_") || "plik";
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(raw)}`;
}

function inlineResponse(request, file) {
  const bytes = Buffer.from(file.body);
  const named = Boolean(file.filename);
  const contentType = named ? downloadContentType(file.contentType) : mediaType(file.contentType, file.key);
  const headers = {
    "Content-Type": contentType,
    "Accept-Ranges": "bytes",
    "Cache-Control": "private, max-age=3600",
    "X-Content-Type-Options": "nosniff",
  };
  if (named) headers["Content-Disposition"] = contentDisposition(file.filename);
  const range = request?.headers?.get?.("range") || "";
  const match = /^bytes=(\d+)-(\d*)$/.exec(range);
  if (match) {
    const start = Number(match[1]);
    let end = match[2] ? Number(match[2]) : bytes.length - 1;
    if (Number.isFinite(start) && Number.isFinite(end) && start >= 0 && start < bytes.length && end >= start) {
      end = Math.min(end, bytes.length - 1);
      const slice = bytes.subarray(start, end + 1);
      return new NextResponse(new Uint8Array(slice), {
        status: 206,
        headers: {
          ...headers,
          "Content-Range": `bytes ${start}-${end}/${bytes.length}`,
          "Content-Length": String(slice.length),
        },
      });
    }
  }
  return new NextResponse(new Uint8Array(bytes), { headers: { ...headers, "Content-Length": String(bytes.length) } });
}

function attachmentResponse(file) {
  const body = file.binary ? new Uint8Array(file.body) : file.body;
  return new NextResponse(body, {
    headers: {
      "Content-Type": file.contentType,
      "Content-Disposition": `attachment; filename="${file.filename}"`,
    },
  });
}

export async function handleRest(name, request, context, preparedBody) {
  const operation = operationByName(name);
  if (!operation || operation.group === "Respondent") return fail(presentMessage(await readLangCookie(), "Unknown operation"), 404);
  let ctx = null;
  if (operation.auth !== "public") {
    const guarded = await guard(rolesFor(operation));
    if (guarded.response) return guarded.response;
    ctx = guarded.ctx;
  }
  const params = context?.params ? await context.params : {};
  const query = request?.url ? Object.fromEntries(new URL(request.url).searchParams) : {};
  let body = preparedBody;
  if (body === undefined && request && !["GET", "DELETE", "HEAD"].includes(request.method)) body = await readJson(request);
  try {
    const data = await runOperation(name, ctx, pickArgs(operation, params, query, body || {}));
    const locale = ctx?.user ? normalizeLocale(ctx.user.locale) : await readLangCookie();
    if (typeof data?.message === "string") data.message = presentMessage(locale, data.message);
    if (typeof data?.warning === "string") data.warning = presentMessage(locale, data.warning);
    if (data?.inline) return inlineResponse(request, data.inline);
    if (data?.attachment) return attachmentResponse(data.attachment);
    if (operation.delivery === "json-file") {
      const filename = `${fileSlug(data?.title || "ankieta")}.json`;
      return new NextResponse(`${JSON.stringify(data, null, 2)}\n`, {
        headers: {
          "Content-Type": "application/json; charset=utf-8",
          "Content-Disposition": `attachment; filename="${filename}"`,
        },
      });
    }
    return ok(data ?? {});
  } catch (error) {
    const locale = ctx?.user ? normalizeLocale(ctx.user.locale) : await readLangCookie();
    if (error instanceof AccountError) return fail(presentMessage(locale, error.message), error.status);
    console.error(error);
    return fail(presentMessage(locale, "Could not perform this operation"), 500);
  }
}
