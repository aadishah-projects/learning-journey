import type {
  ActivityLog,
  Assignment,
  AssignmentKind,
  AssignmentPriority,
  AssignmentStatus,
  Flashcard,
  FocusSession,
  PomodoroMode,
  PomodoroTimerState,
} from "./types";

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

export type AssignmentUrgencyTier =
  | "overdue"
  | "due-today"
  | "due-soon"
  | "upcoming"
  | "completed";

export interface AssignmentUrgency {
  tier: AssignmentUrgencyTier;
  hoursUntilDue: number;
  daysUntilDue: number;
  label: string;
}

export interface AssignmentFilters {
  status?: AssignmentStatus | "all" | "active";
  subjectId?: string;
  kind?: AssignmentKind | "all";
  search?: string;
}

export interface PlannerSummary {
  total: number;
  active: number;
  completed: number;
  overdue: number;
  dueToday: number;
  dueSoon: number;
  upcoming: number;
  urgentCount: number;
  totalEstimatedHoursRemaining: number;
}

export interface DailyFocusBucket {
  dateKey: string;
  label: string;
  focusMinutes: number;
  sessionCount: number;
}

export interface HeatmapCell {
  dateKey: string;
  focusMinutes: number;
  activityCount: number;
  intensity: 0 | 1 | 2 | 3 | 4;
}

export interface ConsistencyHeatmapInput {
  sessions?: FocusSession[];
  activityLog?: ActivityLog[];
  flashcards?: Flashcard[];
  dailyActivityCounts?: Record<string, number>;
  weeks?: number;
  nowMs?: number;
}

const URGENCY_RANK: Record<AssignmentUrgencyTier, number> = {
  overdue: 0,
  "due-today": 1,
  "due-soon": 2,
  upcoming: 3,
  completed: 4,
};

const PRIORITY_RANK: Record<AssignmentPriority, number> = {
  high: 0,
  medium: 1,
  low: 2,
};

export function sanitizeEstimatedHours(hours: unknown): number {
  if (typeof hours !== "number" || !Number.isFinite(hours) || hours < 0) {
    return 0;
  }
  return Math.min(1000, Math.round(hours * 100) / 100);
}

export function parseDueTimestamp(dueDate: string): number {
  const trimmed = dueDate.trim();
  if (!trimmed) return NaN;

  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (dateOnlyMatch) {
    const year = Number(dateOnlyMatch[1]);
    const month = Number(dateOnlyMatch[2]);
    const day = Number(dateOnlyMatch[3]);
    const d = new Date(year, month - 1, day, 23, 59, 59, 999);
    if (
      d.getFullYear() !== year ||
      d.getMonth() !== month - 1 ||
      d.getDate() !== day
    ) {
      return NaN;
    }
    return d.getTime();
  }

  const parsed = Date.parse(trimmed);
  return Number.isFinite(parsed) ? parsed : NaN;
}

export function getAssignmentUrgency(
  assignment: Assignment,
  nowMs: number = Date.now()
): AssignmentUrgency {
  if (assignment.status === "done") {
    return {
      tier: "completed",
      hoursUntilDue: 0,
      daysUntilDue: 0,
      label: "Done",
    };
  }

  const dueMs = parseDueTimestamp(assignment.dueDate);
  if (!Number.isFinite(dueMs)) {
    return {
      tier: "upcoming",
      hoursUntilDue: Infinity,
      daysUntilDue: Infinity,
      label: "Upcoming",
    };
  }

  const diffMs = dueMs - nowMs;
  const hoursUntilDue = Math.round((diffMs / HOUR_MS) * 10) / 10;
  const daysUntilDue = Math.ceil(diffMs / DAY_MS);

  if (dueMs < nowMs) {
    return {
      tier: "overdue",
      hoursUntilDue,
      daysUntilDue,
      label: "Overdue",
    };
  }

  if (diffMs <= DAY_MS) {
    return {
      tier: "due-today",
      hoursUntilDue,
      daysUntilDue,
      label: "Due < 24h",
    };
  }

  if (diffMs <= 3 * DAY_MS) {
    return {
      tier: "due-soon",
      hoursUntilDue,
      daysUntilDue,
      label: "Due < 3d",
    };
  }

  return {
    tier: "upcoming",
    hoursUntilDue,
    daysUntilDue,
    label: "Upcoming",
  };
}

