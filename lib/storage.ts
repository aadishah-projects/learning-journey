import {
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  serverTimestamp,
  setDoc,
} from "firebase/firestore";
import { db } from "./firebase";
import { formatDateKey, sanitizeEstimatedHours } from "./planner";
import {
  DEFAULT_SUBJECT_TRACKS,
  GENERAL_SUBJECT_TRACK,
  SUBJECT_ACCENT_PALETTE,
  type ActivityLog,
  type Assignment,
  type AssignmentKind,
  type AssignmentPriority,
  type AssignmentStatus,
  type ChecklistItem,
  type Flashcard,
  type FlashcardType,
  type FocusSession,
  type ImportedPlaylist,
  type PomodoroMode,
  type PomodoroStatus,
  type PomodoroTimerState,
  type StreakData,
  type SubjectProgress,
  type SubjectTrack,
  type VaultNote,
  type VideoWatchProgress,
} from "./types";

export type {
  ActivityLog,
  ActivityType,
  Assignment,
  AssignmentKind,
  AssignmentPriority,
  AssignmentStatus,
  ChecklistItem,
  Flashcard,
  FlashcardType,
  FocusSession,
  ImportedPlaylist,
  ImportedPlaylistVideo,
  PomodoroMode,
  PomodoroStatus,
  PomodoroTimerState,
  ReviewRating,
  StreakData,
  SubjectProgress,
  VaultNote,
  VideoWatchProgress,
} from "./types";

export const KEYS = {
  DL_PROGRESS: "dl_progress",
  STREAK_DATA: "streak_data",
  BADGES_EARNED: "badges_earned",
  ACTIVITY_LOG: "activity_log",
  USER_NAME: "user_name",
  USER_TAGLINE: "user_tagline",
  USER_SEMESTER: "user_semester",
  USER_SUBJECTS: "user_subjects",
  ONBOARDING_STATUS: "onboarding_status",
  USER_GITHUB: "user_github",
  USER_LINKEDIN: "user_linkedin",
  USER_TWITTER: "user_twitter",
  THEME: "theme",
  PLAYBACK_SPEED: "playback_speed",
  CHECKLIST: "learning_checklist",
  PLANNER_ASSIGNMENTS: "planner_assignments",
  FOCUS_SESSIONS: "focus_sessions",
  POMODORO_TIMER: "pomodoro_timer_state",
  SRS_FLASHCARDS: "srs_flashcards",
  VAULT_NOTES: "vault_notes",
  DAILY_ACTIVITY_COUNTS: "daily_activity_counts",
} as const;

const MIRRORED_PREFIXES = [
  "subject_",
  "imported_playlists_",
  "playlist_progress_",
  "video_watch_progress_",
];

const SUBJECT_KEY_PATTERN = /^subject_(.+)_(progress|notes|syllabus_version)$/;
const PLAYLIST_SCOPE_PREFIX = "imported_playlists_";
const PLAYLIST_PROGRESS_PREFIX = "playlist_progress_";
const TRACKED_KEYS = new Set<string>(Object.values(KEYS));
const USER_CACHE_PREFIX = "learning_journey_user_cache:";

const MAX_FOCUS_SESSIONS = 500;
const MAX_DAILY_ACTIVITY_DAYS = 120;

const SUBCOLLECTION_KEY_TO_NAME = {
  [KEYS.PLANNER_ASSIGNMENTS]: "planner_assignments",
  [KEYS.FOCUS_SESSIONS]: "focus_sessions",
  [KEYS.SRS_FLASHCARDS]: "srs_flashcards",
  [KEYS.VAULT_NOTES]: "vault_notes",
} as const;

const DEDICATED_ROUTED_KEYS = new Set<string>([
  KEYS.PLANNER_ASSIGNMENTS,
  KEYS.FOCUS_SESSIONS,
  KEYS.SRS_FLASHCARDS,
  KEYS.VAULT_NOTES,
  KEYS.DAILY_ACTIVITY_COUNTS,
]);

let activeUid: string | null = null;
let suppressCloudWrites = false;
let emittingUpdateEvent = false;

export function setStorageUser(uid: string | null): void {
  activeUid = uid;
}

export async function hydrateUserCache(uid: string): Promise<{
  hasRemoteData: boolean;
  hasLocalData: boolean;
}> {
  setStorageUser(uid);
  const hasLocalData = collectAppLocalStorage(null).length > 0;

  if (!db) {
    return { hasRemoteData: false, hasLocalData };
  }

  try {
    const remoteKeys = await readRemoteUserKeys(uid);
    const hasRemoteData = Object.keys(remoteKeys).length > 0;

    if (hasRemoteData) {
      replaceUserCache(uid, remoteKeys);
    } else {
      const cachedEntries = collectAppLocalStorage(uid);

      if (cachedEntries.length > 0) {
        await writeCloudData(uid, buildCloudDataFromEntries(cachedEntries));
        return { hasRemoteData: true, hasLocalData };
      }

      clearUserCache(uid);
    }

    return { hasRemoteData, hasLocalData };
  } catch {
    emitOfflineStatus();
    return {
      hasRemoteData: collectAppLocalStorage(uid).length > 0,
      hasLocalData,
    };
  } finally {
    suppressCloudWrites = false;
  }
}

export async function migrateLocalProgressToFirestore(uid: string): Promise<void> {
  setStorageUser(uid);
  if (!db) {
    throw new Error("Firestore is not configured.");
  }

  const entries = collectAppLocalStorage(null);
  const cloudData = buildCloudDataFromEntries(entries);
  await writeCloudData(uid, cloudData);
  replaceUserCache(uid, Object.fromEntries(entries));
}

interface SubjectCloudData {
  progress?: SubjectProgress;
  notes?: string;
  syllabusVersion?: string;
}

interface CloudData {
  appKeys: Record<string, string>;
  subjects: Map<string, SubjectCloudData>;
  playlistScopes: Map<string, ImportedPlaylist[]>;
  playlistCompleted: Map<string, string[]>;
  assignments?: Assignment[];
  focusSessions?: FocusSession[];
  flashcards?: Flashcard[];
  vaultNotes?: VaultNote[];
  dailyActivityCounts?: Record<string, number>;
}

function createEmptyCloudData(): CloudData {
  return {
    appKeys: {},
    subjects: new Map(),
    playlistScopes: new Map(),
    playlistCompleted: new Map(),
  };
}

function buildCloudDataFromEntries(entries: [string, string][]): CloudData {
  const cloudData = createEmptyCloudData();

  entries.forEach(([key, value]) => {
    if (key.startsWith(PLAYLIST_SCOPE_PREFIX)) {
      cloudData.playlistScopes.set(
        key.slice(PLAYLIST_SCOPE_PREFIX.length),
        parseJson<ImportedPlaylist[]>(value, [])
      );
      return;
    }

    if (key.startsWith(PLAYLIST_PROGRESS_PREFIX)) {
      cloudData.playlistCompleted.set(
        key.slice(PLAYLIST_PROGRESS_PREFIX.length),
        parseJson<string[]>(value, [])
      );
      return;
    }

    const subjectMatch = key.match(SUBJECT_KEY_PATTERN);
    if (subjectMatch) {
      const [, subjectId, kind] = subjectMatch;
      const subject = cloudData.subjects.get(subjectId) || {};

      if (kind === "progress") {
        subject.progress = parseJson<SubjectProgress>(value, { units: [] });
      } else if (kind === "notes") {
        subject.notes = value;
      } else {
        subject.syllabusVersion = value;
      }

      cloudData.subjects.set(subjectId, subject);
      return;
    }

    if (key === KEYS.PLANNER_ASSIGNMENTS) {
      cloudData.assignments = normalizeAssignments(parseJson<unknown>(value, []));
      return;
    }

    if (key === KEYS.FOCUS_SESSIONS) {
      cloudData.focusSessions = normalizeFocusSessions(
        parseJson<unknown>(value, [])
      );
      return;
    }

    if (key === KEYS.SRS_FLASHCARDS) {
      cloudData.flashcards = normalizeFlashcards(parseJson<unknown>(value, []));
      return;
    }

    if (key === KEYS.VAULT_NOTES) {
      cloudData.vaultNotes = normalizeVaultNotes(parseJson<unknown>(value, []));
      return;
    }

    if (key === KEYS.DAILY_ACTIVITY_COUNTS) {
      cloudData.dailyActivityCounts = normalizeDailyActivityCounts(
        parseJson<unknown>(value, {})
      );
      return;
    }

    cloudData.appKeys[key] = value;
  });

  return cloudData;
}

