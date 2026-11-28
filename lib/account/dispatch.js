import { NextResponse } from "next/server";
import { operationByName } from "@/lib/account/catalog";
import { AccountError } from "@/lib/account/errors";
import { runOperation } from "@/lib/account/operations";
import { guard, WRITE_ROLES } from "@/lib/auth";
import { fail, ok, readJson } from "@/lib/http";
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
  if (!operation || operation.group === "Respondent") return fail("Nieznana operacja", 404);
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
    if (error instanceof AccountError) return fail(error.message, error.status);
    console.error(error);
    return fail("Nie udało się wykonać operacji", 500);
  }
}
