import { ACCOUNT_OPERATIONS, RESPONDENT_OPERATIONS } from "@/lib/account/catalog";
import { BRAND_NAME } from "@/lib/config";
import { translate } from "@/lib/locale";

function schemaFor(spec, tr) {
  const schema = {};
  if (spec.description) schema.description = tr(spec.description);
  if (spec.enum) schema.enum = spec.enum;
  else if (spec.type === "number") schema.type = "number";
  else if (spec.type === "boolean") schema.type = "boolean";
  else if (spec.type === "array") schema.type = "array";
  else if (spec.type === "object") schema.type = "object";
  else if (spec.type !== "any") schema.type = "string";
  if (spec.example !== undefined) schema.example = spec.example;
  return schema;
}

function responseFor(operation, tr) {
  if (operation.delivery === "export") {
    return {
      description: tr("CSV or XLSX file"),
      content: {
        "text/csv": { schema: { type: "string" } },
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": { schema: { type: "string", format: "binary" } },
      },
    };
  }
  if (operation.delivery === "json-file") {
    return {
      description: tr("Survey JSON file"),
      content: { "application/json": { schema: { type: "object" } } },
    };
  }
  if (operation.delivery === "media") {
    return {
      description: tr("A recording or file from a response"),
      content: {
        "audio/webm": { schema: { type: "string", format: "binary" } },
        "audio/mp4": { schema: { type: "string", format: "binary" } },
        "video/webm": { schema: { type: "string", format: "binary" } },
        "video/mp4": { schema: { type: "string", format: "binary" } },
        "application/octet-stream": { schema: { type: "string", format: "binary" } },
      },
    };
  }
  if (operation.delivery === "script") {
    return {
      description: tr("Widget JavaScript"),
      content: { "application/javascript": { schema: { type: "string" } } },
    };
  }
  return {
    description: tr("Success"),
    content: { "application/json": { schema: { type: "object" } } },
  };
}

function mergeOperation(target, operation, tr) {
  target.tags = [...new Set([...(target.tags || []), tr(operation.group)])];
  target.summary = target.summary ? `${target.summary} ${tr(operation.summary)}` : tr(operation.summary);
  const note = [operation.note ? tr(operation.note) : "", operation.action ? `action=${operation.action}: ${tr(operation.summary)}` : ""]
    .filter(Boolean)
    .join(" ");
  target.description = [target.description, note].filter(Boolean).join("\n");
  const parameters = target.parameters || [];
  const known = new Set(parameters.map((item) => `${item.in}:${item.name}`));
  for (const [key, spec] of Object.entries(operation.args || {})) {
    if (spec.in !== "path" && spec.in !== "query") continue;
    const id = `${spec.in}:${key}`;
    if (known.has(id)) continue;
    known.add(id);
    parameters.push({
      name: key,
      in: spec.in,
      required: spec.in === "path" || Boolean(spec.required),
      schema: schemaFor(spec, tr),
      description: tr(spec.description),
    });
  }
  target.parameters = parameters;
  const bodyFields = Object.entries(operation.args || {}).filter(([, spec]) => (spec.in || "body") === "body");
  if (operation.body === "form" && bodyFields.length) {
    const properties = {};
    const required = [];
    for (const [key, spec] of bodyFields) {
      properties[key] = spec.format === "binary" ? { type: "string", format: "binary", description: tr(spec.description) } : schemaFor(spec, tr);
      if (spec.required) required.push(key);
    }
    target.requestBody = {
      required: required.length > 0,
      content: {
        "multipart/form-data": {
          schema: { type: "object", properties, ...(required.length ? { required } : {}) },
        },
      },
    };
  } else if (operation.action || bodyFields.length) {
    const properties = { ...(target.requestBody?.content?.["application/json"]?.schema?.properties || {}) };
    const required = new Set(target.requestBody?.content?.["application/json"]?.schema?.required || []);
    if (operation.action) {
      properties.action = properties.action || { type: "string", enum: [] };
      if (!properties.action.enum.includes(operation.action)) properties.action.enum.push(operation.action);
      required.add("action");
    }
    for (const [key, spec] of bodyFields) {
      properties[spec.from || key] = properties[spec.from || key] || schemaFor(spec, tr);
      if (spec.required && !operation.action) required.add(spec.from || key);
    }
    target.requestBody = {
      required: required.size > 0,
      content: {
        "application/json": {
          schema: {
            type: "object",
            properties,
            ...(required.size ? { required: [...required] } : {}),
          },
        },
      },
    };
  }
  if (operation.auth === "public") target.security = [];
}

export function buildOpenApi(locale = "en") {
  const tr = (value) => (typeof value === "string" ? translate(locale, value) : value);
  const paths = {};
  for (const operation of [...ACCOUNT_OPERATIONS, ...RESPONDENT_OPERATIONS]) {
    const path = operation.path;
    paths[path] = paths[path] || {};
    const method = operation.method.toLowerCase();
    if (!paths[path][method]) {
      paths[path][method] = {
        operationId: operation.name,
        summary: "",
        description: tr(operation.summary),
        tags: [],
        security: operation.auth === "public" ? [] : [{ bearerAuth: [] }, { cookieAuth: [] }],
        responses: {
          "200": responseFor(operation, tr),
          "400": { description: tr("Bad request"), content: { "application/json": { schema: { $ref: "#/components/schemas/Error" } } } },
          "401": { description: tr("Sign in required") },
          "403": { description: tr("You do not have access") },
        },
      };
    }
    mergeOperation(paths[path][method], operation, tr);
  }
  return {
    openapi: "3.0.3",
    info: {
      title: BRAND_NAME,
      version: "1.0.0",
      description: tr("Account API. Authorize with the ankiety_session cookie or an Authorization: Bearer ak_… header. A respondent fills a survey without an account."),
    },
    servers: [{ url: "/" }],
    tags: [...new Set([...ACCOUNT_OPERATIONS, ...RESPONDENT_OPERATIONS].map((operation) => tr(operation.group)))].map((name) => ({ name })),
    paths,
    components: {
      securitySchemes: {
        bearerAuth: { type: "http", scheme: "bearer", description: tr("API key ak_…") },
        cookieAuth: { type: "apiKey", in: "cookie", name: "ankiety_session" },
      },
      schemas: {
        Error: {
          type: "object",
          properties: { error: { type: "string" } },
          required: ["error"],
        },
      },
    },
  };
}