export function sortAssignments(
  assignments: Assignment[],
  nowMs: number = Date.now()
): Assignment[] {
  return [...assignments].sort((a, b) => {
    const aDone = a.status === "done" ? 1 : 0;
    const bDone = b.status === "done" ? 1 : 0;
    if (aDone !== bDone) return aDone - bDone;

    const aUrgency = URGENCY_RANK[getAssignmentUrgency(a, nowMs).tier];
    const bUrgency = URGENCY_RANK[getAssignmentUrgency(b, nowMs).tier];
    if (aUrgency !== bUrgency) return aUrgency - bUrgency;

    const aDue = parseDueTimestamp(a.dueDate);
    const bDue = parseDueTimestamp(b.dueDate);
    const aDueComparable = Number.isFinite(aDue) ? aDue : Infinity;
    const bDueComparable = Number.isFinite(bDue) ? bDue : Infinity;
    if (aDueComparable !== bDueComparable) {
      return aDueComparable - bDueComparable;
    }

    const aPriority = PRIORITY_RANK[a.priority] ?? 1;
    const bPriority = PRIORITY_RANK[b.priority] ?? 1;
    if (aPriority !== bPriority) return aPriority - bPriority;

    return a.createdAt - b.createdAt;
  });
}

export function filterAssignments(
  assignments: Assignment[],
  filters: AssignmentFilters
): Assignment[] {
  const search = filters.search?.trim().toLowerCase() ?? "";

  return assignments.filter((item) => {
    if (filters.status === "active" && item.status === "done") return false;
    if (
      filters.status &&
      filters.status !== "all" &&
      filters.status !== "active" &&
      item.status !== filters.status
    ) {
      return false;
    }

    if (
      filters.subjectId &&
      filters.subjectId !== "all" &&
      item.subjectId !== filters.subjectId
    ) {
      return false;
    }

    if (filters.kind && filters.kind !== "all" && item.kind !== filters.kind) {
      return false;
    }

    if (search) {
      const matchesTitle = item.title.toLowerCase().includes(search);
      const matchesNotes = (item.notes ?? "").toLowerCase().includes(search);
      if (!matchesTitle && !matchesNotes) return false;
    }

    return true;
  });
}

export function getPlannerSummary(
  assignments: Assignment[],
  nowMs: number = Date.now()
): PlannerSummary {
  let completed = 0;
  let overdue = 0;
  let dueToday = 0;
  let dueSoon = 0;
  let upcoming = 0;
  let totalEstimatedHoursRemaining = 0;

  for (const item of assignments) {
    const urgency = getAssignmentUrgency(item, nowMs);
    if (urgency.tier === "completed") {
      completed += 1;
      continue;
    }

    totalEstimatedHoursRemaining += sanitizeEstimatedHours(item.estimatedHours);
    if (urgency.tier === "overdue") overdue += 1;
    else if (urgency.tier === "due-today") dueToday += 1;
    else if (urgency.tier === "due-soon") dueSoon += 1;
    else upcoming += 1;
  }

  const total = assignments.length;
  const active = total - completed;

  return {
    total,
    active,
    completed,
    overdue,
    dueToday,
    dueSoon,
    upcoming,
    urgentCount: overdue + dueToday,
    totalEstimatedHoursRemaining:
      Math.round(totalEstimatedHoursRemaining * 100) / 100,
  };
}

export function clampFocusMinutes(minutes: number): number {
  const safe = Number.isFinite(minutes) ? minutes : 25;
  return Math.min(180, Math.max(1, Math.round(safe)));
}

export function clampBreakMinutes(minutes: number): number {
  const safe = Number.isFinite(minutes) ? minutes : 5;
  return Math.min(60, Math.max(1, Math.round(safe)));
}