function stripUndefinedFields(
  record: Record<string, unknown>
): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(record)) {
    if (val !== undefined) {
      result[key] = val;
    }
  }
  return result;
}

async function syncSubcollectionDocs<T extends { id: string }>(
  database: NonNullable<typeof db>,
  uid: string,
  subcollectionName: string,
  items: T[],
  previousItems?: T[],
  diffRemoteExisting: boolean = false
): Promise<void> {
  const nextIds = new Set(items.map((item) => item.id));
  const idsToDelete = new Set<string>();

  if (previousItems) {
    for (const prev of previousItems) {
      if (!nextIds.has(prev.id)) {
        idsToDelete.add(prev.id);
      }
    }
  }

  if (diffRemoteExisting) {
    const existingSnap = await getDocs(
      collection(database, "users", uid, subcollectionName)
    );
    existingSnap.forEach((docSnap) => {
      if (!nextIds.has(docSnap.id)) {
        idsToDelete.add(docSnap.id);
      }
    });
  }

  const operations: Promise<unknown>[] = [];

  for (const item of items) {
    const payload = stripUndefinedFields(
      item as unknown as Record<string, unknown>
    );
    operations.push(
      setDoc(doc(database, "users", uid, subcollectionName, item.id), {
        ...payload,
        cloudSyncedAt: serverTimestamp(),
      })
    );
  }

  for (const deleteId of idsToDelete) {
    operations.push(
      deleteDoc(doc(database, "users", uid, subcollectionName, deleteId))
    );
  }

  await Promise.all(operations);
}

