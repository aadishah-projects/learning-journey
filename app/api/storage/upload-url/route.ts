import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { verifyFirebaseRequest } from "@/lib/server/firebase-admin";
import { getR2Client, getR2Config, isAllowedStudyFile, safeObjectFileName } from "@/lib/server/r2";

export const runtime = "nodejs";

const MAX_FILE_BYTES = 50 * 1024 * 1024;
const SAFE_ID = /^[a-zA-Z0-9_-]{1,80}$/;

export async function POST(request: Request) {
  const auth = await verifyFirebaseRequest(request);
  if (!auth.uid) {
    return Response.json(
      { error: auth.status === 503 ? "Cloud file storage is not configured yet." : "Sign in to upload files." },
      { status: auth.status }
    );
  }

  const config = getR2Config();
  const client = getR2Client();
  if (!config || !client) {
    return Response.json({ error: "Cloud file storage is not configured yet." }, { status: 503 });
  }

  let body: { subjectId?: unknown; fileName?: unknown; mimeType?: unknown; sizeBytes?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid upload request." }, { status: 400 });
  }

  const subjectId = typeof body.subjectId === "string" ? body.subjectId : "";
  const fileName = typeof body.fileName === "string" ? body.fileName.trim() : "";
  const mimeType = typeof body.mimeType === "string" ? body.mimeType : "";
  const sizeBytes = Number(body.sizeBytes);
  if (!SAFE_ID.test(subjectId) || !fileName || fileName.length > 240 || !Number.isFinite(sizeBytes) || sizeBytes <= 0 || sizeBytes > MAX_FILE_BYTES) {
    return Response.json({ error: "Choose a file smaller than 50 MB." }, { status: 400 });
  }
  if (!isAllowedStudyFile(mimeType, fileName)) {
    return Response.json({ error: "This file type is not supported." }, { status: 415 });
  }

  const resourceId = crypto.randomUUID();
  const objectKey = `users/${auth.uid}/subjects/${subjectId}/resources/${resourceId}/${safeObjectFileName(fileName)}`;
  const command = new PutObjectCommand({
    Bucket: config.bucket,
    Key: objectKey,
    ContentType: mimeType,
    ContentLength: sizeBytes,
  });

  try {
    const uploadUrl = await getSignedUrl(client, command, { expiresIn: 600 });
    return Response.json({ resourceId, objectKey, uploadUrl, expiresIn: 600 });
  } catch {
    return Response.json({ error: "Could not prepare this upload. Try again." }, { status: 500 });
  }
}
