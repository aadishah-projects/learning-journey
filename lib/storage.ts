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

export interface StreakData {
  current: number;
  lastActive: string;
  longest: number;
}

export interface ActivityLog {
  type: "video" | "topic";
  name: string;
  subject?: string;
  timestamp: number;
}

export interface SubjectProgress {
  units: {
    name: string;
    topics: boolean[];
    topicNames?: string[];
  }[];
}

export interface ImportedPlaylistVideo {
  videoId: string;
  title: string;
  duration: string;
  durationSeconds: number;
}

export interface ImportedPlaylist {
  playlistId: string;
  playlistTitle: string;
  videos: ImportedPlaylistVideo[];
  addedAt: number;
  favorite?: boolean;
  separatePage?: boolean;
}

export interface ChecklistItem {
  id: string;
  title: string;
  description?: string;
  kind: "task" | "read";
  completed: boolean;
  resourceUrl?: string;
  attachmentId?: string;
  createdAt: number;
}

export interface VideoWatchProgress {
  seconds: number;
  duration: number;
}

const KEYS = {
  DL_PROGRESS: "dl_progress",
  STREAK_DATA: "streak_data",
  BADGES_EARNED: "badges_earned",
  ACTIVITY_LOG: "activity_log",
  USER_NAME: "user_name",
  USER_TAGLINE: "user_tagline",
  USER_GITHUB: "user_github",
  USER_LINKEDIN: "user_linkedin",
  USER_TWITTER: "user_twitter",
  THEME: "theme",
  PLAYBACK_SPEED: "playback_speed",
  CHECKLIST: "learning_checklist",
};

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

let activeUid: string | null = null;
let suppressCloudWrites = false;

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

    cloudData.appKeys[key] = value;
  });

  return cloudData;
}

async function writeCloudData(uid: string, cloudData: CloudData): Promise<void> {
  const database = db;
  if (!database) {
    throw new Error("Firestore is not configured.");
  }

  const writes: Promise<unknown>[] = [
    setDoc(
      doc(database, "users", uid, "app", "state"),
      {
        keys: cloudData.appKeys,
        updatedAt: serverTimestamp(),
      }
    ),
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

  await Promise.all(writes);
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
      if (typeof value === "string") {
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
      data.playlistId ||
      progressSnapshot.id.replace(/^playlists_/, "");

    if (Array.isArray(data.completed)) {
      remoteKeys[`${PLAYLIST_PROGRESS_PREFIX}${playlistId}`] = JSON.stringify(
        data.completed.filter((item): item is string => typeof item === "string")
      );
    }
  });

  return remoteKeys;
}

function normalizeRemotePlaylist(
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
  clearUserCache(uid);
  Object.entries(remoteKeys).forEach(([key, value]) => {
    localStorage.setItem(getScopedStorageKey(key, uid), value);
  });
  suppressCloudWrites = false;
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

function isMirroredAppKey(key: string): boolean {
  return (
    TRACKED_KEYS.has(key) ||
    MIRRORED_PREFIXES.some((prefix) => key.startsWith(prefix))
  );
}

function readLocalStorage(key: string): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(getScopedStorageKey(key));
}

function writeLocalStorage(key: string, value: string, syncCloud = true): void {
  if (typeof window === "undefined") return;
  const storageKey = getScopedStorageKey(key);
  const previousValue = localStorage.getItem(storageKey);
  localStorage.setItem(storageKey, value);
  if (syncCloud) {
    syncKeyToFirestore(key, value, previousValue);
  }
}

function removeLocalStorage(key: string, syncCloud = true): void {
  if (typeof window === "undefined") return;
  const storageKey = getScopedStorageKey(key);
  const previousValue = localStorage.getItem(storageKey);
  localStorage.removeItem(storageKey);
  if (syncCloud) {
    syncKeyToFirestore(key, null, previousValue);
  }
}

function syncKeyToFirestore(
  key: string,
  value: string | null,
  previousValue: string | null = null
): void {
  if (!activeUid || !db || suppressCloudWrites) return;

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

  setDoc(
    doc(db, "users", activeUid, "app", "state"),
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

export function getDLProgress(): boolean[][] {
  if (typeof window === "undefined") return [];
  const stored = readLocalStorage(KEYS.DL_PROGRESS);
  if (!stored) {
    const initial = [
      new Array(7).fill(false),
      new Array(10).fill(false),
      new Array(11).fill(false),
      new Array(11).fill(false),
      new Array(12).fill(false),
      new Array(13).fill(false),
      new Array(20).fill(false),
    ];
    writeLocalStorage(KEYS.DL_PROGRESS, JSON.stringify(initial));
    return initial;
  }
  return parseJson<boolean[][]>(stored, []);
}

export function setDLProgress(progress: boolean[][]): void {
  writeLocalStorage(KEYS.DL_PROGRESS, JSON.stringify(progress));
}

export function toggleVideo(day: number, videoIndex: number): void {
  const progress = getDLProgress();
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
  writeLocalStorage(key, JSON.stringify(progress), false);
  syncSubjectToFirestore(subjectId, progress);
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
  writeLocalStorage(key, version, false);
  syncSubjectSyllabusVersionToFirestore(subjectId, version);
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
  writeLocalStorage(key, notes, false);
  syncSubjectNotesToFirestore(subjectId, notes);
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
  writeLocalStorage(
    `imported_playlists_${scopeId}`,
    JSON.stringify(playlists),
    false
  );
  syncPlaylistScopeToFirestore(scopeId, playlists, previousPlaylists).catch(() =>
    emitOfflineStatus()
  );
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("learning-playlists-changed"));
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
  writeLocalStorage(
    `playlist_progress_${playlistId}`,
    JSON.stringify(completed),
    false
  );
  syncPlaylistCompletionToFirestore(playlistId, completed);
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("learning-playlist-progress-changed"));
  }
}

