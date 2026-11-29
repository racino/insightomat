import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { connectDb } from "@/lib/db";
import { plain } from "@/lib/text";
import { Survey } from "@/models";

export const MAX_LOGO_BYTES = 1_000_000;

export function imageType(bytes) {
  if (!Buffer.isBuffer(bytes) || bytes.length < 12 || bytes.length > MAX_LOGO_BYTES) return "";
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  const gif = bytes.subarray(0, 6).toString("ascii");
  if (gif === "GIF87a" || gif === "GIF89a") return "image/gif";
  if (bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  return "";
}

export function logoMeta(survey) {
  const contentType = survey?.logo?.contentType || "";
  const time = survey?.logo?.updatedAt ? new Date(survey.logo.updatedAt).getTime() : 0;
  return {
    hasLogo: Boolean(contentType),
    logoVersion: Number.isFinite(time) ? time : 0,
  };
}

function toBuffer(data) {
  if (!data) return null;
  if (Buffer.isBuffer(data)) return data;
  if (data instanceof Uint8Array) return Buffer.from(data);
  if (Buffer.isBuffer(data.buffer)) return data.buffer;
  if (data.buffer instanceof Uint8Array) return Buffer.from(data.buffer);
  return null;
}

export async function readSurveyLogo(surveyId) {
  if (!mongoose.isValidObjectId(surveyId)) return null;
  await connectDb();
  const survey = await Survey.findById(surveyId).select("+logo.data");
  const contentType = survey?.logo?.contentType || "";
  const data = toBuffer(survey?.logo?.data);
  if (!contentType || !data?.length) return null;
  return { contentType, data };
}

export async function saveSurveyLogo(survey, bytes, contentType) {
  const updatedAt = new Date();
  const result = await Survey.updateOne(
    { _id: survey._id, teamId: survey.teamId },
    { $set: { "logo.contentType": contentType, "logo.data": bytes, "logo.updatedAt": updatedAt } }
  );
  if (!result.matchedCount) return null;
  return { hasLogo: true, logoVersion: updatedAt.getTime() };
}

export async function clearSurveyLogo(survey) {
  const updatedAt = new Date();
  const set = {
    "logo.contentType": "",
    "logo.updatedAt": updatedAt,
  };
  if (survey.theme && typeof survey.theme === "object") {
    set.theme = { ...plain(survey.theme), logoUrl: "" };
  }
  if (survey.draft && typeof survey.draft === "object") {
    const draft = plain(survey.draft);
    if (draft.theme && typeof draft.theme === "object") draft.theme.logoUrl = "";
    set.draft = draft;
  }
  await Survey.updateOne({ _id: survey._id, teamId: survey.teamId }, { $set: set, $unset: { "logo.data": 1 } });
  return { hasLogo: false, logoVersion: updatedAt.getTime() };
}

export function logoResponse(file, visibility) {
  const body = new Uint8Array(file.data);
  return new NextResponse(body, {
    headers: {
      "Content-Type": file.contentType,
      "Content-Length": String(body.byteLength),
      "Cache-Control": visibility === "public" ? "public, max-age=86400" : "private, max-age=3600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
