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

// localStorage keys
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

// Deep Learning Progress
export function getDLProgress(): boolean[][] {
  if (typeof window === "undefined") return [];
  const stored = localStorage.getItem(KEYS.DL_PROGRESS);
  if (!stored) {
    // Initialize 7 days with empty arrays
    const initial = [
      new Array(7).fill(false),
      new Array(10).fill(false),
      new Array(11).fill(false),
      new Array(11).fill(false),
      new Array(12).fill(false),
      new Array(13).fill(false),
      new Array(20).fill(false),
    ];
    localStorage.setItem(KEYS.DL_PROGRESS, JSON.stringify(initial));
    return initial;
  }
  return JSON.parse(stored);
}

export function setDLProgress(progress: boolean[][]): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEYS.DL_PROGRESS, JSON.stringify(progress));
}

export function toggleVideo(day: number, videoIndex: number): void {
  const progress = getDLProgress();
  progress[day][videoIndex] = !progress[day][videoIndex];
  setDLProgress(progress);
}

// Subject Progress
export function getSubjectProgress(subjectId: string): SubjectProgress {
  if (typeof window === "undefined")
    return { units: [] };
  const key = `subject_${subjectId}_progress`;
  const stored = localStorage.getItem(key);
  if (!stored) {
    return { units: [] };
  }
  return JSON.parse(stored);
}

export function setSubjectProgress(
  subjectId: string,
  progress: SubjectProgress
): void {
  if (typeof window === "undefined") return;
  const key = `subject_${subjectId}_progress`;
  localStorage.setItem(key, JSON.stringify(progress));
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
  if (typeof window === "undefined") return;
  const key = `subject_${subjectId}_syllabus_version`;
  localStorage.setItem(key, version);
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

// Subject Notes
export function getSubjectNotes(subjectId: string): string {
  if (typeof window === "undefined") return "";
  const key = `subject_${subjectId}_notes`;
  return localStorage.getItem(key) || "";
}

export function setSubjectNotes(subjectId: string, notes: string): void {
  if (typeof window === "undefined") return;
  const key = `subject_${subjectId}_notes`;
  localStorage.setItem(key, notes);
}

// Streak
export function getStreakData(): StreakData {
  if (typeof window === "undefined") {
    return { current: 0, lastActive: "", longest: 0 };
  }
  const stored = localStorage.getItem(KEYS.STREAK_DATA);
  if (!stored) {
    const today = new Date().toISOString().split("T")[0];
    const initial: StreakData = { current: 0, lastActive: today, longest: 0 };
    localStorage.setItem(KEYS.STREAK_DATA, JSON.stringify(initial));
    return initial;
  }
  return JSON.parse(stored);
}

export function setStreakData(data: StreakData): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEYS.STREAK_DATA, JSON.stringify(data));
}

export function updateStreak(): void {
  const streak = getStreakData();
  const today = new Date().toISOString().split("T")[0];

  if (streak.lastActive === today) {
    // Already counted today
    return;
  }

  const lastDate = new Date(streak.lastActive);
  const todayDate = new Date(today);
  const diffDays = Math.floor(
    (todayDate.getTime() - lastDate.getTime()) / (1000 * 60 * 60 * 24)
  );

  if (diffDays === 1) {
    // Consecutive day
    streak.current += 1;
    if (streak.current > streak.longest) {
      streak.longest = streak.current;
    }
  } else if (diffDays > 1) {
    // Streak broken
    streak.current = 1;
  }

  streak.lastActive = today;
  setStreakData(streak);
}

// Badges
export function getBadgesEarned(): string[] {
  if (typeof window === "undefined") return [];
  const stored = localStorage.getItem(KEYS.BADGES_EARNED);
  return stored ? JSON.parse(stored) : [];
}

export function setBadgesEarned(badges: string[]): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEYS.BADGES_EARNED, JSON.stringify(badges));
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

// Activity Log
export function getActivityLog(): ActivityLog[] {
  if (typeof window === "undefined") return [];
  const stored = localStorage.getItem(KEYS.ACTIVITY_LOG);
  return stored ? JSON.parse(stored) : [];
}

export function addActivityLog(activity: ActivityLog): void {
  if (typeof window === "undefined") return;
  const log = getActivityLog();
  log.unshift(activity);
  // Keep only last 50
  if (log.length > 50) {
    log.pop();
  }
  localStorage.setItem(KEYS.ACTIVITY_LOG, JSON.stringify(log));
}

// User Settings
export function getUserName(): string {
  if (typeof window === "undefined") return "Aditya Kumar Shah";
  return localStorage.getItem(KEYS.USER_NAME) || "Aditya Kumar Shah";
}

export function setUserName(name: string): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEYS.USER_NAME, name);
}

export function getUserTagline(): string {
  if (typeof window === "undefined") return "";
  return (
    localStorage.getItem(KEYS.USER_TAGLINE) ||
    "Tracking my learning journey - one video, one chapter at a time."
  );
}

export function setUserTagline(tagline: string): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEYS.USER_TAGLINE, tagline);
}

export function getPlaybackSpeed(): number {
  if (typeof window === "undefined") return 1;
  return parseFloat(localStorage.getItem(KEYS.PLAYBACK_SPEED) || "1");
}

export function setPlaybackSpeed(speed: number): void {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEYS.PLAYBACK_SPEED, speed.toString());
}

// Export/Import
export function exportProgress(): string {
  if (typeof window === "undefined") return "{}";
  const data = {
    dlProgress: localStorage.getItem(KEYS.DL_PROGRESS),
    streakData: localStorage.getItem(KEYS.STREAK_DATA),
    badgesEarned: localStorage.getItem(KEYS.BADGES_EARNED),
    activityLog: localStorage.getItem(KEYS.ACTIVITY_LOG),
    userName: localStorage.getItem(KEYS.USER_NAME),
    userTagline: localStorage.getItem(KEYS.USER_TAGLINE),
  };
  return JSON.stringify(data, null, 2);
}

export function importProgress(jsonString: string): boolean {
  try {
    const data = JSON.parse(jsonString);
    if (typeof window === "undefined") return false;

    if (data.dlProgress) localStorage.setItem(KEYS.DL_PROGRESS, data.dlProgress);
    if (data.streakData) localStorage.setItem(KEYS.STREAK_DATA, data.streakData);
    if (data.badgesEarned)
      localStorage.setItem(KEYS.BADGES_EARNED, data.badgesEarned);
    if (data.activityLog) localStorage.setItem(KEYS.ACTIVITY_LOG, data.activityLog);
    if (data.userName) localStorage.setItem(KEYS.USER_NAME, data.userName);
    if (data.userTagline)
      localStorage.setItem(KEYS.USER_TAGLINE, data.userTagline);

    return true;
  } catch {
    return false;
  }
}

export function resetAllProgress(): void {
  if (typeof window === "undefined") return;
  Object.values(KEYS).forEach((key) => {
    localStorage.removeItem(key);
  });
  // Clear subject data
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i);
    if (key && (key.startsWith("subject_"))) {
      localStorage.removeItem(key);
    }
  }
}