async function writeCloudData(uid: string, cloudData: CloudData): Promise<void> {
  const database = db;
  if (!database) {
    throw new Error("Firestore is not configured.");
  }

  const writes: Promise<unknown>[] = [
    setDoc(doc(database, "users", uid, "app", "state"), {
      keys: cloudData.appKeys,
      updatedAt: serverTimestamp(),
    }),
  ];

  cloudData.subjects.forEach((subject, subjectId) => {
    writes.push(
      setDoc(
        doc(database, "users", uid, "subjects", subjectId),
        {
          ...(subject.progress ? { topics: subject.progress.units } : {}),
          ...(subject.notes !== undefined ? { notes: subject.notes } : {}),
          ...(subject.syllabusVersion !== undefined
            ? { syllabusVersion: subject.syllabusVersion }
            : {}),
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      )
    );
  });

  cloudData.playlistScopes.forEach((playlists, scopeId) => {
    playlists.forEach((playlist) => {
      writes.push(
        setDoc(
          doc(database, "users", uid, "playlists", playlist.playlistId),
          {
            ...playlist,
            scopeId,
            updatedAt: serverTimestamp(),
          },
          { merge: true }
        )
      );
    });
  });

  cloudData.playlistCompleted.forEach((completed, playlistId) => {
    writes.push(
      setDoc(
        doc(database, "users", uid, "progress", `playlists_${playlistId}`),
        {
          playlistId,
          completed,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      )
    );
  });

  if (cloudData.assignments !== undefined) {
    writes.push(
      syncSubcollectionDocs(
        database,
        uid,
        SUBCOLLECTION_KEY_TO_NAME[KEYS.PLANNER_ASSIGNMENTS],
        cloudData.assignments,
        undefined,
        true
      )
    );
  }

  if (cloudData.focusSessions !== undefined) {
    writes.push(
      syncSubcollectionDocs(
        database,
        uid,
        SUBCOLLECTION_KEY_TO_NAME[KEYS.FOCUS_SESSIONS],
        cloudData.focusSessions,
        undefined,
        true
      )
    );
  }

  if (cloudData.flashcards !== undefined) {
    writes.push(
      syncSubcollectionDocs(
        database,
        uid,
        SUBCOLLECTION_KEY_TO_NAME[KEYS.SRS_FLASHCARDS],
        cloudData.flashcards,
        undefined,
        true
      )
    );
  }

  if (cloudData.vaultNotes !== undefined) {
    writes.push(
      syncSubcollectionDocs(
        database,
        uid,
        SUBCOLLECTION_KEY_TO_NAME[KEYS.VAULT_NOTES],
        cloudData.vaultNotes,
        undefined,
        true
      )
    );
  }

  if (cloudData.dailyActivityCounts !== undefined) {
    const activityDocRef = doc(database, "users", uid, "app", "activity_counts");
    if (Object.keys(cloudData.dailyActivityCounts).length > 0) {
      writes.push(
        setDoc(activityDocRef, {
          counts: cloudData.dailyActivityCounts,
          updatedAt: serverTimestamp(),
        })
      );
    } else {
      writes.push(deleteDoc(activityDocRef));
    }
  }

  await Promise.all(writes);
}

function coerceTimestampMs(value: unknown, fallback: number): number {
  if (typeof value === "number" && Number.isFinite(value)) {
    return value;
  }
  if (
    typeof value === "object" &&
    value !== null &&
    "toMillis" in value &&
    typeof (value as { toMillis: unknown }).toMillis === "function"
  ) {
    const millis = (value as { toMillis: () => number }).toMillis();
    if (Number.isFinite(millis)) return millis;
  }
  return fallback;
}

async function readRemoteUserKeys(uid: string): Promise<Record<string, string>> {
  const database = db;
  if (!database) return {};

  const remoteKeys: Record<string, string> = {};
  const stateSnapshot = await getDoc(doc(database, "users", uid, "app", "state"));
  const stateKeys = stateSnapshot.exists()
    ? (stateSnapshot.data().keys as Record<string, string | null> | undefined)
    : undefined;

  if (stateKeys) {
    Object.entries(stateKeys).forEach(([key, value]) => {
      if (typeof value === "string" && !DEDICATED_ROUTED_KEYS.has(key)) {
        remoteKeys[key] = value;
      }
    });
  }

  const subjectSnapshots = await getDocs(
    collection(database, "users", uid, "subjects")
  );
  subjectSnapshots.forEach((subjectSnapshot) => {
    const subjectId = subjectSnapshot.id;
    const data = subjectSnapshot.data() as {
      topics?: SubjectProgress["units"];
      notes?: string;
      syllabusVersion?: string;
    };

    if (Array.isArray(data.topics)) {
      remoteKeys[`subject_${subjectId}_progress`] = JSON.stringify({
        units: data.topics,
      });
    }
    if (typeof data.notes === "string") {
      remoteKeys[`subject_${subjectId}_notes`] = data.notes;
    }
    if (typeof data.syllabusVersion === "string") {
      remoteKeys[`subject_${subjectId}_syllabus_version`] = data.syllabusVersion;
    }
  });

  const playlistsByScope = new Map<string, ImportedPlaylist[]>();
  const playlistSnapshots = await getDocs(
    collection(database, "users", uid, "playlists")
  );
  playlistSnapshots.forEach((playlistSnapshot) => {
    const data = playlistSnapshot.data() as Partial<ImportedPlaylist> & {
      scopeId?: string;
    };
    const scopeId = data.scopeId || "tutorials";
    const playlist = normalizeRemotePlaylist(playlistSnapshot.id, data);

    if (!playlist) return;
    playlistsByScope.set(scopeId, [
      ...(playlistsByScope.get(scopeId) || []),
      playlist,
    ]);
  });

  playlistsByScope.forEach((playlists, scopeId) => {
    remoteKeys[`${PLAYLIST_SCOPE_PREFIX}${scopeId}`] = JSON.stringify(
      playlists.sort((a, b) => a.addedAt - b.addedAt)
    );
  });

  const progressSnapshots = await getDocs(
    collection(database, "users", uid, "progress")
  );
  progressSnapshots.forEach((progressSnapshot) => {
    const data = progressSnapshot.data() as {
      playlistId?: string;
      completed?: unknown;
    };
    const playlistId =
      data.playlistId || progressSnapshot.id.replace(/^playlists_/, "");

    if (Array.isArray(data.completed)) {
      remoteKeys[`${PLAYLIST_PROGRESS_PREFIX}${playlistId}`] = JSON.stringify(
        data.completed.filter((item): item is string => typeof item === "string")
      );
    }
  });

  const assignmentSnaps = await getDocs(
    collection(database, "users", uid, "planner_assignments")
  );
  if (!assignmentSnaps.empty) {
    const rawAssignments: unknown[] = [];
    assignmentSnaps.forEach((snap) => {
      const data = snap.data() as Record<string, unknown>;
      rawAssignments.push({
        ...data,
        id: typeof data.id === "string" ? data.id : snap.id,
      });
    });
    const normalized = normalizeAssignments(rawAssignments);
    if (normalized.length > 0) {
      remoteKeys[KEYS.PLANNER_ASSIGNMENTS] = JSON.stringify(normalized);
    }
  }

  const sessionSnaps = await getDocs(
    collection(database, "users", uid, "focus_sessions")
  );
  if (!sessionSnaps.empty) {
    const rawSessions: unknown[] = [];
    sessionSnaps.forEach((snap) => {
      const data = snap.data() as Record<string, unknown>;
      rawSessions.push({
        ...data,
        id: typeof data.id === "string" ? data.id : snap.id,
      });
    });
    const normalized = normalizeFocusSessions(rawSessions);
    if (normalized.length > 0) {
      remoteKeys[KEYS.FOCUS_SESSIONS] = JSON.stringify(normalized);
    }
  }

  const cardSnaps = await getDocs(
    collection(database, "users", uid, "srs_flashcards")
  );
  if (!cardSnaps.empty) {
    const rawCards: unknown[] = [];
    cardSnaps.forEach((snap) => {
      const data = snap.data() as Record<string, unknown>;
      rawCards.push({
        ...data,
        id: typeof data.id === "string" ? data.id : snap.id,
      });
    });
    const normalized = normalizeFlashcards(rawCards);
    if (normalized.length > 0) {
      remoteKeys[KEYS.SRS_FLASHCARDS] = JSON.stringify(normalized);
    }
  }

  const noteSnaps = await getDocs(
    collection(database, "users", uid, "vault_notes")
  );
  if (!noteSnaps.empty) {
    const rawNotes: unknown[] = [];
    noteSnaps.forEach((snap) => {
      const data = snap.data() as Record<string, unknown>;
      rawNotes.push({
        ...data,
        id: typeof data.id === "string" ? data.id : snap.id,
      });
    });
    const normalized = normalizeVaultNotes(rawNotes);
    if (normalized.length > 0) {
      remoteKeys[KEYS.VAULT_NOTES] = JSON.stringify(normalized);
    }
  }

  const activityCountsSnap = await getDoc(
    doc(database, "users", uid, "app", "activity_counts")
  );
  if (activityCountsSnap.exists()) {
    const rawCounts = activityCountsSnap.data()?.counts;
    const normalizedCounts = normalizeDailyActivityCounts(rawCounts);
    if (Object.keys(normalizedCounts).length > 0) {
      remoteKeys[KEYS.DAILY_ACTIVITY_COUNTS] = JSON.stringify(normalizedCounts);
    }
  }

  return remoteKeys;
}

export function normalizeRemotePlaylist(
  fallbackId: string,
  data: Partial<ImportedPlaylist>
): ImportedPlaylist | null {
  if (!Array.isArray(data.videos)) return null;

  return {
    playlistId: data.playlistId || fallbackId,
    playlistTitle: data.playlistTitle || "Imported playlist",
    videos: data.videos.filter(
      (video): video is ImportedPlaylist["videos"][number] =>
        Boolean(
          video &&
            typeof video.videoId === "string" &&
            typeof video.title === "string"
        )
    ),
    addedAt: typeof data.addedAt === "number" ? data.addedAt : Date.now(),
    ...(data.favorite ? { favorite: true } : {}),
    ...(data.separatePage ? { separatePage: true } : {}),
  };
}

function replaceUserCache(uid: string, remoteKeys: Record<string, string>): void {
  if (typeof window === "undefined") return;

  suppressCloudWrites = true;
  try {
    clearUserCache(uid);
    Object.entries(remoteKeys).forEach(([key, value]) => {
      try {
        localStorage.setItem(getScopedStorageKey(key, uid), value);
      } catch {
        notifyQuotaExceeded();
      }
    });
  } finally {
    suppressCloudWrites = false;
  }
  emitStorageHydrated();
}

function clearUserCache(uid: string): void {
  if (typeof window === "undefined") return;

  const prefix = getUserCachePrefix(uid);
  const keysToRemove: string[] = [];

  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index);
    if (key?.startsWith(prefix)) {
      keysToRemove.push(key);
    }
  }

  keysToRemove.forEach((key) => localStorage.removeItem(key));
}

function collectAppLocalStorage(uid: string | null = activeUid): [string, string][] {
  if (typeof window === "undefined") return [];

  const entries: [string, string][] = [];
  const prefix = uid ? getUserCachePrefix(uid) : "";

  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index);
    if (!key) continue;

    if (uid) {
      if (!key.startsWith(prefix)) continue;

      const appKey = key.slice(prefix.length);
      if (!isMirroredAppKey(appKey)) continue;

      const value = localStorage.getItem(key);
      if (value !== null) entries.push([appKey, value]);
      continue;
    }

    if (key.startsWith(USER_CACHE_PREFIX) || !isMirroredAppKey(key)) continue;

    const value = localStorage.getItem(key);
    if (value !== null) entries.push([key, value]);
  }

  return entries;
}

function getUserCachePrefix(uid: string): string {
  return `${USER_CACHE_PREFIX}${uid}:`;
}

function getScopedStorageKey(key: string, uid: string | null = activeUid): string {
  return uid ? `${getUserCachePrefix(uid)}${key}` : key;
}

export function isMirroredAppKey(key: string): boolean {
  return (
    TRACKED_KEYS.has(key) ||
    MIRRORED_PREFIXES.some((prefix) => key.startsWith(prefix))
  );
}

function readLocalStorage(key: string): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(getScopedStorageKey(key));
}

function notifyQuotaExceeded(): void {
  if (typeof window === "undefined") return;
  window.showToast?.("Storage quota exceeded. Export or clear old data.", "ERR");
}

function emitDataUpdated(key: string): void {
  if (typeof window === "undefined" || suppressCloudWrites || emittingUpdateEvent) {
    return;
  }
  emittingUpdateEvent = true;
  try {
    window.dispatchEvent(
      new CustomEvent("learning-data-updated", { detail: { key } })
    );
  } finally {
    emittingUpdateEvent = false;
  }
}

