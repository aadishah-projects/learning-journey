"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { usePathname } from "next/navigation";
import {
  ChevronDown,
  Check,
  Coffee,
  Flame,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Timer,
  X,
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

const TIMER_DOCK_WIDTH = 224;
const TIMER_DOCK_HEIGHT = 264;
const TIMER_DOCK_MIN_WIDTH = 184;
const TIMER_DOCK_MIN_HEIGHT = 224;
const TIMER_DOCK_POSITION_KEY = "learning_pomodoro_dock_position";
const DOCK_RESIZE_HANDLES: Array<{
  direction: DockResizeDirection;
  position: string;
  cursor: string;
}> = [
  { direction: "n", position: "-top-1.5 left-4 right-4 h-3", cursor: "cursor-ns-resize" },
  { direction: "s", position: "-bottom-1.5 left-4 right-4 h-3", cursor: "cursor-ns-resize" },
  { direction: "e", position: "-right-1.5 top-4 bottom-4 w-3", cursor: "cursor-ew-resize" },
  { direction: "w", position: "-left-1.5 top-4 bottom-4 w-3", cursor: "cursor-ew-resize" },
  { direction: "ne", position: "-right-1 -top-1 h-5 w-5", cursor: "cursor-nesw-resize" },
  { direction: "nw", position: "-left-1 -top-1 h-5 w-5", cursor: "cursor-nwse-resize" },
  { direction: "se", position: "-bottom-1 -right-1 h-5 w-5", cursor: "cursor-nwse-resize" },
  { direction: "sw", position: "-bottom-1 -left-1 h-5 w-5", cursor: "cursor-nesw-resize" },
];

interface DocumentPictureInPictureApi {
  requestWindow: (options?: {
    width?: number;
    height?: number;
    preferInitialWindowPlacement?: boolean;
  }) => Promise<Window>;
  window: Window | null;
}

interface DockPosition {
  left: number;
  top: number;
}

interface DockSize {
  width: number;
  height: number;
}

type DockResizeDirection = "n" | "s" | "e" | "w" | "ne" | "nw" | "se" | "sw";

function clampDockSize(width: number, height: number): DockSize {
  const maxWidth = Math.max(1, Math.min(window.innerWidth - 16, 480));
  const maxHeight = Math.max(1, Math.min(window.innerHeight - 16, 520));
  return {
    width: Math.max(Math.min(TIMER_DOCK_MIN_WIDTH, maxWidth), Math.min(width, maxWidth)),
    height: Math.max(Math.min(TIMER_DOCK_MIN_HEIGHT, maxHeight), Math.min(height, maxHeight)),
  };
}

function clampDockPosition(
  left: number,
  top: number,
  width = TIMER_DOCK_WIDTH,
  height = TIMER_DOCK_HEIGHT
): DockPosition {
  return {
    left: Math.max(8, Math.min(left, window.innerWidth - width - 8)),
    top: Math.max(8, Math.min(top, window.innerHeight - height - 8)),
  };
}

function formatClockTime(totalSeconds: number, showHours: boolean): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hours = Math.floor(safe / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  if (showHours) {
    return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }
  return `${String(Math.floor(safe / 60)).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export default function PomodoroTimer() {
  const { subjects, getTrack } = useUserSubjects();
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  const [isExpanded, setIsExpanded] = useState(false);
  const [dockVisible, setDockVisible] = useState(false);
  const [plannerPanelTarget, setPlannerPanelTarget] = useState<HTMLElement | null>(null);
  const [dockPosition, setDockPosition] = useState<DockPosition | null>(null);
  const [dockSize, setDockSize] = useState<DockSize>({
    width: TIMER_DOCK_WIDTH,
    height: TIMER_DOCK_HEIGHT,
  });
  const [pipContainer, setPipContainer] = useState<HTMLElement | null>(null);
  const [pipWindow, setPipWindow] = useState<Window | null>(null);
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
  const dragStartRef = useRef<{
    pointerId: number;
    x: number;
    y: number;
    left: number;
    top: number;
  } | null>(null);
  const resizeStartRef = useRef<{
    pointerId: number;
    direction: DockResizeDirection;
    x: number;
    y: number;
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);
  const dockRef = useRef<HTMLDivElement>(null);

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
    setPlannerPanelTarget(document.getElementById("focus-timer-panel-slot"));
    setIsExpanded(false);
  }, [pathname]);

  useEffect(() => {
    let initialSize = clampDockSize(TIMER_DOCK_WIDTH, TIMER_DOCK_HEIGHT);
    let initial: DockPosition = clampDockPosition(
      window.innerWidth - initialSize.width - 20,
      window.innerHeight - initialSize.height - 112,
      initialSize.width,
      initialSize.height
    );
    try {
      const stored = window.localStorage.getItem(TIMER_DOCK_POSITION_KEY);
      if (stored) {
        const parsed = JSON.parse(stored) as Partial<DockPosition & DockSize>;
        if (typeof parsed.width === "number" && typeof parsed.height === "number") {
          initialSize = clampDockSize(parsed.width, parsed.height);
        }
        if (typeof parsed.left === "number" && typeof parsed.top === "number") {
          initial = clampDockPosition(
            parsed.left,
            parsed.top,
            initialSize.width,
            initialSize.height
          );
        }
      }
    } catch {
      // Use the default position when browser storage is unavailable.
    }
    setDockSize(initialSize);
    setDockPosition(initial);
  }, []);

  useEffect(() => {
    const keepDockInView = () => {
      const nextSize = clampDockSize(dockSize.width, dockSize.height);
      setDockSize(nextSize);
      setDockPosition((current) => current
        ? clampDockPosition(current.left, current.top, nextSize.width, nextSize.height)
        : current);
    };
    window.addEventListener("resize", keepDockInView);
    return () => window.removeEventListener("resize", keepDockInView);
  }, [dockSize.height, dockSize.width]);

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

  const persistDockLayout = (position: DockPosition, size: DockSize) => {
    try {
      window.localStorage.setItem(
        TIMER_DOCK_POSITION_KEY,
        JSON.stringify({ ...position, ...size })
      );
    } catch {
      // Keep the timer usable when browser storage is unavailable.
    }
  };

  const openPictureInPicture = useCallback(async () => {
    if (pipWindow) {
      setDockVisible(false);
      pipWindow.focus();
      return;
    }
    const api = (window as Window & {
      documentPictureInPicture?: DocumentPictureInPictureApi;
    }).documentPictureInPicture;
    if (!api) return;

    try {
      const nextWindow = await api.requestWindow({
        width: 250,
        height: 290,
        preferInitialWindowPlacement: false,
      });
      const pipDocument = nextWindow.document;
      document
        .querySelectorAll('link[rel="stylesheet"], style')
        .forEach((stylesheet) => {
          pipDocument.head.appendChild(stylesheet.cloneNode(true));
        });
      pipDocument.documentElement.dataset.theme =
        document.documentElement.dataset.theme || "dark";
      const baseStyles = pipDocument.createElement("style");
      baseStyles.textContent = `html, body { width: 100%; height: 100%; margin: 0; overflow: hidden; background: var(--surface-card, #191c19); color: var(--text-primary, #eeede7); font-family: Inter, ui-sans-serif, system-ui, sans-serif; } body > div { width: 100%; height: 100%; min-height: 0; }`;
      pipDocument.head.appendChild(baseStyles);
      const root = pipDocument.createElement("div");
      root.id = "pomodoro-picture-in-picture";
      pipDocument.body.replaceChildren(root);
      pipDocument.title = "Focus timer";
      nextWindow.addEventListener(
        "pagehide",
        () => {
          setPipContainer(null);
          setPipWindow(null);
          setDockVisible(true);
        },
        { once: true }
      );
      setPipWindow(nextWindow);
      setPipContainer(root);
      setDockVisible(false);
    } catch {
      window.showToast?.("Could not open the floating timer window.", "ERR");
    }
  }, [pipWindow]);

  useEffect(() => {
    const openTimer = () => {
      const existingPip = (window as Window & {
        documentPictureInPicture?: DocumentPictureInPictureApi;
      }).documentPictureInPicture?.window;
      existingPip?.close();
      setDockVisible(true);
      const plannerPanel = document.getElementById("focus-timer-panel-slot");
      if (plannerPanel) {
        plannerPanel.scrollIntoView({ behavior: "smooth", block: "center" });
      } else {
        setIsExpanded(true);
      }
    };
    const openTimerOnTop = () => {
      setDockVisible(true);
      void openPictureInPicture();
    };
    window.addEventListener("open-focus-timer", openTimer);
    window.addEventListener("open-focus-timer-on-top", openTimerOnTop);
    return () => {
      window.removeEventListener("open-focus-timer", openTimer);
      window.removeEventListener("open-focus-timer-on-top", openTimerOnTop);
    };
  }, [openPictureInPicture]);

  const handleDockPointerDown = (event: ReactPointerEvent<HTMLElement>) => {
    if (event.button !== 0 || !dockRef.current || !dockPosition) return;
    const rect = dockRef.current.getBoundingClientRect();
    dragStartRef.current = {
      pointerId: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      left: rect.left,
      top: rect.top,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  };

  const handleDockPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    const start = dragStartRef.current;
    if (!start || start.pointerId !== event.pointerId) return;
    setDockPosition(
      clampDockPosition(
        start.left + event.clientX - start.x,
        start.top + event.clientY - start.y,
        dockSize.width,
        dockSize.height
      )
    );
  };

  const finishDockDrag = (event: ReactPointerEvent<HTMLElement>) => {
    const start = dragStartRef.current;
    if (!start || start.pointerId !== event.pointerId) return;
    dragStartRef.current = null;
    const rect = dockRef.current?.getBoundingClientRect();
    if (!rect) return;
    const next = clampDockPosition(rect.left, rect.top, dockSize.width, dockSize.height);
    setDockPosition(next);
    persistDockLayout(next, dockSize);
  };

  const handleResizePointerDown = (
    direction: DockResizeDirection,
    event: ReactPointerEvent<HTMLButtonElement>
  ) => {
    if (event.button !== 0 || dockIsExpanded) return;
    const rect = dockRef.current?.getBoundingClientRect();
    if (!rect) return;
    resizeStartRef.current = {
      pointerId: event.pointerId,
      direction,
      x: event.clientX,
      y: event.clientY,
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
    };
    event.currentTarget.setPointerCapture(event.pointerId);
    event.preventDefault();
  };

  const handleResizePointerMove = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const start = resizeStartRef.current;
    if (!start || start.pointerId !== event.pointerId) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    const growsWest = start.direction.includes("w");
    const growsNorth = start.direction.includes("n");
    const nextSize = clampDockSize(
      start.width + (growsWest ? -dx : start.direction.includes("e") ? dx : 0),
      start.height + (growsNorth ? -dy : start.direction.includes("s") ? dy : 0)
    );
    const nextPosition = clampDockPosition(
      growsWest ? start.left + start.width - nextSize.width : start.left,
      growsNorth ? start.top + start.height - nextSize.height : start.top,
      nextSize.width,
      nextSize.height
    );
    setDockSize(nextSize);
    setDockPosition(nextPosition);
  };

  const finishDockResize = (event: ReactPointerEvent<HTMLButtonElement>) => {
    const start = resizeStartRef.current;
    if (!start || start.pointerId !== event.pointerId) return;
    resizeStartRef.current = null;
    const rect = dockRef.current?.getBoundingClientRect();
    if (!rect) return;
    const nextSize = clampDockSize(rect.width, rect.height);
    const nextPosition = clampDockPosition(rect.left, rect.top, nextSize.width, nextSize.height);
    setDockSize(nextSize);
    setDockPosition(nextPosition);
    persistDockLayout(nextPosition, nextSize);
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
  const ringCircumference = 2 * Math.PI * 51;

  const fullTimerPanel = (
    <section
      className={`surface-card w-full rounded-2xl p-5 sm:p-6 ${
        plannerPanelTarget
          ? ""
          : "max-h-[min(78vh,44rem)] overflow-y-auto shadow-2xl shadow-black/35"
      }`}
    >
      <div className="flex items-center justify-between gap-3 border-b border-[var(--lj-border)] pb-4">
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
            <p className="text-xs tabular-nums text-[var(--lj-text-secondary)]">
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
        {!plannerPanelTarget && (
          <button
            type="button"
            onClick={() => setIsExpanded(false)}
            aria-label="Collapse focus timer"
            className="surface-card flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[var(--lj-text-secondary)] transition hover:text-current"
          >
            <ChevronDown size={18} />
          </button>
        )}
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
                    : "text-[var(--lj-text-secondary)] hover:opacity-80 disabled:cursor-not-allowed disabled:opacity-50"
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
                  ? "bg-[var(--lj-primary-deep)]"
                  : "surface-card"
              }`}
            />
          ))}
          <span className="ml-1 text-[11px] tabular-nums text-[var(--lj-text-secondary)]">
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
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--lj-primary-deep)] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#4939C3]"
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
          <span className="text-xs font-semibold text-[var(--lj-text-secondary)]">Presets</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!isIdle}
              onClick={() => applyPreset(25, 5)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-semibold tabular-nums transition ${
                timerState.focusMinutes === 25 && timerState.breakMinutes === 5
                  ? "tone-violet"
                  : "surface-card text-[var(--lj-text-secondary)]"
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
                  : "surface-card text-[var(--lj-text-secondary)]"
              } disabled:cursor-not-allowed disabled:opacity-50`}
            >
              50/10
            </button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          <label className="block">
            <span className="mb-1 block text-[11px] text-[var(--lj-text-secondary)]">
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
            <span className="mb-1 block text-[11px] text-[var(--lj-text-secondary)]">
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
            <span className="mb-1 block text-[11px] text-[var(--lj-text-secondary)]">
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
          <label className="mb-1 block text-xs font-medium text-[var(--lj-text-secondary)]">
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
          <label className="mb-1 block text-xs font-medium text-[var(--lj-text-secondary)]">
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

  const renderFloatingClock = (inPictureInPicture = false) => {
    const dialSize = inPictureInPicture
      ? 136
      : Math.max(88, Math.min(dockSize.width - 32, dockSize.height - 112, 220));
    return (
    <section className="surface-card flex h-full w-full flex-col rounded-2xl p-3 shadow-2xl shadow-black/40">
      <div className="flex items-center justify-between gap-2">
        {inPictureInPicture ? <div className="h-7 flex-1" /> : <div
            role="button"
            tabIndex={0}
            aria-label="Move focus timer"
            title="Drag to move"
            onPointerDown={handleDockPointerDown}
            onPointerMove={handleDockPointerMove}
            onPointerUp={finishDockDrag}
            onPointerCancel={finishDockDrag}
            onKeyDown={(event) => {
              const delta = event.shiftKey ? 32 : 12;
              const movementByKey: Record<string, [number, number]> = {
                ArrowLeft: [-delta, 0], ArrowRight: [delta, 0],
                ArrowUp: [0, -delta], ArrowDown: [0, delta],
              };
              const movement = movementByKey[event.key];
              if (!movement || !dockPosition) return;
              event.preventDefault();
              const next = clampDockPosition(
                dockPosition.left + movement[0], dockPosition.top + movement[1],
                dockSize.width, dockSize.height
              );
              setDockPosition(next);
              persistDockLayout(next, dockSize);
            }}
            className="h-7 flex-1 touch-none cursor-move rounded-lg bg-transparent"
            style={{ backgroundColor: "transparent" }}
          />}
        <button
          type="button"
          onClick={() => inPictureInPicture ? pipWindow?.close() : setDockVisible(false)}
          aria-label={inPictureInPicture ? "Close floating focus timer" : "Hide floating focus timer"}
          title="Close timer"
          className="surface-inset flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[#92958C] transition hover:text-current"
        >
          <X size={14} />
        </button>
      </div>

      <div className="relative mx-auto mt-1 shrink-0" style={{ width: dialSize, height: dialSize }}>
        <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90" aria-hidden="true">
          <circle cx="60" cy="60" r="51" fill="none" stroke="rgba(255,255,255,.09)" strokeWidth="7" />
          <circle
            cx="60"
            cy="60"
            r="51"
            fill="none"
            stroke="#7C6FFF"
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={ringCircumference}
            strokeDashoffset={ringCircumference * (1 - progressPercent / 100)}
            className="transition-[stroke-dashoffset] duration-500"
          />
        </svg>
        <div className="absolute inset-0 flex flex-col items-center justify-center">
          <span
            className="whitespace-nowrap font-bold tabular-nums tracking-tight"
            style={{ fontSize: Math.max(14, Math.min(22, dialSize * 0.13)) }}
          >
            {formatClockTime(displaySeconds, totalModeSeconds >= 3600)}
          </span>
        </div>
      </div>

      <div className="mt-auto flex items-center justify-center gap-2 pt-1">
        <button
          type="button"
          onClick={isRunning ? handlePause : handleStart}
          aria-label={isRunning ? "Pause focus timer" : timerState.status === "paused" ? "Resume focus timer" : "Start focus timer"}
          className="flex h-9 w-9 items-center justify-center rounded-full bg-[var(--lj-primary-deep)] text-white transition hover:bg-[#4939C3] active:scale-95"
        >
          {isRunning ? <Pause size={16} /> : <Play size={16} fill="currentColor" />}
        </button>
        <button
          type="button"
          onClick={handleReset}
          aria-label="Reset focus timer"
          title="Reset timer"
          className="surface-inset flex h-9 w-9 items-center justify-center rounded-full text-[#92958C] transition hover:text-current"
        >
          <RotateCcw size={15} />
        </button>
      </div>
    </section>
    );
  };

  const dockIsExpanded = isExpanded && !plannerPanelTarget;
  const dockWidth = dockIsExpanded ? 384 : dockSize.width;
  const dockHeight = dockIsExpanded ? Math.min(window.innerHeight - 32, 704) : dockSize.height;
  const visibleDockPosition = dockPosition
    ? clampDockPosition(dockPosition.left, dockPosition.top, dockWidth, dockHeight)
    : null;

  return (
    <>
      {plannerPanelTarget && createPortal(fullTimerPanel, plannerPanelTarget)}
      {dockVisible && (
        <div
          ref={dockRef}
          className="fixed z-[80]"
          style={{
            width: dockIsExpanded ? "min(24rem, calc(100vw - 2rem))" : dockSize.width,
            height: dockIsExpanded ? undefined : dockSize.height,
            ...(visibleDockPosition
              ? { left: visibleDockPosition.left, top: visibleDockPosition.top }
              : { right: 20, bottom: 112 }),
          }}
        >
          {dockIsExpanded ? fullTimerPanel : renderFloatingClock()}
          {!dockIsExpanded && DOCK_RESIZE_HANDLES.map((handle) => (
            <button
              key={handle.direction}
              type="button"
              aria-label={`Resize floating focus timer from ${handle.direction}`}
              title="Drag to resize"
              onPointerDown={(event) => handleResizePointerDown(handle.direction, event)}
              onPointerMove={handleResizePointerMove}
              onPointerUp={finishDockResize}
              onPointerCancel={finishDockResize}
              className={`absolute z-10 touch-none rounded-full bg-transparent transition-colors hover:bg-[#7C6FFF]/30 focus-visible:bg-[#7C6FFF]/50 ${handle.position} ${handle.cursor}`}
            />
          ))}
        </div>
      )}
      {pipContainer && createPortal(renderFloatingClock(true), pipContainer)}
    </>
  );
}
