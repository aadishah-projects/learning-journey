"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Coffee,
  Flame,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Timer,
} from "lucide-react";
import {
  clampBreakMinutes,
  clampFocusMinutes,
  clampLongBreakMinutes,
  computeRemainingSeconds,
  formatDateKey,
  getDefaultLongBreakMinutes,
  getNextPomodoroMode,
  getTodayFocusStats,
  normalizePomodoroTimerState,
} from "@/lib/planner";
import {
  addActivityLog,
  addFocusSession,
  getAssignments,
  getFocusSessions,
  getPomodoroTimerState,
  getUserSubjects,
  KEYS,
  setPomodoroTimerState,
  updateStreak,
} from "@/lib/storage";
import {
  getSubjectTrack,
  type Assignment,
  type FocusSession,
  type PomodoroMode,
  type PomodoroTimerState,
} from "@/lib/types";
import {
  useUserSubjects,
  withSelectedSubjectOption,
} from "@/lib/useUserSubjects";

const DEFAULT_TIMER_STATE: PomodoroTimerState = {
  mode: "focus",
  focusMinutes: 25,
  breakMinutes: 5,
  longBreakMinutes: 15,
  status: "idle",
  remainingSeconds: 25 * 60,
  targetEndMs: null,
  subjectId: "general",
  completedPomodoros: 0,
};

function getModeDurationMinutes(state: PomodoroTimerState, mode: PomodoroMode): number {
  if (mode === "focus") return clampFocusMinutes(state.focusMinutes);
  if (mode === "short-break") return clampBreakMinutes(state.breakMinutes);
  return clampLongBreakMinutes(state.longBreakMinutes, state.breakMinutes);
}