export function getDefaultLongBreakMinutes(breakMinutes: number): number {
  return Math.min(90, Math.max(15, clampBreakMinutes(breakMinutes) * 3));
}

export function clampLongBreakMinutes(
  minutes: number | undefined,
  breakMinutes: number = 5
): number {
  if (typeof minutes !== "number" || !Number.isFinite(minutes)) {
    return getDefaultLongBreakMinutes(breakMinutes);
  }
  return Math.min(90, Math.max(1, Math.round(minutes)));
}

export function normalizePomodoroTimerState(
  state: PomodoroTimerState
): PomodoroTimerState {
  const focusMinutes = clampFocusMinutes(state.focusMinutes);
  const breakMinutes = clampBreakMinutes(state.breakMinutes);
  const longBreakMinutes = clampLongBreakMinutes(
    state.longBreakMinutes,
    breakMinutes
  );

  return {
    ...state,
    focusMinutes,
    breakMinutes,
    longBreakMinutes,
    remainingSeconds: Math.max(
      0,
      Number.isFinite(state.remainingSeconds)
        ? Math.floor(state.remainingSeconds)
        : 0
    ),
    targetEndMs:
      state.targetEndMs !== null && Number.isFinite(state.targetEndMs)
        ? state.targetEndMs
        : null,
    completedPomodoros: Math.max(
      0,
      Number.isFinite(state.completedPomodoros)
        ? Math.floor(state.completedPomodoros)
        : 0
    ),
  };
}

export function getNextPomodoroMode(
  currentMode: PomodoroMode,
  completedPomodoros: number
): { nextMode: PomodoroMode; nextCompletedPomodoros: number } {
  const safeCompleted = Math.max(
    0,
    Number.isFinite(completedPomodoros) ? Math.floor(completedPomodoros) : 0
  );

  if (currentMode === "focus") {
    const nextCompletedPomodoros = safeCompleted + 1;
    const nextMode: PomodoroMode =
      nextCompletedPomodoros % 4 === 0 ? "long-break" : "short-break";
    return { nextMode, nextCompletedPomodoros };
  }

  return {
    nextMode: "focus",
    nextCompletedPomodoros: safeCompleted,
  };
}

export function computeRemainingSeconds(
  state: PomodoroTimerState,
  nowMs: number = Date.now()
): number {
  if (
    state.status === "running" &&
    state.targetEndMs !== null &&
    Number.isFinite(state.targetEndMs)
  ) {
    return Math.max(0, Math.ceil((state.targetEndMs - nowMs) / 1000));
  }

  return Math.max(
    0,
    Number.isFinite(state.remainingSeconds) ? state.remainingSeconds : 0
  );
}

export function formatDateKey(timestampMs: number): string {
  const safeMs = Number.isFinite(timestampMs) ? timestampMs : Date.now();
  const d = new Date(safeMs);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function getLocalDayAnchor(nowMs: number, daysAgo: number): Date {
  const now = new Date(Number.isFinite(nowMs) ? nowMs : Date.now());
  return new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - daysAgo,
    12,
    0,
    0,
    0
  );
}

function formatShortDayLabel(date: Date): string {
  return date.toLocaleDateString("en-US", { weekday: "short" });
}

export function aggregateLastNDaysFocus(
  sessions: FocusSession[],
  days: number = 7,
  nowMs: number = Date.now()
): DailyFocusBucket[] {
  const safeDays = Math.max(1, Math.floor(days));
  const buckets = new Map<string, DailyFocusBucket>();
  const orderedKeys: string[] = [];

  for (let offset = safeDays - 1; offset >= 0; offset -= 1) {
    const anchor = getLocalDayAnchor(nowMs, offset);
    const dateKey = formatDateKey(anchor.getTime());
    orderedKeys.push(dateKey);
    buckets.set(dateKey, {
      dateKey,
      label: formatShortDayLabel(anchor),
      focusMinutes: 0,
      sessionCount: 0,
    });
  }

  for (const session of sessions) {
    if (session.mode !== "focus") continue;
    const mins =
      typeof session.durationMinutes === "number" &&
      Number.isFinite(session.durationMinutes) &&
      session.durationMinutes > 0
        ? session.durationMinutes
        : 0;
    if (mins === 0) continue;

    const dateKey = session.dateKey || formatDateKey(session.completedAt);
    const bucket = buckets.get(dateKey);
    if (!bucket) continue;

    bucket.focusMinutes += mins;
    bucket.sessionCount += 1;
  }

  return orderedKeys.map((key) => buckets.get(key)!);
}

