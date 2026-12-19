import { S3Client } from "@aws-sdk/client-s3";

export function getR2Config() {
  const accountId = process.env.R2_ACCOUNT_ID;
  const bucket = process.env.R2_BUCKET_NAME;
  const accessKeyId = process.env.R2_ACCESS_KEY_ID;
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY;
  if (!accountId || !bucket || !accessKeyId || !secretAccessKey) return null;
  return { accountId, bucket, accessKeyId, secretAccessKey };
}

export function getR2Client() {
  const config = getR2Config();
  if (!config) return null;
  return new S3Client({
    region: "auto",
    endpoint: `https://${config.accountId}.r2.cloudflarestorage.com`,
    credentials: {
      accessKeyId: config.accessKeyId,
      secretAccessKey: config.secretAccessKey,
    },
  });
}

export function isAllowedStudyFile(mimeType: string, fileName: string): boolean {
  // Study material is stored as an inert object and previewed by explicit
  // browser renderers; unknown formats remain downloadable. Don't reject a
  // course file just because its extension or MIME type is uncommon.
  return Boolean(fileName.trim()) && mimeType.length <= 255;
}

export function safeObjectFileName(fileName: string): string {
  const safe = fileName
    .normalize("NFKC")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(-120);
  return safe || "study-material";
}