function writeLocalStorage(
  key: string,
  value: string,
  syncCloud = true
): boolean {
  if (typeof window === "undefined") return false;
  const storageKey = getScopedStorageKey(key);
  const previousValue = localStorage.getItem(storageKey);

  try {
    localStorage.setItem(storageKey, value);
  } catch {
    notifyQuotaExceeded();
    return false;
  }

  if (syncCloud) {
    syncKeyToFirestore(key, value, previousValue);
  }
  emitDataUpdated(key);
  return true;
}

function removeLocalStorage(key: string, syncCloud = true): void {
  if (typeof window === "undefined") return;
  const storageKey = getScopedStorageKey(key);
  const previousValue = localStorage.getItem(storageKey);
  localStorage.removeItem(storageKey);
  if (syncCloud) {
    syncKeyToFirestore(key, null, previousValue);
  }
  emitDataUpdated(key);
}

function syncKeyToFirestore(
  key: string,
  value: string | null,
  previousValue: string | null = null
): void {
  if (!activeUid || !db || suppressCloudWrites) return;
  const database = db;
  const uid = activeUid;

  if (key.startsWith(PLAYLIST_SCOPE_PREFIX)) {
    const scopeId = key.slice(PLAYLIST_SCOPE_PREFIX.length);
    const playlists = value
      ? parseJson<ImportedPlaylist[]>(value, [])
      : [];
    const previousPlaylists = previousValue
      ? parseJson<ImportedPlaylist[]>(previousValue, [])
      : [];
    syncPlaylistScopeToFirestore(scopeId, playlists, previousPlaylists).catch(
      () => emitOfflineStatus()
    );
    return;
  }

  if (key.startsWith(PLAYLIST_PROGRESS_PREFIX)) {
    const playlistId = key.slice(PLAYLIST_PROGRESS_PREFIX.length);
    const completed = value ? parseJson<string[]>(value, []) : [];
    syncPlaylistCompletionToFirestore(playlistId, completed);
    return;
  }

  const subjectMatch = key.match(SUBJECT_KEY_PATTERN);
  if (subjectMatch) {
    const [, subjectId, kind] = subjectMatch;
    if (kind === "progress") {
      syncSubjectToFirestore(
        subjectId,
        value ? parseJson<SubjectProgress>(value, { units: [] }) : { units: [] }
      );
    } else if (kind === "notes") {
      syncSubjectNotesToFirestore(subjectId, value || "");
    } else {
      syncSubjectSyllabusVersionToFirestore(subjectId, value || "");
    }
    return;
  }

  if (key === KEYS.PLANNER_ASSIGNMENTS) {
    const nextItems = value
      ? normalizeAssignments(parseJson<unknown>(value, []))
      : [];
    const prevItems = previousValue
      ? normalizeAssignments(parseJson<unknown>(previousValue, []))
      : [];
    syncSubcollectionDocs(
      database,
      uid,
      SUBCOLLECTION_KEY_TO_NAME[KEYS.PLANNER_ASSIGNMENTS],
      nextItems,
      prevItems,
      value === null
    ).catch(() => emitOfflineStatus());
    return;
  }

  if (key === KEYS.FOCUS_SESSIONS) {
    const nextItems = value
      ? normalizeFocusSessions(parseJson<unknown>(value, []))
      : [];
    const prevItems = previousValue
      ? normalizeFocusSessions(parseJson<unknown>(previousValue, []))
      : [];
    syncSubcollectionDocs(
      database,
      uid,
      SUBCOLLECTION_KEY_TO_NAME[KEYS.FOCUS_SESSIONS],
      nextItems,
      prevItems,
      value === null
    ).catch(() => emitOfflineStatus());
    return;
  }

  if (key === KEYS.SRS_FLASHCARDS) {
    const nextItems = value
      ? normalizeFlashcards(parseJson<unknown>(value, []))
      : [];
    const prevItems = previousValue
      ? normalizeFlashcards(parseJson<unknown>(previousValue, []))
      : [];
    syncSubcollectionDocs(
      database,
      uid,
      SUBCOLLECTION_KEY_TO_NAME[KEYS.SRS_FLASHCARDS],
      nextItems,
      prevItems,
      value === null
    ).catch(() => emitOfflineStatus());
    return;
  }

  if (key === KEYS.VAULT_NOTES) {
    const nextItems = value
      ? normalizeVaultNotes(parseJson<unknown>(value, []))
      : [];
    const prevItems = previousValue
      ? normalizeVaultNotes(parseJson<unknown>(previousValue, []))
      : [];
    syncSubcollectionDocs(
      database,
      uid,
      SUBCOLLECTION_KEY_TO_NAME[KEYS.VAULT_NOTES],
      nextItems,
      prevItems,
      value === null
    ).catch(() => emitOfflineStatus());
    return;
  }

  if (key === KEYS.DAILY_ACTIVITY_COUNTS) {
    const activityDocRef = doc(database, "users", uid, "app", "activity_counts");
    if (value === null) {
      deleteDoc(activityDocRef).catch(() => emitOfflineStatus());
      return;
    }
    const counts = normalizeDailyActivityCounts(parseJson<unknown>(value, {}));
    setDoc(activityDocRef, {
      counts,
      updatedAt: serverTimestamp(),
    }).catch(() => emitOfflineStatus());
    return;
  }

  setDoc(
    doc(database, "users", uid, "app", "state"),
    {
      keys: {
        [key]: value === null ? deleteField() : value,
      },
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  ).catch(() => emitOfflineStatus());
}

function syncSubjectToFirestore(subjectId: string, progress: SubjectProgress): void {
  if (!activeUid || !db || suppressCloudWrites) return;

  setDoc(
    doc(db, "users", activeUid, "subjects", subjectId),
    {
      topics: progress.units,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  ).catch(() => emitOfflineStatus());
}

function syncSubjectNotesToFirestore(subjectId: string, notes: string): void {
  if (!activeUid || !db || suppressCloudWrites) return;

  setDoc(
    doc(db, "users", activeUid, "subjects", subjectId),
    {
      notes,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  ).catch(() => emitOfflineStatus());
}

function syncSubjectSyllabusVersionToFirestore(
  subjectId: string,
  syllabusVersion: string
): void {
  if (!activeUid || !db || suppressCloudWrites) return;

  setDoc(
    doc(db, "users", activeUid, "subjects", subjectId),
    {
      syllabusVersion,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  ).catch(() => emitOfflineStatus());
}

async function syncPlaylistScopeToFirestore(
  scopeId: string,
  playlists: ImportedPlaylist[],
  previousPlaylists: ImportedPlaylist[] = []
): Promise<void> {
  const uid = activeUid;
  const database = db;
  if (!uid || !database || suppressCloudWrites) return;

  const nextIds = new Set(playlists.map((playlist) => playlist.playlistId));
  const deletePromises = previousPlaylists
    .filter((playlist) => !nextIds.has(playlist.playlistId))
    .map((playlist) =>
      deleteDoc(doc(database, "users", uid, "playlists", playlist.playlistId))
    );

  await Promise.all([
    ...playlists.map((playlist) =>
      setDoc(
        doc(database, "users", uid, "playlists", playlist.playlistId),
        {
          ...playlist,
          scopeId,
          updatedAt: serverTimestamp(),
        },
        { merge: true }
      )
    ),
    ...deletePromises,
  ]);
}

function syncPlaylistCompletionToFirestore(
  playlistId: string,
  completed: string[]
): void {
  if (!activeUid || !db || suppressCloudWrites) return;

  setDoc(
    doc(db, "users", activeUid, "progress", `playlists_${playlistId}`),
    {
      playlistId,
      completed,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  ).catch(() => emitOfflineStatus());
}

function emitOfflineStatus(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("learning-storage-offline"));
}

function emitStorageHydrated(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("learning-storage-hydrated"));
}

function parseJson<T>(value: string | null, fallback: T): T {
  if (!value) return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function createDefaultDLProgress(): boolean[][] {
  return [
    new Array<boolean>(7).fill(false),
    new Array<boolean>(10).fill(false),
    new Array<boolean>(11).fill(false),
    new Array<boolean>(11).fill(false),
    new Array<boolean>(12).fill(false),
    new Array<boolean>(13).fill(false),
    new Array<boolean>(20).fill(false),
  ];
}

export function getDLProgress(): boolean[][] {
  if (typeof window === "undefined") return [];
  const stored = readLocalStorage(KEYS.DL_PROGRESS);
  if (!stored) {
    return createDefaultDLProgress();
  }
  const parsed = parseJson<unknown>(stored, null);
  if (
    Array.isArray(parsed) &&
    parsed.every(
      (row) => Array.isArray(row) && row.every((cell) => typeof cell === "boolean")
    )
  ) {
    return parsed as boolean[][];
  }
  return createDefaultDLProgress();
}

export function setDLProgress(progress: boolean[][]): void {
  writeLocalStorage(KEYS.DL_PROGRESS, JSON.stringify(progress));
}

export function toggleVideo(day: number, videoIndex: number): void {
  const progress = getDLProgress();
  if (!progress[day] || videoIndex < 0 || videoIndex >= progress[day].length) {
    return;
  }
  progress[day][videoIndex] = !progress[day][videoIndex];
  setDLProgress(progress);
}

export function getSubjectProgress(subjectId: string): SubjectProgress {
  if (typeof window === "undefined") return { units: [] };
  const key = `subject_${subjectId}_progress`;
  return parseJson<SubjectProgress>(readLocalStorage(key), { units: [] });
}

export function setSubjectProgress(
  subjectId: string,
  progress: SubjectProgress
): void {
  const key = `subject_${subjectId}_progress`;
  const wrote = writeLocalStorage(key, JSON.stringify(progress), false);
  if (wrote) {
    syncSubjectToFirestore(subjectId, progress);
  }
}

export function getSubjectSyllabusVersion(subjectId: string): string {
  if (typeof window === "undefined") return "";
  const key = `subject_${subjectId}_syllabus_version`;
  return readLocalStorage(key) || "";
}

export function setSubjectSyllabusVersion(
  subjectId: string,
  version: string
): void {
  const key = `subject_${subjectId}_syllabus_version`;
  const wrote = writeLocalStorage(key, version, false);
  if (wrote) {
    syncSubjectSyllabusVersionToFirestore(subjectId, version);
  }
}

export function toggleSubjectTopic(
  subjectId: string,
  unitIndex: number,
  topicIndex: number
): void {
  const progress = getSubjectProgress(subjectId);
  if (progress.units[unitIndex]) {
    progress.units[unitIndex].topics[topicIndex] =
      !progress.units[unitIndex].topics[topicIndex];
    setSubjectProgress(subjectId, progress);
  }
}

export function getSubjectNotes(subjectId: string): string {
  if (typeof window === "undefined") return "";
  const key = `subject_${subjectId}_notes`;
  return readLocalStorage(key) || "";
}

export function setSubjectNotes(subjectId: string, notes: string): void {
  const key = `subject_${subjectId}_notes`;
  const wrote = writeLocalStorage(key, notes, false);
  if (wrote) {
    syncSubjectNotesToFirestore(subjectId, notes);
  }
}

export function getImportedPlaylists(scopeId: string): ImportedPlaylist[] {
  if (typeof window === "undefined") return [];
  return parseJson<ImportedPlaylist[]>(
    readLocalStorage(`imported_playlists_${scopeId}`),
    []
  );
}

export function setImportedPlaylists(
  scopeId: string,
  playlists: ImportedPlaylist[]
): void {
  const previousPlaylists = getImportedPlaylists(scopeId);
  const wrote = writeLocalStorage(
    `imported_playlists_${scopeId}`,
    JSON.stringify(playlists),
    false
  );
  if (wrote) {
    syncPlaylistScopeToFirestore(scopeId, playlists, previousPlaylists).catch(
      () => emitOfflineStatus()
    );
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("learning-playlists-changed"));
    }
  }
}

export function getPlaylistCompleted(playlistId: string): string[] {
  if (typeof window === "undefined") return [];
  return parseJson<string[]>(
    readLocalStorage(`playlist_progress_${playlistId}`),
    []
  );
}

export function setPlaylistCompleted(
  playlistId: string,
  completed: string[]
): void {
  const wrote = writeLocalStorage(
    `playlist_progress_${playlistId}`,
    JSON.stringify(completed),
    false
  );
  if (wrote) {
    syncPlaylistCompletionToFirestore(playlistId, completed);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("learning-playlist-progress-changed"));
    }
  }
}

