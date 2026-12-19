import { GetObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { verifyFirebaseRequest, getAdminFirestore } from "@/lib/server/firebase-admin";
import { getR2Client, getR2Config } from "@/lib/server/r2";

export const runtime = "nodejs";

const SAFE_ID = /^[a-zA-Z0-9_-]{1,80}$/;

export async function POST(request: Request) {
  const auth = await verifyFirebaseRequest(request);
  if (!auth.uid) {
    return Response.json(
      { error: auth.status === 503 ? "Cloud file storage is not configured yet." : "Sign in to open cloud files." },
      { status: auth.status }
    );
  }

  const db = getAdminFirestore();
  const config = getR2Config();
  const client = getR2Client();
  if (!db || !config || !client) {
    return Response.json({ error: "Cloud file storage is not configured yet." }, { status: 503 });
  }

  let body: { subjectId?: unknown; resourceId?: unknown };
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid file request." }, { status: 400 });
  }
  const subjectId = typeof body.subjectId === "string" ? body.subjectId : "";
  const resourceId = typeof body.resourceId === "string" ? body.resourceId : "";
  if (!SAFE_ID.test(subjectId) || !SAFE_ID.test(resourceId)) {
    return Response.json({ error: "File not found." }, { status: 404 });
  }

  try {
    const resource = await db
      .doc(`users/${auth.uid}/subjects/${subjectId}/resources/${resourceId}`)
      .get();
    const file = resource.data()?.file as { objectKey?: string } | undefined;
    const expectedPrefix = `users/${auth.uid}/subjects/${subjectId}/resources/${resourceId}/`;
    if (!resource.exists || !file?.objectKey?.startsWith(expectedPrefix)) {
      return Response.json({ error: "File not found." }, { status: 404 });
    }

    const readUrl = await getSignedUrl(
      client,
      new GetObjectCommand({ Bucket: config.bucket, Key: file.objectKey }),
      { expiresIn: 300 }
    );
    return Response.json({ readUrl, expiresIn: 300 });
  } catch {
    return Response.json({ error: "Could not open this file. Try again." }, { status: 500 });
  }
}
