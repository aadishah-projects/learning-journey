export interface SubjectTrack {
  id: string;
  name: string;
  accentColor: string;
  semester?: string;
  kind?: "semester" | "elective";
  chapters?: SubjectChapter[];
  courseCode?: string;
  curriculumId?: string;
  syllabusUrl?: string;
}

export interface SubjectChapter {
  id: string;
  title: string;
}

export type SubjectResourceType = "link" | "youtube_video" | "file";

export interface SubjectResource {
  id: string;
  subjectId: string;
  type: SubjectResourceType;
  title: string;
  topicIds: string[];
  tags: string[];
  addedAt: number;
  updatedAt: number;
  status?: "uploading" | "ready" | "failed";
  url?: string;
  videoId?: string;
  file?: {
    storage: "local" | "r2";
    objectKey?: string;
    attachmentId?: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
  };
}

export const GENERAL_SUBJECT_TRACK: SubjectTrack = {
  id: "general",
  name: "General",
  accentColor: "#A7A7A7",
};

export const SUBJECT_ACCENT_PALETTE: readonly string[] = [
  "#7C6FFF",
  "#3EE0A0",
  "#60BFFF",
  "#F5C775",
  "#FF7C7C",
  "#C084FC",
  "#2DD4BF",
] as const;

export const DEFAULT_SUBJECT_TRACKS: readonly SubjectTrack[] = [
  {
    id: "deep-learning",
    name: "Deep Learning",
    accentColor: "#9A8CFF",
  },
  GENERAL_SUBJECT_TRACK,
] as const;

export const SUBJECT_TRACKS: readonly SubjectTrack[] = [
  {
    id: "engineering-economics",
    name: "Engineering Economics",
    accentColor: "#F5C775",
  },
  {
    id: "artificial-intelligence",
    name: "Artificial Intelligence",
    accentColor: "#7C6FFF",
  },
  {
    id: "software-engineering",
    name: "Software Engineering",
    accentColor: "#3EE0A0",
  },
  {
    id: "simulation-modelling",
    name: "Simulation & Modelling",
    accentColor: "#60BFFF",
  },
  {
    id: "elective-2",
    name: "Analysis of Algorithms",
    accentColor: "#FF7C7C",
  },
  {
    id: "deep-learning",
    name: "Deep Learning",
    accentColor: "#9A8CFF",
  },
  GENERAL_SUBJECT_TRACK,
] as const;

export const SUBJECT_TRACK_MAP: Record<string, SubjectTrack> =
  Object.fromEntries(SUBJECT_TRACKS.map((track) => [track.id, track]));

const RESERVED_SUBJECT_IDS = new Set(["general", "all"]);

export function createSubjectId(
  name: string,
  existingIds: Iterable<string> = []
): string {
  const taken = new Set(Array.from(existingIds, (id) => id.toLowerCase()));
  const baseSlug = name
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);

  const root =
    !baseSlug || RESERVED_SUBJECT_IDS.has(baseSlug) ? "subject" : baseSlug;

  if (!taken.has(root)) {
    return root;
  }

  let suffix = 2;
  while (taken.has(`${root}-${suffix}`)) {
    suffix += 1;
  }
  return `${root}-${suffix}`;
}

function formatFallbackSubjectName(subjectId: string): string {
  return subjectId
    .split(/[-_]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

export function getSubjectTrack(
  subjectId: string,
  customTracks?: readonly SubjectTrack[]
): SubjectTrack {
  const normalized = typeof subjectId === "string" ? subjectId.trim() : "";
  if (!normalized || normalized === "general") {
    return GENERAL_SUBJECT_TRACK;
  }

  if (customTracks && customTracks.length > 0) {
    const matched = customTracks.find((track) => track.id === normalized);
    if (matched) return matched;
  }

  if (SUBJECT_TRACK_MAP[normalized]) {
    return SUBJECT_TRACK_MAP[normalized];
  }

  return {
    id: normalized,
    name: formatFallbackSubjectName(normalized) || GENERAL_SUBJECT_TRACK.name,
    accentColor: GENERAL_SUBJECT_TRACK.accentColor,
  };
}

export interface StreakData {
  current: number;
  lastActive: string;
  longest: number;
}

export type ActivityType =
  | "video"
  | "topic"
  | "focus"
  | "flashcard"
  | "assignment"
  | "note";

export interface ActivityLog {
  type: ActivityType;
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
  subjectId?: string;
  completed: boolean;
  resourceUrl?: string;
  attachmentId?: string;
  createdAt: number;
}

export interface VideoWatchProgress {
  seconds: number;
  duration: number;
}

export type AssignmentKind = "assignment" | "lab" | "project" | "exam";
export type AssignmentStatus = "todo" | "in-progress" | "done";
export type AssignmentPriority = "low" | "medium" | "high";

export interface Assignment {
  id: string;
  title: string;
  subjectId: string;
  kind: AssignmentKind;
  dueDate: string;
  estimatedHours: number;
  status: AssignmentStatus;
  priority: AssignmentPriority;
  notes?: string;
  createdAt: number;
  updatedAt: number;
}

export type PomodoroMode = "focus" | "short-break" | "long-break";
export type PomodoroStatus = "idle" | "running" | "paused";

export interface FocusSession {
  id: string;
  subjectId: string;
  assignmentId?: string;
  mode: PomodoroMode;
  durationMinutes: number;
  completedAt: number;
  dateKey: string;
  label?: string;
}

export interface PomodoroTimerState {
  mode: PomodoroMode;
  focusMinutes: number;
  breakMinutes: number;
  longBreakMinutes?: number;
  status: PomodoroStatus;
  remainingSeconds: number;
  targetEndMs: number | null;
  subjectId: string;
  assignmentId?: string;
  completedPomodoros: number;
}

export type FlashcardType = "qa" | "cloze";
export type ReviewRating = 1 | 2 | 3 | 4;

export interface Flashcard {
  id: string;
  subjectId: string;
  chapterId?: string;
  type: FlashcardType;
  front: string;
  back: string;
  tags: string[];
  sourceNoteId?: string;
  repetitions: number;
  intervalDays: number;
  easeFactor: number;
  dueAt: number;
  lastReviewedAt?: number;
  lapses: number;
  createdAt: number;
  updatedAt: number;
}

export interface VaultNote {
  id: string;
  title: string;
  subjectId: string;
  chapterId?: string;
  tags: string[];
  content: string;
  pinned?: boolean;
  createdAt: number;
  updatedAt: number;
}

export type SearchResultType =
  | "route"
  | "video"
  | "assignment"
  | "flashcard"
  | "note"
  | "checklist";

export interface SearchResult {
  id: string;
  type: SearchResultType;
  title: string;
  subtitle: string;
  href: string;
  badge?: string;
  score: number;
}