export function getVideoWatchProgress(videoKey: string): VideoWatchProgress {
  const saved = parseJson<unknown>(
    readLocalStorage(`video_watch_progress_${encodeURIComponent(videoKey)}`),
    null
  );
  if (
    !isPlainRecord(saved) ||
    typeof saved.seconds !== "number" ||
    !Number.isFinite(saved.seconds) ||
    typeof saved.duration !== "number" ||
    !Number.isFinite(saved.duration)
  ) {
    return { seconds: 0, duration: 0 };
  }
  const duration = Math.max(0, saved.duration);
  return {
    seconds: duration > 0 ? Math.max(0, Math.min(saved.seconds, duration)) : 0,
    duration,
  };
}

export function setVideoWatchProgress(
  videoKey: string,
  seconds: number,
  duration: number
): void {
  if (!Number.isFinite(seconds) || !Number.isFinite(duration) || duration <= 0) {
    return;
  }
  const progress: VideoWatchProgress = {
    seconds: Math.max(0, Math.min(seconds, duration)),
    duration,
  };
  const wrote = writeLocalStorage(
    `video_watch_progress_${encodeURIComponent(videoKey)}`,
    JSON.stringify(progress)
  );
  if (wrote && typeof window !== "undefined") {
    window.dispatchEvent(new Event("learning-video-watch-progress-changed"));
  }
}

function normalizeChecklistItems(raw: unknown): ChecklistItem[] {
  if (!Array.isArray(raw)) return [];
  const result: ChecklistItem[] = [];
  for (const item of raw) {
    if (!isPlainRecord(item)) continue;
    if (typeof item.id !== "string" || typeof item.title !== "string") continue;

    const kind: ChecklistItem["kind"] = item.kind === "read" ? "read" : "task";
    const normalized: ChecklistItem = {
      id: item.id,
      title: item.title,
      kind,
      completed: typeof item.completed === "boolean" ? item.completed : false,
      createdAt: coerceTimestampMs(item.createdAt, Date.now()),
    };

    if (typeof item.subjectId === "string" && item.subjectId) {
      normalized.subjectId = item.subjectId;
    }

    if (typeof item.description === "string" && item.description) {
      normalized.description = item.description;
    }
    if (typeof item.resourceUrl === "string" && item.resourceUrl) {
      normalized.resourceUrl = item.resourceUrl;
    }
    if (typeof item.attachmentId === "string" && item.attachmentId) {
      normalized.attachmentId = item.attachmentId;
    }

    result.push(normalized);
  }
  return result;
}

export function getChecklistItems(): ChecklistItem[] {
  if (typeof window === "undefined") return [];
  return normalizeChecklistItems(
    parseJson<unknown>(readLocalStorage(KEYS.CHECKLIST), [])
  );
}

export function setChecklistItems(items: ChecklistItem[]): void {
  const normalized = normalizeChecklistItems(items);
  writeLocalStorage(KEYS.CHECKLIST, JSON.stringify(normalized));
}

