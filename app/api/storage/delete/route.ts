import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { verifyFirebaseRequest, getAdminFirestore } from "@/lib/server/firebase-admin";
import { getR2Client, getR2Config } from "@/lib/server/r2";

export const runtime = "nodejs";

export async function DELETE(request: Request) {
  const auth = await verifyFirebaseRequest(request);
  if (!auth.uid) {
    return Response.json(
      { error: auth.status === 503 ? "Cloud file storage is not configured yet." : "Sign in to remove cloud files." },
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
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(subjectId) || !/^[a-zA-Z0-9_-]{1,80}$/.test(resourceId)) {
    return Response.json({ error: "File not found." }, { status: 404 });
  }

  try {
    const reference = db.doc(`users/${auth.uid}/subjects/${subjectId}/resources/${resourceId}`);
    const resource = await reference.get();
    const file = resource.data()?.file as { objectKey?: string; storage?: string } | undefined;
    const expectedPrefix = `users/${auth.uid}/subjects/${subjectId}/resources/${resourceId}/`;
    if (!resource.exists || file?.storage !== "r2" || !file.objectKey?.startsWith(expectedPrefix)) {
      return Response.json({ error: "File not found." }, { status: 404 });
    }
    await client.send(new DeleteObjectCommand({ Bucket: config.bucket, Key: file.objectKey }));
    await reference.delete();
    return Response.json({ ok: true });
  } catch {
    return Response.json({ error: "Could not remove this file. Try again." }, { status: 500 });
  }
}
