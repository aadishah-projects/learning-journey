import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  setDoc,
} from "firebase/firestore";
import { db } from "./firebase";
import type { SubjectResource } from "./types";

function localKey(subjectId: string): string {
  return `subject_${subjectId}_resources`;
}

function readLocalResources(subjectId: string): SubjectResource[] {
  if (typeof window === "undefined") return [];
  try {
    const value: unknown = JSON.parse(
      window.localStorage.getItem(localKey(subjectId)) || "[]"
    );
    return Array.isArray(value) ? (value as SubjectResource[]) : [];
  } catch {
    return [];
  }
}

function writeLocalResources(subjectId: string, resources: SubjectResource[]) {
  window.localStorage.setItem(localKey(subjectId), JSON.stringify(resources));
  window.dispatchEvent(
    new CustomEvent("learning-subject-resources-changed", {
      detail: { subjectId },
    })
  );
}

export async function getSubjectResources(
  subjectId: string,
  userId: string | null
): Promise<SubjectResource[]> {
  if (!userId || !db) return readLocalResources(subjectId);

  const snapshot = await getDocs(
    collection(db, "users", userId, "subjects", subjectId, "resources")
  );
  return snapshot.docs
    .map((resource) => resource.data() as SubjectResource)
    .sort((a, b) => b.addedAt - a.addedAt);
}

export async function saveSubjectResource(
  resource: SubjectResource,
  userId: string | null
): Promise<void> {
  if (userId && db) {
    await setDoc(
      doc(
        db,
        "users",
        userId,
        "subjects",
        resource.subjectId,
        "resources",
        resource.id
      ),
      resource
    );
    return;
  }

  const resources = readLocalResources(resource.subjectId);
  writeLocalResources(resource.subjectId, [
    resource,
    ...resources.filter((item) => item.id !== resource.id),
  ]);
}

export async function removeSubjectResource(
  resource: SubjectResource,
  userId: string | null
): Promise<void> {
  if (userId && db) {
    await deleteDoc(
      doc(
        db,
        "users",
        userId,
        "subjects",
        resource.subjectId,
        "resources",
        resource.id
      )
    );
    return;
  }

  writeLocalResources(
    resource.subjectId,
    readLocalResources(resource.subjectId).filter(
      (item) => item.id !== resource.id
    )
  );
}