export function getStreakData(): StreakData {
  if (typeof window === "undefined") {
    return { current: 0, lastActive: "", longest: 0 };
  }
  const stored = readLocalStorage(KEYS.STREAK_DATA);
  if (!stored) {
    return { current: 0, lastActive: "", longest: 0 };
  }
  const parsed = parseJson<unknown>(stored, null);
  if (!isPlainRecord(parsed)) {
    return { current: 0, lastActive: "", longest: 0 };
  }
  return {
    current:
      typeof parsed.current === "number" && Number.isFinite(parsed.current)
        ? Math.max(0, Math.floor(parsed.current))
        : 0,
    lastActive: typeof parsed.lastActive === "string" ? parsed.lastActive : "",
    longest:
      typeof parsed.longest === "number" && Number.isFinite(parsed.longest)
        ? Math.max(0, Math.floor(parsed.longest))
        : 0,
  };
}

export function setStreakData(data: StreakData): void {
  writeLocalStorage(KEYS.STREAK_DATA, JSON.stringify(data));
}

export function updateStreak(): void {
  const streak = getStreakData();
  const today = new Date().toISOString().split("T")[0];

  if (streak.lastActive === today) return;

  if (!streak.lastActive) {
    streak.current = Math.max(1, streak.current);
    if (streak.current > streak.longest) {
      streak.longest = streak.current;
    }
    streak.lastActive = today;
    setStreakData(streak);
    return;
  }

  const lastDate = new Date(streak.lastActive);
  const todayDate = new Date(today);
  const diffDays = Math.floor(
    (todayDate.getTime() - lastDate.getTime()) / (1000 * 60 * 60 * 24)
  );

  if (Number.isNaN(diffDays) || diffDays > 1) {
    streak.current = 1;
    if (streak.current > streak.longest) {
      streak.longest = streak.current;
    }
  } else if (diffDays === 1) {
    streak.current += 1;
    if (streak.current > streak.longest) {
      streak.longest = streak.current;
    }
  }

  streak.lastActive = today;
  setStreakData(streak);
}

export function getBadgesEarned(): string[] {
  if (typeof window === "undefined") return [];
  const parsed = parseJson<unknown>(readLocalStorage(KEYS.BADGES_EARNED), []);
  return Array.isArray(parsed)
    ? parsed.filter((item): item is string => typeof item === "string")
    : [];
}

export function setBadgesEarned(badges: string[]): void {
  writeLocalStorage(KEYS.BADGES_EARNED, JSON.stringify(badges));
}

export function earnBadge(badgeId: string): boolean {
  const badges = getBadgesEarned();
  if (!badges.includes(badgeId)) {
    badges.push(badgeId);
    setBadgesEarned(badges);
    return true;
  }
  return false;
}

export function getActivityLog(): ActivityLog[] {
  if (typeof window === "undefined") return [];
  const parsed = parseJson<unknown>(readLocalStorage(KEYS.ACTIVITY_LOG), []);
  return Array.isArray(parsed) ? (parsed as ActivityLog[]) : [];
}

export function addActivityLog(activity: ActivityLog): void {
  const log = getActivityLog();
  log.unshift(activity);
  if (log.length > 50) {
    log.pop();
  }
  writeLocalStorage(KEYS.ACTIVITY_LOG, JSON.stringify(log));

  const counts = getDailyActivityCounts();
  const dateKey = formatDateKey(activity.timestamp);
  counts[dateKey] = (counts[dateKey] ?? 0) + 1;
  setDailyActivityCounts(counts);
}

function normalizeAssignments(raw: unknown): Assignment[] {
  if (!Array.isArray(raw)) return [];
  const validKinds = new Set<AssignmentKind>([
    "assignment",
    "lab",
    "project",
    "exam",
  ]);
  const validStatuses = new Set<AssignmentStatus>([
    "todo",
    "in-progress",
    "done",
  ]);
  const validPriorities = new Set<AssignmentPriority>([
    "low",
    "medium",
    "high",
  ]);

  const result: Assignment[] = [];
  for (const item of raw) {
    if (!isPlainRecord(item)) continue;
    if (typeof item.id !== "string" || typeof item.title !== "string") continue;

    const now = Date.now();
    const kind = validKinds.has(item.kind as AssignmentKind)
      ? (item.kind as AssignmentKind)
      : "assignment";
    const status = validStatuses.has(item.status as AssignmentStatus)
      ? (item.status as AssignmentStatus)
      : "todo";
    const priority = validPriorities.has(item.priority as AssignmentPriority)
      ? (item.priority as AssignmentPriority)
      : "medium";

    const normalized: Assignment = {
      ...(item as Record<string, unknown>),
      id: item.id,
      title: item.title,
      subjectId:
        typeof item.subjectId === "string" && item.subjectId
          ? item.subjectId
          : "general",
      kind,
      dueDate: typeof item.dueDate === "string" ? item.dueDate : "",
      estimatedHours: sanitizeEstimatedHours(item.estimatedHours),
      status,
      priority,
      createdAt: coerceTimestampMs(item.createdAt, now),
      updatedAt: coerceTimestampMs(item.updatedAt, now),
    };

    if (typeof item.notes === "string") {
      normalized.notes = item.notes;
    } else {
      delete normalized.notes;
    }

    result.push(normalized);
  }
  return result;
}

export function getAssignments(): Assignment[] {
  if (typeof window === "undefined") return [];
  return normalizeAssignments(
    parseJson<unknown>(readLocalStorage(KEYS.PLANNER_ASSIGNMENTS), [])
  );
}

export function setAssignments(items: Assignment[]): void {
  const normalized = normalizeAssignments(items);
  writeLocalStorage(KEYS.PLANNER_ASSIGNMENTS, JSON.stringify(normalized));
}

function normalizeFocusSessions(raw: unknown): FocusSession[] {
  if (!Array.isArray(raw)) return [];
  const validModes = new Set<PomodoroMode>([
    "focus",
    "short-break",
    "long-break",
  ]);

  const result: FocusSession[] = [];
  for (const item of raw) {
    if (!isPlainRecord(item)) continue;
    if (typeof item.id !== "string") continue;
    if (!validModes.has(item.mode as PomodoroMode)) continue;
    if (
      typeof item.durationMinutes !== "number" ||
      !Number.isFinite(item.durationMinutes) ||
      item.durationMinutes < 0
    ) {
      continue;
    }

    const completedAt = coerceTimestampMs(item.completedAt, Date.now());
    const dateKey =
      typeof item.dateKey === "string" && /^\d{4}-\d{2}-\d{2}$/.test(item.dateKey)
        ? item.dateKey
        : formatDateKey(completedAt);

    const session: FocusSession = {
      id: item.id,
      subjectId:
        typeof item.subjectId === "string" && item.subjectId
          ? item.subjectId
          : "general",
      mode: item.mode as PomodoroMode,
      durationMinutes: item.durationMinutes,
      completedAt,
      dateKey,
      ...(typeof item.assignmentId === "string" && item.assignmentId
        ? { assignmentId: item.assignmentId }
        : {}),
      ...(typeof item.label === "string" && item.label
        ? { label: item.label }
        : {}),
    };
    result.push(session);
  }

  return result;
}

function capFocusSessions(sessions: FocusSession[]): FocusSession[] {
  if (sessions.length <= MAX_FOCUS_SESSIONS) return sessions;
  return [...sessions]
    .sort((a, b) => b.completedAt - a.completedAt)
    .slice(0, MAX_FOCUS_SESSIONS);
}

export function getFocusSessions(): FocusSession[] {
  if (typeof window === "undefined") return [];
  return normalizeFocusSessions(
    parseJson<unknown>(readLocalStorage(KEYS.FOCUS_SESSIONS), [])
  );
}

export function setFocusSessions(sessions: FocusSession[]): void {
  const capped = capFocusSessions(normalizeFocusSessions(sessions));
  writeLocalStorage(KEYS.FOCUS_SESSIONS, JSON.stringify(capped));
}