export function getVideoWatchProgress(videoKey: string): VideoWatchProgress {
  const saved = parseJson<VideoWatchProgress | null>(
    readLocalStorage(`video_watch_progress_${encodeURIComponent(videoKey)}`),
    null
  );
  if (!saved || !Number.isFinite(saved.seconds) || !Number.isFinite(saved.duration)) {
    return { seconds: 0, duration: 0 };
  }
  return {
    seconds: Math.max(0, saved.seconds),
    duration: Math.max(0, saved.duration),
  };
}

export function setVideoWatchProgress(
  videoKey: string,
  seconds: number,
  duration: number
): void {
  if (!Number.isFinite(seconds) || !Number.isFinite(duration) || duration <= 0) return;
  const progress = {
    seconds: Math.max(0, Math.min(seconds, duration)),
    duration,
  };
  writeLocalStorage(
    `video_watch_progress_${encodeURIComponent(videoKey)}`,
    JSON.stringify(progress)
  );
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event("learning-video-watch-progress-changed"));
  }
}

export function getChecklistItems(): ChecklistItem[] {
  if (typeof window === "undefined") return [];
  return parseJson<ChecklistItem[]>(readLocalStorage(KEYS.CHECKLIST), []);
}

export function setChecklistItems(items: ChecklistItem[]): void {
  writeLocalStorage(KEYS.CHECKLIST, JSON.stringify(items));
}

export function getStreakData(): StreakData {
  if (typeof window === "undefined") {
    return { current: 0, lastActive: "", longest: 0 };
  }
  const stored = readLocalStorage(KEYS.STREAK_DATA);
  if (!stored) {
    const today = new Date().toISOString().split("T")[0];
    const initial: StreakData = { current: 0, lastActive: today, longest: 0 };
    writeLocalStorage(KEYS.STREAK_DATA, JSON.stringify(initial));
    return initial;
  }
  return parseJson<StreakData>(stored, {
    current: 0,
    lastActive: "",
    longest: 0,
  });
}

export function setStreakData(data: StreakData): void {
  writeLocalStorage(KEYS.STREAK_DATA, JSON.stringify(data));
}

export function updateStreak(): void {
  const streak = getStreakData();
  const today = new Date().toISOString().split("T")[0];

  if (streak.lastActive === today) return;

  const lastDate = new Date(streak.lastActive);
  const todayDate = new Date(today);
  const diffDays = Math.floor(
    (todayDate.getTime() - lastDate.getTime()) / (1000 * 60 * 60 * 24)
  );

  if (diffDays === 1) {
    streak.current += 1;
    if (streak.current > streak.longest) {
      streak.longest = streak.current;
    }
  } else if (diffDays > 1) {
    streak.current = 1;
  }

  streak.lastActive = today;
  setStreakData(streak);
}

export function getBadgesEarned(): string[] {
  if (typeof window === "undefined") return [];
  return parseJson<string[]>(readLocalStorage(KEYS.BADGES_EARNED), []);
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
  return parseJson<ActivityLog[]>(readLocalStorage(KEYS.ACTIVITY_LOG), []);
}

export function addActivityLog(activity: ActivityLog): void {
  const log = getActivityLog();
  log.unshift(activity);
  if (log.length > 50) {
    log.pop();
  }
  writeLocalStorage(KEYS.ACTIVITY_LOG, JSON.stringify(log));
}

export function getUserName(): string {
  if (typeof window === "undefined") return "Aditya Kumar Shah";
  return readLocalStorage(KEYS.USER_NAME) || "Aditya Kumar Shah";
}

export function setUserName(name: string): void {
  writeLocalStorage(KEYS.USER_NAME, name);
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
    const data = JSON.parse(jsonString) as Record<string, unknown>;
    if (typeof window === "undefined") return false;

    Object.entries(data).forEach(([key, value]) => {
      if (typeof value === "string") {
        writeLocalStorage(key, value);
      } else {
        writeLocalStorage(key, JSON.stringify(value));
      }
    });

    return true;
  } catch {
    return false;
  }
}

export function resetAllProgress(): void {
  if (typeof window === "undefined") return;

  collectAppLocalStorage(activeUid).forEach(([key]) => removeLocalStorage(key));
}
