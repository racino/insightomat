import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

let client;

export function r2Configured() {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_BUCKET &&
      process.env.R2_PUBLIC_BASE_URL
  );
}

function r2Client() {
  if (!r2Configured()) throw new Error("Brak konfiguracji R2");
  if (!client) {
    client = new S3Client({
      region: "auto",
      endpoint: `https://${process.env.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId: process.env.R2_ACCESS_KEY_ID,
        secretAccessKey: process.env.R2_SECRET_ACCESS_KEY,
      },
      requestChecksumCalculation: "WHEN_REQUIRED",
      responseChecksumValidation: "WHEN_REQUIRED",
    });
  }
  return client;
}

export function r2PublicUrl(key) {
  const base = String(process.env.R2_PUBLIC_BASE_URL || "").replace(/\/$/, "");
  const path = String(key || "").replace(/^\//, "");
  if (!base || !path) return "";
  return `${base}/${path}`;
}

export async function putR2Object({ key, body, contentType }) {
  await r2Client().send(
    new PutObjectCommand({
      Bucket: process.env.R2_BUCKET,
      Key: key,
      Body: body,
      ContentType: contentType,
      CacheControl: "public, max-age=31536000, immutable",
    })
  );
}

export async function getR2Object(key) {
  const response = await r2Client().send(
    new GetObjectCommand({
      Bucket: process.env.R2_BUCKET,
      Key: key,
    })
  );
  const bytes = Buffer.from(await response.Body.transformToByteArray());
  if (!bytes.length) throw new Error("Nie udało się odczytać pliku");
  return { body: bytes, contentType: response.ContentType || "" };
}

export async function deleteR2Object(key) {
  if (!key) return;
  await r2Client().send(
    new DeleteObjectCommand({
      Bucket: process.env.R2_BUCKET,
      Key: key,
    })
  );
}