export function addFocusSession(session: FocusSession): FocusSession[] {
  const existing = getFocusSessions();
  const next = capFocusSessions(normalizeFocusSessions([session, ...existing]));
  writeLocalStorage(KEYS.FOCUS_SESSIONS, JSON.stringify(next));
  return next;
}

export function getPomodoroTimerState(): PomodoroTimerState | null {
  if (typeof window === "undefined") return null;
  const raw = readLocalStorage(KEYS.POMODORO_TIMER);
  if (!raw) return null;
  const parsed = parseJson<unknown>(raw, null);
  if (!isPlainRecord(parsed)) return null;

  const validModes = new Set<PomodoroMode>([
    "focus",
    "short-break",
    "long-break",
  ]);
  const validStatuses = new Set<PomodoroStatus>([
    "idle",
    "running",
    "paused",
  ]);

  if (
    !validModes.has(parsed.mode as PomodoroMode) ||
    !validStatuses.has(parsed.status as PomodoroStatus)
  ) {
    return null;
  }

  const focusMinutes =
    typeof parsed.focusMinutes === "number" && Number.isFinite(parsed.focusMinutes)
      ? Math.min(180, Math.max(1, Math.round(parsed.focusMinutes)))
      : 25;
  const breakMinutes =
    typeof parsed.breakMinutes === "number" && Number.isFinite(parsed.breakMinutes)
      ? Math.min(60, Math.max(1, Math.round(parsed.breakMinutes)))
      : 5;
  const longBreakMinutes =
    typeof parsed.longBreakMinutes === "number" &&
    Number.isFinite(parsed.longBreakMinutes)
      ? Math.min(90, Math.max(1, Math.round(parsed.longBreakMinutes)))
      : Math.min(90, Math.max(15, breakMinutes * 3));

  return {
    mode: parsed.mode as PomodoroMode,
    focusMinutes,
    breakMinutes,
    longBreakMinutes,
    status: parsed.status as PomodoroStatus,
    remainingSeconds:
      typeof parsed.remainingSeconds === "number" &&
      Number.isFinite(parsed.remainingSeconds)
        ? Math.max(0, Math.floor(parsed.remainingSeconds))
        : focusMinutes * 60,
    targetEndMs:
      typeof parsed.targetEndMs === "number" && Number.isFinite(parsed.targetEndMs)
        ? parsed.targetEndMs
        : null,
    subjectId:
      typeof parsed.subjectId === "string" && parsed.subjectId
        ? parsed.subjectId
        : "general",
    ...(typeof parsed.assignmentId === "string" && parsed.assignmentId
      ? { assignmentId: parsed.assignmentId }
      : {}),
    completedPomodoros:
      typeof parsed.completedPomodoros === "number" &&
      Number.isFinite(parsed.completedPomodoros)
        ? Math.max(0, Math.floor(parsed.completedPomodoros))
        : 0,
  };
}

export function setPomodoroTimerState(state: PomodoroTimerState | null): void {
  if (state === null) {
    removeLocalStorage(KEYS.POMODORO_TIMER);
    return;
  }
  writeLocalStorage(KEYS.POMODORO_TIMER, JSON.stringify(state));
}

function normalizeFlashcards(raw: unknown): Flashcard[] {
  if (!Array.isArray(raw)) return [];
  const validTypes = new Set<FlashcardType>(["qa", "cloze"]);

  const result: Flashcard[] = [];
  for (const item of raw) {
    if (!isPlainRecord(item)) continue;
    if (
      typeof item.id !== "string" ||
      typeof item.front !== "string" ||
      typeof item.back !== "string"
    ) {
      continue;
    }

    const now = Date.now();
    const card: Flashcard = {
      id: item.id,
      subjectId:
        typeof item.subjectId === "string" && item.subjectId
          ? item.subjectId
          : "general",
      ...(typeof item.chapterId === "string" && item.chapterId
        ? { chapterId: item.chapterId }
        : {}),
      type: validTypes.has(item.type as FlashcardType)
        ? (item.type as FlashcardType)
        : "qa",
      front: item.front,
      back: item.back,
      tags: Array.isArray(item.tags)
        ? item.tags.filter((t): t is string => typeof t === "string")
        : [],
      repetitions:
        typeof item.repetitions === "number" && Number.isFinite(item.repetitions)
          ? Math.max(0, Math.floor(item.repetitions))
          : 0,
      intervalDays:
        typeof item.intervalDays === "number" && Number.isFinite(item.intervalDays)
          ? Math.max(0, item.intervalDays)
          : 0,
      easeFactor:
        typeof item.easeFactor === "number" && Number.isFinite(item.easeFactor)
          ? Math.max(1.3, item.easeFactor)
          : 2.5,
      dueAt: coerceTimestampMs(item.dueAt, now),
      lapses:
        typeof item.lapses === "number" && Number.isFinite(item.lapses)
          ? Math.max(0, Math.floor(item.lapses))
          : 0,
      createdAt: coerceTimestampMs(item.createdAt, now),
      updatedAt: coerceTimestampMs(item.updatedAt, now),
      ...(typeof item.sourceNoteId === "string" && item.sourceNoteId
        ? { sourceNoteId: item.sourceNoteId }
        : {}),
      ...(item.lastReviewedAt !== undefined
        ? { lastReviewedAt: coerceTimestampMs(item.lastReviewedAt, now) }
        : {}),
    };

    result.push(card);
  }
  return result;
}

export function getFlashcards(): Flashcard[] {
  if (typeof window === "undefined") return [];
  return normalizeFlashcards(
    parseJson<unknown>(readLocalStorage(KEYS.SRS_FLASHCARDS), [])
  );
}

export function setFlashcards(cards: Flashcard[]): void {
  const normalized = normalizeFlashcards(cards);
  writeLocalStorage(KEYS.SRS_FLASHCARDS, JSON.stringify(normalized));
}

function normalizeVaultNotes(raw: unknown): VaultNote[] {
  if (!Array.isArray(raw)) return [];
  const result: VaultNote[] = [];

  for (const item of raw) {
    if (!isPlainRecord(item)) continue;
    if (typeof item.id !== "string" || typeof item.title !== "string") continue;

    const now = Date.now();
    result.push({
      id: item.id,
      title: item.title,
      subjectId:
        typeof item.subjectId === "string" && item.subjectId
          ? item.subjectId
          : "general",
      ...(typeof item.chapterId === "string" && item.chapterId
        ? { chapterId: item.chapterId }
        : {}),
      tags: Array.isArray(item.tags)
        ? item.tags.filter((t): t is string => typeof t === "string")
        : [],
      content: typeof item.content === "string" ? item.content : "",
      ...(typeof item.pinned === "boolean" ? { pinned: item.pinned } : {}),
      createdAt: coerceTimestampMs(item.createdAt, now),
      updatedAt: coerceTimestampMs(item.updatedAt, now),
    });
  }

  return result;
}

export function getVaultNotes(): VaultNote[] {
  if (typeof window === "undefined") return [];
  return normalizeVaultNotes(
    parseJson<unknown>(readLocalStorage(KEYS.VAULT_NOTES), [])
  );
}

export function setVaultNotes(notes: VaultNote[]): void {
  const normalized = normalizeVaultNotes(notes);
  writeLocalStorage(KEYS.VAULT_NOTES, JSON.stringify(normalized));
}