function getModeDurationSeconds(state: PomodoroTimerState, mode: PomodoroMode): number {
  return getModeDurationMinutes(state, mode) * 60;
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function generateSessionId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `focus-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

const MODE_META: Record<
  PomodoroMode,
  { label: string; accent: string; toneClass: string; badge: string }
> = {
  focus: {
    label: "Focus",
    accent: "#7C6FFF",
    toneClass: "tone-violet",
    badge: "Deep Work",
  },
  "short-break": {
    label: "Short Break",
    accent: "#3EE0A0",
    toneClass: "tone-emerald",
    badge: "Recharge",
  },
  "long-break": {
    label: "Long Break",
    accent: "#60BFFF",
    toneClass: "tone-sky",
    badge: "Cycle Reset",
  },
};

export default function PomodoroTimer() {
  const { subjects, getTrack } = useUserSubjects();
  const [mounted, setMounted] = useState(false);
  const [timerState, setTimerState] = useState<PomodoroTimerState>(DEFAULT_TIMER_STATE);
  const [displaySeconds, setDisplaySeconds] = useState<number>(
    DEFAULT_TIMER_STATE.remainingSeconds
  );
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [todayStats, setTodayStats] = useState<{
    focusMinutes: number;
    sessionCount: number;
  }>({ focusMinutes: 0, sessionCount: 0 });

  const [focusInput, setFocusInput] = useState("25");
  const [breakInput, setBreakInput] = useState("5");
  const [longBreakInput, setLongBreakInput] = useState("15");

  const completingTargetRef = useRef<number | null>(null);
  const assignmentsRef = useRef<Assignment[]>([]);

  const syncInputsFromState = useCallback((next: PomodoroTimerState) => {
    setFocusInput(String(next.focusMinutes));
    setBreakInput(String(next.breakMinutes));
    setLongBreakInput(
      String(clampLongBreakMinutes(next.longBreakMinutes, next.breakMinutes))
    );
  }, []);

  const refreshTodayStats = useCallback((sessions?: FocusSession[]) => {
    const list = sessions ?? getFocusSessions();
    setTodayStats(getTodayFocusStats(list, Date.now()));
  }, []);

  const completeExpiredSession = useCallback(
    (expectedTargetEndMs: number, nowMs: number) => {
      if (completingTargetRef.current === expectedTargetEndMs) return;
      completingTargetRef.current = expectedTargetEndMs;

      try {
        const latest = getPomodoroTimerState();
        if (
          !latest ||
          latest.status !== "running" ||
          latest.targetEndMs !== expectedTargetEndMs
        ) {
          return;
        }

        const normalized = normalizePomodoroTimerState(latest);
        const completedAt = Math.min(expectedTargetEndMs, nowMs);
        const dateKey = formatDateKey(completedAt);
        const { nextMode, nextCompletedPomodoros } = getNextPomodoroMode(
          normalized.mode,
          normalized.completedPomodoros
        );

        const transitioned: PomodoroTimerState = {
          ...normalized,
          mode: nextMode,
          status: "idle",
          targetEndMs: null,
          remainingSeconds: getModeDurationSeconds(normalized, nextMode),
          completedPomodoros: nextCompletedPomodoros,
        };

        setPomodoroTimerState(transitioned);
        setTimerState(transitioned);
        setDisplaySeconds(transitioned.remainingSeconds);

        if (normalized.mode === "focus") {
          const track = getSubjectTrack(
            normalized.subjectId,
            getUserSubjects()
          );
          const linkedAssignment = normalized.assignmentId
            ? assignmentsRef.current.find((a) => a.id === normalized.assignmentId)
            : undefined;

          addFocusSession({
            id: generateSessionId(),
            subjectId: normalized.subjectId,
            ...(normalized.assignmentId
              ? { assignmentId: normalized.assignmentId }
              : {}),
            mode: "focus",
            durationMinutes: normalized.focusMinutes,
            completedAt,
            dateKey,
            ...(linkedAssignment ? { label: linkedAssignment.title } : {}),
          });

          addActivityLog({
            type: "focus",
            name: linkedAssignment
              ? `${normalized.focusMinutes}m focus: ${linkedAssignment.title}`
              : `${normalized.focusMinutes}m focus session`,
            subject: track.name,
            timestamp: completedAt,
          });

          updateStreak();
          refreshTodayStats();
          window.showToast?.(
            `Focus complete (${normalized.focusMinutes}m)`,
            "OK"
          );
        } else {
          window.showToast?.("Break complete — ready to focus", "OK");
        }
      } finally {
        completingTargetRef.current = null;
      }
    },
    [refreshTodayStats]
  );

  const hydrateFromStorage = useCallback(() => {
    const loadedAssignments = getAssignments();
    assignmentsRef.current = loadedAssignments;
    setAssignments(loadedAssignments);
    refreshTodayStats();

    const stored = getPomodoroTimerState();
    if (!stored) {
      setTimerState(DEFAULT_TIMER_STATE);
      setDisplaySeconds(DEFAULT_TIMER_STATE.remainingSeconds);
      syncInputsFromState(DEFAULT_TIMER_STATE);
      return;
    }

    const normalized = normalizePomodoroTimerState(stored);
    const now = Date.now();
    if (
      normalized.status === "running" &&
      normalized.targetEndMs !== null &&
      now >= normalized.targetEndMs
    ) {
      syncInputsFromState(normalized);
      completeExpiredSession(normalized.targetEndMs, now);
      return;
    }

    setTimerState(normalized);
    setDisplaySeconds(computeRemainingSeconds(normalized, now));
    syncInputsFromState(normalized);
  }, [completeExpiredSession, refreshTodayStats, syncInputsFromState]);

  useEffect(() => {
    setMounted(true);
    hydrateFromStorage();

    const handleHydrated = () => hydrateFromStorage();
    const handleDataUpdated = (event: Event) => {
      const key = (event as CustomEvent<{ key?: string }>).detail?.key;
      if (key === KEYS.PLANNER_ASSIGNMENTS) {
        const nextAssignments = getAssignments();
        assignmentsRef.current = nextAssignments;
        setAssignments(nextAssignments);
      } else if (key === KEYS.FOCUS_SESSIONS) {
        refreshTodayStats();
      } else if (key === KEYS.POMODORO_TIMER) {
        const stored = getPomodoroTimerState();
        const next = stored
          ? normalizePomodoroTimerState(stored)
          : DEFAULT_TIMER_STATE;
        setTimerState(next);
        setDisplaySeconds(computeRemainingSeconds(next, Date.now()));
        syncInputsFromState(next);
      }
    };

    window.addEventListener("learning-storage-hydrated", handleHydrated);
    window.addEventListener("learning-data-updated", handleDataUpdated);

    return () => {
      window.removeEventListener("learning-storage-hydrated", handleHydrated);
      window.removeEventListener("learning-data-updated", handleDataUpdated);
    };
  }, [hydrateFromStorage, refreshTodayStats, syncInputsFromState]);

  useEffect(() => {
    if (!mounted || timerState.status !== "running" || timerState.targetEndMs === null) {
      return;
    }

    const targetEndMs = timerState.targetEndMs;

    const tick = () => {
      const now = Date.now();
      const remaining = computeRemainingSeconds(timerState, now);
      setDisplaySeconds(remaining);

      if (now >= targetEndMs) {
        completeExpiredSession(targetEndMs, now);
      }
    };

    tick();
    const interval = window.setInterval(tick, 1000);
    return () => window.clearInterval(interval);
  }, [completeExpiredSession, mounted, timerState]);

  const persistDiscreteState = (next: PomodoroTimerState) => {
    const normalized = normalizePomodoroTimerState(next);
    setTimerState(normalized);
    setDisplaySeconds(computeRemainingSeconds(normalized, Date.now()));
    syncInputsFromState(normalized);
    setPomodoroTimerState(normalized);
  };

  const handleStart = () => {
    const baseRemaining =
      timerState.remainingSeconds > 0
        ? timerState.remainingSeconds
        : getModeDurationSeconds(timerState, timerState.mode);
    const targetEndMs = Date.now() + baseRemaining * 1000;

    persistDiscreteState({
      ...timerState,
      status: "running",
      remainingSeconds: baseRemaining,
      targetEndMs,
    });
  };

  const handlePause = () => {
    const remaining = computeRemainingSeconds(timerState, Date.now());
    persistDiscreteState({
      ...timerState,
      status: "paused",
      remainingSeconds: remaining,
      targetEndMs: null,
    });
  };

  const handleReset = () => {
    const fullSeconds = getModeDurationSeconds(timerState, timerState.mode);
    persistDiscreteState({
      ...timerState,
      status: "idle",
      remainingSeconds: fullSeconds,
      targetEndMs: null,
    });
  };

  const handleCompleteEarly = () => {
    if (timerState.status === "idle") return;

    const nowMs = Date.now();
    const totalSeconds = getModeDurationSeconds(timerState, timerState.mode);
    const currentRemaining = computeRemainingSeconds(timerState, nowMs);
    const elapsedSeconds = Math.max(0, totalSeconds - currentRemaining);

    if (timerState.mode === "focus") {
      if (elapsedSeconds < 60) {
        persistDiscreteState({
          ...timerState,
          status: "idle",
          remainingSeconds: totalSeconds,
          targetEndMs: null,
        });
        window.showToast?.("Focus under 60s was not logged", "INFO");
        return;
      }

      const loggedMinutes = Math.min(
        timerState.focusMinutes,
        Math.max(1, Math.round(elapsedSeconds / 60))
      );
      const { nextMode, nextCompletedPomodoros } = getNextPomodoroMode(
        "focus",
        timerState.completedPomodoros
      );
      const transitioned: PomodoroTimerState = {
        ...timerState,
        mode: nextMode,
        status: "idle",
        targetEndMs: null,
        remainingSeconds: getModeDurationSeconds(timerState, nextMode),
        completedPomodoros: nextCompletedPomodoros,
      };

      persistDiscreteState(transitioned);

      const dateKey = formatDateKey(nowMs);
      const track = getTrack(timerState.subjectId);
      const linkedAssignment = timerState.assignmentId
        ? assignments.find((a) => a.id === timerState.assignmentId)
        : undefined;

      addFocusSession({
        id: generateSessionId(),
        subjectId: timerState.subjectId,
        ...(timerState.assignmentId
          ? { assignmentId: timerState.assignmentId }
          : {}),
        mode: "focus",
        durationMinutes: loggedMinutes,
        completedAt: nowMs,
        dateKey,
        ...(linkedAssignment ? { label: linkedAssignment.title } : {}),
      });

      addActivityLog({
        type: "focus",
        name: linkedAssignment
          ? `${loggedMinutes}m focus: ${linkedAssignment.title}`
          : `${loggedMinutes}m focus session`,
        subject: track.name,
        timestamp: nowMs,
      });

      updateStreak();
      refreshTodayStats();
      window.showToast?.(`Logged ${loggedMinutes}m focus session`, "OK");
      return;
    }

    const { nextMode, nextCompletedPomodoros } = getNextPomodoroMode(
      timerState.mode,
      timerState.completedPomodoros
    );
    persistDiscreteState({
      ...timerState,
      mode: nextMode,
      status: "idle",
      targetEndMs: null,
      remainingSeconds: getModeDurationSeconds(timerState, nextMode),
      completedPomodoros: nextCompletedPomodoros,
    });
    window.showToast?.("Break ended — ready to focus", "OK");
  };

  const handleModeSwitch = (nextMode: PomodoroMode) => {
    if (timerState.status !== "idle" || timerState.mode === nextMode) return;
    persistDiscreteState({
      ...timerState,
      mode: nextMode,
      remainingSeconds: getModeDurationSeconds(timerState, nextMode),
      targetEndMs: null,
    });
  };

  const applyPreset = (focusMins: number, breakMins: number) => {
    if (timerState.status !== "idle") return;
    const focusMinutes = clampFocusMinutes(focusMins);
    const breakMinutes = clampBreakMinutes(breakMins);
    const longBreakMinutes = getDefaultLongBreakMinutes(breakMinutes);

    const nextBase: PomodoroTimerState = {
      ...timerState,
      focusMinutes,
      breakMinutes,
      longBreakMinutes,
      targetEndMs: null,
    };
    nextBase.remainingSeconds = getModeDurationSeconds(nextBase, nextBase.mode);
    persistDiscreteState(nextBase);
  };

  const commitCustomDurations = () => {
    if (timerState.status !== "idle") return;
    const parsedFocus = Number.parseInt(focusInput, 10);
    const parsedBreak = Number.parseInt(breakInput, 10);
    const parsedLongBreak = Number.parseInt(longBreakInput, 10);

    const focusMinutes = clampFocusMinutes(
      Number.isNaN(parsedFocus) ? timerState.focusMinutes : parsedFocus
    );
    const breakMinutes = clampBreakMinutes(
      Number.isNaN(parsedBreak) ? timerState.breakMinutes : parsedBreak
    );
    const longBreakMinutes = clampLongBreakMinutes(
      Number.isNaN(parsedLongBreak)
        ? timerState.longBreakMinutes
        : parsedLongBreak,
      breakMinutes
    );

    const nextBase: PomodoroTimerState = {
      ...timerState,
      focusMinutes,
      breakMinutes,
      longBreakMinutes,
      targetEndMs: null,
    };
    nextBase.remainingSeconds = getModeDurationSeconds(nextBase, nextBase.mode);
    persistDiscreteState(nextBase);
  };

  const handleSubjectChange = (subjectId: string) => {
    persistDiscreteState({
      ...timerState,
      subjectId,
    });
  };

  const handleAssignmentChange = (assignmentId: string) => {
    const nextAssignmentId = assignmentId || undefined;
    persistDiscreteState({
      ...timerState,
      assignmentId: nextAssignmentId,
    });
  };

  const sortedBindableAssignments = useMemo(() => {
    const active = assignments.filter((item) => item.status !== "done");
    return active.sort((a, b) => {
      const aMatch = a.subjectId === timerState.subjectId ? 0 : 1;
      const bMatch = b.subjectId === timerState.subjectId ? 0 : 1;
      if (aMatch !== bMatch) return aMatch - bMatch;
      return a.title.localeCompare(b.title);
    });
  }, [assignments, timerState.subjectId]);

  if (!mounted) {
    return (
      <section className="surface-card rounded-2xl p-6">
        <div className="surface-inset h-8 w-44 animate-pulse rounded-lg" />
        <div className="surface-inset mt-6 h-36 animate-pulse rounded-xl" />
      </section>
    );
  }

  const modeMeta = MODE_META[timerState.mode];
  const totalModeSeconds = Math.max(
    1,
    getModeDurationSeconds(timerState, timerState.mode)
  );
  const progressPercent = Math.min(
    100,
    Math.max(0, Math.round(((totalModeSeconds - displaySeconds) / totalModeSeconds) * 100))
  );
  const isIdle = timerState.status === "idle";
  const isRunning = timerState.status === "running";
  const cycleSlot = timerState.completedPomodoros % 4;

  return (
    <section className="surface-card rounded-2xl p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3 border-b border-black/10 pb-4">
        <div className="flex items-center gap-2.5">
          <div
            className={`flex h-9 w-9 items-center justify-center rounded-xl border ${modeMeta.toneClass}`}
          >
            {timerState.mode === "focus" ? (
              <Timer size={18} />
            ) : (
              <Coffee size={18} />
            )}
          </div>
          <div>
            <h2 className="text-lg font-bold">Focus Timer</h2>
            <p className="text-xs tabular-nums text-[#717269]">
              {todayStats.focusMinutes}m today · {todayStats.sessionCount} sessions
            </p>
          </div>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold tabular-nums ${modeMeta.toneClass}`}
        >
          <Flame size={12} />
          {timerState.completedPomodoros} done
        </span>
      </div>

      {/* Mode Switcher */}
      <div className="surface-inset mt-4 grid grid-cols-3 gap-1.5 rounded-xl p-1">
        {(["focus", "short-break", "long-break"] as PomodoroMode[]).map(
          (modeKey) => {
            const active = timerState.mode === modeKey;
            const meta = MODE_META[modeKey];
            return (
              <button
                key={modeKey}
                type="button"
                disabled={!isIdle}
                onClick={() => handleModeSwitch(modeKey)}
                className={`rounded-lg px-2 py-2 text-xs font-semibold transition ${
                  active
                    ? `surface-card shadow-sm ${meta.toneClass}`
                    : "text-[#717269] hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-50"
                }`}
              >
                {meta.label}
              </button>
            );
          }
        )}
      </div>

      {/* Countdown Display */}
      <div className="surface-inset mt-5 rounded-2xl p-5 text-center">
        <span
          className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wider ${modeMeta.toneClass}`}
        >
          {modeMeta.badge} · {timerState.status}
        </span>

        <div className="mt-3 text-5xl font-bold tracking-tight tabular-nums sm:text-6xl">
          {formatClock(displaySeconds)}
        </div>

        <div className="surface-card mt-4 h-2 w-full overflow-hidden rounded-full">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{
              width: `${progressPercent}%`,
              backgroundColor: modeMeta.accent,
            }}
          />
        </div>

        {/* Cycle Dots */}
        <div className="mt-4 flex items-center justify-center gap-2">
          {[0, 1, 2, 3].map((idx) => (
            <span
              key={idx}
              title={`Pomodoro ${idx + 1} of 4 before long break`}
              className={`h-2 w-6 rounded-full transition ${
                idx < cycleSlot
                  ? "bg-[#5B4AD8]"
                  : "surface-card"
              }`}
            />
          ))}
          <span className="ml-1 text-[11px] tabular-nums text-[#717269]">
            {cycleSlot}/4 to long break
          </span>
        </div>

        {/* Transport Controls */}
        <div className="mt-5 flex flex-wrap items-center justify-center gap-2">
          {isRunning ? (
            <button
              type="button"
              onClick={handlePause}
              className="inline-flex items-center gap-2 rounded-xl bg-[#F5C775] px-5 py-2.5 text-sm font-semibold text-black transition hover:bg-[#e7b863]"
            >
              <Pause size={16} />
              Pause
            </button>
          ) : (
            <button
              type="button"
              onClick={handleStart}
              className="inline-flex items-center gap-2 rounded-xl bg-[#5B4AD8] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#4939C3]"
            >
              <Play size={16} />
              {timerState.status === "paused" ? "Resume" : "Start"}
            </button>
          )}

          <button
            type="button"
            onClick={handleReset}
            aria-label="Reset timer"
            className="surface-card inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-sm font-medium transition hover:opacity-85"
          >
            <RotateCcw size={15} />
            Reset
          </button>

          {!isIdle && (
            <button
              type="button"
              onClick={handleCompleteEarly}
              className="tone-emerald inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition"
            >
              {timerState.mode === "focus" ? (
                <>
                  <Check size={15} />
                  Complete
                </>
              ) : (
                <>
                  <SkipForward size={15} />
                  Skip break
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {/* Presets & Custom Durations */}
      <div className="surface-inset mt-4 space-y-3 rounded-xl p-3.5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[#717269]">Presets</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!isIdle}
              onClick={() => applyPreset(25, 5)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-semibold tabular-nums transition ${
                timerState.focusMinutes === 25 && timerState.breakMinutes === 5
                  ? "tone-violet"
                  : "surface-card text-[#717269]"
              } disabled:cursor-not-allowed disabled:opacity-50`}
            >
              25/5
            </button>
            <button
              type="button"
              disabled={!isIdle}
              onClick={() => applyPreset(50, 10)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-semibold tabular-nums transition ${
                timerState.focusMinutes === 50 && timerState.breakMinutes === 10
                  ? "tone-violet"
                  : "surface-card text-[#717269]"
              } disabled:cursor-not-allowed disabled:opacity-50`}
            >
              50/10
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <label className="block">
            <span className="mb-1 block text-[11px] text-[#717269]">
              Focus (1-180m)
            </span>
            <input
              type="number"
              min={1}
              max={180}
              disabled={!isIdle}
              value={focusInput}
              onChange={(e) => setFocusInput(e.target.value)}
              onBlur={commitCustomDurations}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitCustomDurations();
              }}
              className="surface-card w-full rounded-lg px-2.5 py-1.5 text-xs tabular-nums outline-none focus:border-[#7C6FFF] disabled:opacity-50"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-[11px] text-[#717269]">
              Break (1-60m)
            </span>
            <input
              type="number"
              min={1}
              max={60}
              disabled={!isIdle}
              value={breakInput}
              onChange={(e) => setBreakInput(e.target.value)}
              onBlur={commitCustomDurations}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitCustomDurations();
              }}
              className="surface-card w-full rounded-lg px-2.5 py-1.5 text-xs tabular-nums outline-none focus:border-[#7C6FFF] disabled:opacity-50"
            />
          </label>

          <label className="block">
            <span className="mb-1 block text-[11px] text-[#717269]">
              Long (1-90m)
            </span>
            <input
              type="number"
              min={1}
              max={90}
              disabled={!isIdle}
              value={longBreakInput}
              onChange={(e) => setLongBreakInput(e.target.value)}
              onBlur={commitCustomDurations}
              onKeyDown={(e) => {
                if (e.key === "Enter") commitCustomDurations();
              }}
              className="surface-card w-full rounded-lg px-2.5 py-1.5 text-xs tabular-nums outline-none focus:border-[#7C6FFF] disabled:opacity-50"
            />
          </label>
        </div>
      </div>

      {/* Category & Assignment Binding */}
      <div className="surface-inset mt-4 space-y-3 rounded-xl p-3.5">
        <div>
          <label className="mb-1 block text-xs font-medium text-[#717269]">
            Category
          </label>
          <select
            value={timerState.subjectId}
            onChange={(e) => handleSubjectChange(e.target.value)}
            className="surface-card w-full rounded-lg px-3 py-2 text-xs outline-none focus:border-[#7C6FFF]"
          >
            {withSelectedSubjectOption(subjects, timerState.subjectId).map(
              (track) => (
                <option key={track.id} value={track.id}>
                  {track.name}
                </option>
              )
            )}
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-[#717269]">
            Linked Assignment (optional)
          </label>
          <select
            value={timerState.assignmentId ?? ""}
            onChange={(e) => handleAssignmentChange(e.target.value)}
            className="surface-card w-full rounded-lg px-3 py-2 text-xs outline-none focus:border-[#7C6FFF]"
          >
            <option value="">None — general study</option>
            {sortedBindableAssignments.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title} ({getTrack(item.subjectId).name})
              </option>
            ))}
          </select>
        </div>
      </div>
    </section>
  );
}