export function getTodayFocusStats(
  sessions: FocusSession[],
  nowMs: number = Date.now()
): { focusMinutes: number; sessionCount: number } {
  const todayKey = formatDateKey(nowMs);
  let focusMinutes = 0;
  let sessionCount = 0;

  for (const session of sessions) {
    if (session.mode !== "focus") continue;
    const dateKey = session.dateKey || formatDateKey(session.completedAt);
    if (dateKey !== todayKey) continue;

    if (
      typeof session.durationMinutes === "number" &&
      Number.isFinite(session.durationMinutes) &&
      session.durationMinutes > 0
    ) {
      focusMinutes += session.durationMinutes;
      sessionCount += 1;
    }
  }

  return { focusMinutes, sessionCount };
}

function getScoreIntensity(score: number): 0 | 1 | 2 | 3 | 4 {
  if (score <= 0) return 0;
  if (score < 25) return 1;
  if (score < 50) return 2;
  if (score < 90) return 3;
  return 4;
}

export function buildConsistencyHeatmap({
  sessions = [],
  activityLog = [],
  flashcards = [],
  dailyActivityCounts,
  weeks = 12,
  nowMs = Date.now(),
}: ConsistencyHeatmapInput): HeatmapCell[] {
  const totalDays = Math.max(1, Math.floor(weeks)) * 7;
  const focusMinutesByDay = new Map<string, number>();
  const fallbackActivityByDay = new Map<string, number>();

  for (const session of sessions) {
    if (session.mode !== "focus") continue;
    if (
      typeof session.durationMinutes !== "number" ||
      !Number.isFinite(session.durationMinutes) ||
      session.durationMinutes <= 0
    ) {
      continue;
    }
    const key = session.dateKey || formatDateKey(session.completedAt);
    focusMinutesByDay.set(
      key,
      (focusMinutesByDay.get(key) ?? 0) + session.durationMinutes
    );
  }

  for (const entry of activityLog) {
    if (typeof entry.timestamp !== "number" || !Number.isFinite(entry.timestamp)) {
      continue;
    }
    const key = formatDateKey(entry.timestamp);
    fallbackActivityByDay.set(key, (fallbackActivityByDay.get(key) ?? 0) + 1);
  }

  for (const card of flashcards) {
    if (
      typeof card.lastReviewedAt !== "number" ||
      !Number.isFinite(card.lastReviewedAt)
    ) {
      continue;
    }
    const key = formatDateKey(card.lastReviewedAt);
    fallbackActivityByDay.set(key, (fallbackActivityByDay.get(key) ?? 0) + 1);
  }

  const cells: HeatmapCell[] = [];
  for (let offset = totalDays - 1; offset >= 0; offset -= 1) {
    const anchor = getLocalDayAnchor(nowMs, offset);
    const dateKey = formatDateKey(anchor.getTime());
    const focusMinutes = focusMinutesByDay.get(dateKey) ?? 0;
    const storedCount =
      dailyActivityCounts &&
      typeof dailyActivityCounts[dateKey] === "number" &&
      Number.isFinite(dailyActivityCounts[dateKey])
        ? Math.max(0, Math.floor(dailyActivityCounts[dateKey]))
        : 0;
    const fallbackCount = fallbackActivityByDay.get(dateKey) ?? 0;
    const activityCount = Math.max(storedCount, fallbackCount);
    const score = focusMinutes + activityCount * 15;

    cells.push({
      dateKey,
      focusMinutes,
      activityCount,
      intensity: getScoreIntensity(score),
    });
  }

  return cells;
}