function normalizeDailyActivityCounts(
  raw: unknown,
  referenceMs: number = Date.now(),
  maxDays: number = MAX_DAILY_ACTIVITY_DAYS
): Record<string, number> {
  if (!isPlainRecord(raw)) return {};

  const refDate = new Date(Number.isFinite(referenceMs) ? referenceMs : Date.now());
  const todayMidday = new Date(
    refDate.getFullYear(),
    refDate.getMonth(),
    refDate.getDate(),
    12,
    0,
    0,
    0
  ).getTime();

  const normalized: Record<string, number> = {};
  for (const [key, val] of Object.entries(raw)) {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
    if (!match) continue;
    if (typeof val !== "number" || !Number.isFinite(val) || val <= 0) continue;

    const year = Number(match[1]);
    const month = Number(match[2]);
    const day = Number(match[3]);
    const d = new Date(year, month - 1, day, 12, 0, 0, 0);
    if (
      d.getFullYear() !== year ||
      d.getMonth() !== month - 1 ||
      d.getDate() !== day
    ) {
      continue;
    }

    const diffDays = Math.round((todayMidday - d.getTime()) / 86_400_000);
    if (diffDays > maxDays) continue;

    normalized[key] = Math.floor(val);
  }

  return normalized;
}

export function getDailyActivityCounts(): Record<string, number> {
  if (typeof window === "undefined") return {};
  const parsed = parseJson<unknown>(
    readLocalStorage(KEYS.DAILY_ACTIVITY_COUNTS),
    {}
  );
  if (!isPlainRecord(parsed)) return {};

  const result: Record<string, number> = {};
  for (const [key, val] of Object.entries(parsed)) {
    if (
      /^\d{4}-\d{2}-\d{2}$/.test(key) &&
      typeof val === "number" &&
      Number.isFinite(val) &&
      val > 0
    ) {
      result[key] = Math.floor(val);
    }
  }
  return result;
}

export function setDailyActivityCounts(counts: Record<string, number>): void {
  const pruned = normalizeDailyActivityCounts(counts);
  writeLocalStorage(KEYS.DAILY_ACTIVITY_COUNTS, JSON.stringify(pruned));
}

export function getStoredUserName(): string {
  if (typeof window === "undefined") return "";
  return readLocalStorage(KEYS.USER_NAME)?.trim() || "";
}

export function getUserName(): string {
  if (typeof window === "undefined") return "Aditya Kumar Shah";
  return readLocalStorage(KEYS.USER_NAME) || "Aditya Kumar Shah";
}

export function setUserName(name: string): void {
  writeLocalStorage(KEYS.USER_NAME, name.trim());
}

export function getUserSemester(): string {
  if (typeof window === "undefined") return "";
  return readLocalStorage(KEYS.USER_SEMESTER) || "";
}

export function setUserSemester(semester: string): void {
  writeLocalStorage(KEYS.USER_SEMESTER, semester.trim());
}

export function getOnboardingStatus(): string {
  return readLocalStorage(KEYS.ONBOARDING_STATUS) || "";
}

export function setOnboardingStatus(status: "completed" | "dismissed"): void {
  writeLocalStorage(KEYS.ONBOARDING_STATUS, status);
}

const HEX_COLOR_PATTERN = /^#[0-9a-fA-F]{6}$/;

function normalizeUserSubjects(raw: unknown): SubjectTrack[] {
  if (!Array.isArray(raw)) {
    return [...DEFAULT_SUBJECT_TRACKS];
  }

  const seen = new Set<string>();
  const custom: SubjectTrack[] = [];

  for (const item of raw) {
    if (!isPlainRecord(item)) continue;
    const id = typeof item.id === "string" ? item.id.trim() : "";
    const name = typeof item.name === "string" ? item.name.trim() : "";
    if (!id || !name || id === "all" || id === "general") continue;
    if (seen.has(id)) continue;

    seen.add(id);
    const accentColor =
      typeof item.accentColor === "string" &&
      HEX_COLOR_PATTERN.test(item.accentColor.trim())
        ? item.accentColor.trim()
        : SUBJECT_ACCENT_PALETTE[custom.length % SUBJECT_ACCENT_PALETTE.length];

    custom.push({
      id,
      name: name.slice(0, 60),
      accentColor,
      ...(typeof item.semester === "string" && item.semester.trim()
        ? { semester: item.semester.trim().slice(0, 40) }
        : {}),
      kind: item.kind === "elective" ? "elective" : "semester",
      ...(typeof item.courseCode === "string" && item.courseCode.trim()
        ? { courseCode: item.courseCode.trim().slice(0, 40) }
        : {}),
      ...(item.curriculumId === "ioe-computer-engineering"
        ? { curriculumId: item.curriculumId }
        : {}),
      ...(typeof item.syllabusUrl === "string" && item.syllabusUrl.startsWith("/syllabi/computer-engineering/")
        ? { syllabusUrl: item.syllabusUrl.slice(0, 300) }
        : {}),
      ...(Array.isArray(item.chapters)
        ? { chapters: item.chapters.filter((chapter): chapter is { id: string; title: string } =>
            isPlainRecord(chapter) && typeof chapter.id === "string" && typeof chapter.title === "string"
          ).slice(0, 200).map((chapter) => ({ id: chapter.id.slice(0, 100), title: chapter.title.slice(0, 120) })) }
        : {}),
    });
  }

  return [...custom, GENERAL_SUBJECT_TRACK];
}

export function getUserSubjects(): SubjectTrack[] {
  if (typeof window === "undefined") return [...DEFAULT_SUBJECT_TRACKS];
  const raw = readLocalStorage(KEYS.USER_SUBJECTS);
  if (!raw) return [...DEFAULT_SUBJECT_TRACKS];
  return normalizeUserSubjects(parseJson<unknown>(raw, null));
}

export function setUserSubjects(tracks: SubjectTrack[]): void {
  const normalized = normalizeUserSubjects(tracks);
  writeLocalStorage(KEYS.USER_SUBJECTS, JSON.stringify(normalized));
}

export function getUserTagline(): string {
  if (typeof window === "undefined") return "";
  return (
    readLocalStorage(KEYS.USER_TAGLINE) ||
    "Tracking my learning journey - one video, one chapter at a time."
  );
}

export function setUserTagline(tagline: string): void {
  writeLocalStorage(KEYS.USER_TAGLINE, tagline);
}

export function getPlaybackSpeed(): number {
  if (typeof window === "undefined") return 1;
  return parseFloat(readLocalStorage(KEYS.PLAYBACK_SPEED) || "1");
}

export function setPlaybackSpeed(speed: number): void {
  writeLocalStorage(KEYS.PLAYBACK_SPEED, speed.toString());
}

export function exportProgress(): string {
  if (typeof window === "undefined") return "{}";
  const data = Object.fromEntries(collectAppLocalStorage(activeUid));
  return JSON.stringify(data, null, 2);
}

export function importProgress(jsonString: string): boolean {
  try {
    if (typeof window === "undefined") return false;
    const data: unknown = JSON.parse(jsonString);
    if (typeof data !== "object" || data === null || Array.isArray(data)) {
      return false;
    }

    for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
      if (!isMirroredAppKey(key)) continue;
      if (
        value === undefined ||
        typeof value === "function" ||
        typeof value === "symbol"
      ) {
        continue;
      }

      if (typeof value === "string") {
        writeLocalStorage(key, value);
      } else {
        try {
          const serialized = JSON.stringify(value);
          if (typeof serialized === "string") {
            writeLocalStorage(key, serialized);
          }
        } catch {
          // Skip unserializable values
        }
      }
    }

    return true;
  } catch {
    return false;
  }
}

export function resetAllProgress(): void {
  if (typeof window === "undefined") return;

  const entries = collectAppLocalStorage(activeUid);
  const removedKeys = new Set<string>();
  entries.forEach(([key]) => {
    removedKeys.add(key);
    removeLocalStorage(key);
  });

  if (activeUid && db && !suppressCloudWrites) {
    for (const routedKey of DEDICATED_ROUTED_KEYS) {
      if (!removedKeys.has(routedKey)) {
        syncKeyToFirestore(routedKey, null, null);
      }
    }
  }
}
