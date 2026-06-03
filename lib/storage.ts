import {
  doc,
  getDoc,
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
};

const MIRRORED_PREFIXES = [
  "subject_",
  "imported_playlists_",
  "playlist_progress_",
];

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
  const hasLocalData = collectAppLocalStorage().length > 0;

  if (!db) {
    return { hasRemoteData: false, hasLocalData };
  }

  try {
    const snapshot = await getDoc(doc(db, "users", uid, "app", "state"));
    const remoteKeys = snapshot.exists()
      ? (snapshot.data().keys as Record<string, string | null> | undefined)
      : undefined;
    const hasRemoteData = Boolean(remoteKeys && Object.keys(remoteKeys).length);

    if (remoteKeys && hasRemoteData) {
      suppressCloudWrites = true;
      Object.entries(remoteKeys).forEach(([key, value]) => {
        if (value === null) {
          localStorage.removeItem(key);
        } else {
          localStorage.setItem(key, value);
        }
      });
      suppressCloudWrites = false;
    }

    return { hasRemoteData, hasLocalData };
  } catch {
    emitOfflineStatus();
    return { hasRemoteData: false, hasLocalData };
  } finally {
    suppressCloudWrites = false;
  }
}

export async function migrateLocalProgressToFirestore(uid: string): Promise<void> {
  setStorageUser(uid);
  if (!db) return;

  const keys = Object.fromEntries(collectAppLocalStorage());
  await setDoc(
    doc(db, "users", uid, "app", "state"),
    {
      keys,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  );
}

function collectAppLocalStorage(): [string, string][] {
  if (typeof window === "undefined") return [];

  const tracked = new Set<string>(Object.values(KEYS));
  const entries: [string, string][] = [];

  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index);
    if (!key) continue;

    const mirrored =
      tracked.has(key) || MIRRORED_PREFIXES.some((prefix) => key.startsWith(prefix));
    if (mirrored) {
      const value = localStorage.getItem(key);
      if (value !== null) entries.push([key, value]);
    }
  }

  return entries;
}

function writeLocalStorage(key: string, value: string): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(key, value);
  syncKeyToFirestore(key, value);
}

function removeLocalStorage(key: string): void {
  if (typeof window === "undefined") return;
  localStorage.removeItem(key);
  syncKeyToFirestore(key, null);
}

function syncKeyToFirestore(key: string, value: string | null): void {
  if (!activeUid || !db || suppressCloudWrites) return;

  setDoc(
    doc(db, "users", activeUid, "app", "state"),
    {
      keys: {
        [key]: value,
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

function syncPlaylistToFirestore(scopeId: string, playlist: ImportedPlaylist): void {
  if (!activeUid || !db || suppressCloudWrites) return;

  setDoc(
    doc(db, "users", activeUid, "playlists", playlist.playlistId),
    {
      ...playlist,
      scopeId,
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  ).catch(() => emitOfflineStatus());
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
  const stored = localStorage.getItem(KEYS.DL_PROGRESS);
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
  return parseJson<SubjectProgress>(localStorage.getItem(key), { units: [] });
}

export function setSubjectProgress(
  subjectId: string,
  progress: SubjectProgress
): void {
  const key = `subject_${subjectId}_progress`;
  writeLocalStorage(key, JSON.stringify(progress));
  syncSubjectToFirestore(subjectId, progress);
}

export function getSubjectSyllabusVersion(subjectId: string): string {
  if (typeof window === "undefined") return "";
  const key = `subject_${subjectId}_syllabus_version`;
  return localStorage.getItem(key) || "";
}

export function setSubjectSyllabusVersion(
  subjectId: string,
  version: string
): void {
  const key = `subject_${subjectId}_syllabus_version`;
  writeLocalStorage(key, version);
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
  return localStorage.getItem(key) || "";
}

export function setSubjectNotes(subjectId: string, notes: string): void {
  const key = `subject_${subjectId}_notes`;
  writeLocalStorage(key, notes);
  syncSubjectNotesToFirestore(subjectId, notes);
}

export function getImportedPlaylists(scopeId: string): ImportedPlaylist[] {
  if (typeof window === "undefined") return [];
  return parseJson<ImportedPlaylist[]>(
    localStorage.getItem(`imported_playlists_${scopeId}`),
    []
  );
}

export function setImportedPlaylists(
  scopeId: string,
  playlists: ImportedPlaylist[]
): void {
  writeLocalStorage(`imported_playlists_${scopeId}`, JSON.stringify(playlists));
  playlists.forEach((playlist) => syncPlaylistToFirestore(scopeId, playlist));
}

export function getPlaylistCompleted(playlistId: string): string[] {
  if (typeof window === "undefined") return [];
  return parseJson<string[]>(
    localStorage.getItem(`playlist_progress_${playlistId}`),
    []
  );
}

export function setPlaylistCompleted(
  playlistId: string,
  completed: string[]
): void {
  writeLocalStorage(`playlist_progress_${playlistId}`, JSON.stringify(completed));
  syncPlaylistCompletionToFirestore(playlistId, completed);
}

export function getStreakData(): StreakData {
  if (typeof window === "undefined") {
    return { current: 0, lastActive: "", longest: 0 };
  }
  const stored = localStorage.getItem(KEYS.STREAK_DATA);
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
  return parseJson<string[]>(localStorage.getItem(KEYS.BADGES_EARNED), []);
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
  return parseJson<ActivityLog[]>(localStorage.getItem(KEYS.ACTIVITY_LOG), []);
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
  return localStorage.getItem(KEYS.USER_NAME) || "Aditya Kumar Shah";
}

export function setUserName(name: string): void {
  writeLocalStorage(KEYS.USER_NAME, name);
}

export function getUserTagline(): string {
  if (typeof window === "undefined") return "";
  return (
    localStorage.getItem(KEYS.USER_TAGLINE) ||
    "Tracking my learning journey - one video, one chapter at a time."
  );
}

export function setUserTagline(tagline: string): void {
  writeLocalStorage(KEYS.USER_TAGLINE, tagline);
}

export function getPlaybackSpeed(): number {
  if (typeof window === "undefined") return 1;
  return parseFloat(localStorage.getItem(KEYS.PLAYBACK_SPEED) || "1");
}

export function setPlaybackSpeed(speed: number): void {
  writeLocalStorage(KEYS.PLAYBACK_SPEED, speed.toString());
}

export function exportProgress(): string {
  if (typeof window === "undefined") return "{}";
  const data = Object.fromEntries(collectAppLocalStorage());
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

  Object.values(KEYS).forEach((key) => removeLocalStorage(key));

  const keysToRemove: string[] = [];
  for (let index = 0; index < localStorage.length; index += 1) {
    const key = localStorage.key(index);
    if (
      key &&
      (key.startsWith("subject_") ||
        key.startsWith("imported_playlists_") ||
        key.startsWith("playlist_progress_"))
    ) {
      keysToRemove.push(key);
    }
  }

  keysToRemove.forEach((key) => removeLocalStorage(key));
}
