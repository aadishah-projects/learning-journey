import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  extractWikiLinks,
  formatNoteAsMarkdownFile,
  getBacklinks,
  noteExcerptToFlashcardDraft,
  parseMarkdown,
  resolveWikiLink,
} from "../lib/markdown";
import {
  aggregateLastNDaysFocus,
  buildConsistencyHeatmap,
  computeRemainingSeconds,
  formatDateKey,
  getAssignmentUrgency,
  getNextPomodoroMode,
  getPlannerSummary,
  getTodayFocusStats,
  sortAssignments,
} from "../lib/planner";
import { searchWorkspace } from "../lib/search";
import {
  createFlashcard,
  getDeckStats,
  getDueCards,
  parseCloze,
  previewIntervals,
  scheduleCard,
} from "../lib/srs";
import {
  KEYS,
  addActivityLog,
  addFocusSession,
  exportProgress,
  getActivityLog,
  getAssignments,
  getDailyActivityCounts,
  getFlashcards,
  getFocusSessions,
  getPomodoroTimerState,
  getStreakData,
  getVaultNotes,
  importProgress,
  resetAllProgress,
  setAssignments,
  setFlashcards,
  setPomodoroTimerState,
  setStorageUser,
  setVaultNotes,
  updateStreak,
} from "../lib/storage";
import type {
  Assignment,
  FocusSession,
  PomodoroTimerState,
  VaultNote,
} from "../lib/types";

class MemoryStorage implements Storage {
  private store = new Map<string, string>();

  get length(): number {
    return this.store.size;
  }

  clear(): void {
    this.store.clear();
  }

  getItem(key: string): string | null {
    return this.store.has(key) ? this.store.get(key)! : null;
  }

  key(index: number): string | null {
    return Array.from(this.store.keys())[index] ?? null;
  }

  removeItem(key: string): void {
    this.store.delete(key);
  }

  setItem(key: string, value: string): void {
    this.store.set(key, String(value));
  }
}

class MockCustomEvent<T = unknown> {
  public readonly type: string;
  public readonly detail: T | undefined;

  constructor(type: string, init?: CustomEventInit<T>) {
    this.type = type;
    this.detail = init?.detail;
  }
}

interface GlobalSnapshot {
  hasWindow: boolean;
  windowDesc: PropertyDescriptor | undefined;
  hasLocalStorage: boolean;
  localStorageDesc: PropertyDescriptor | undefined;
  hasCustomEvent: boolean;
  customEventDesc: PropertyDescriptor | undefined;
}

function captureGlobals(): GlobalSnapshot {
  const g = globalThis as Record<string, unknown>;
  return {
    hasWindow: "window" in g,
    windowDesc: Object.getOwnPropertyDescriptor(g, "window"),
    hasLocalStorage: "localStorage" in g,
    localStorageDesc: Object.getOwnPropertyDescriptor(g, "localStorage"),
    hasCustomEvent: "CustomEvent" in g,
    customEventDesc: Object.getOwnPropertyDescriptor(g, "CustomEvent"),
  };
}

function restoreGlobals(snapshot: GlobalSnapshot): void {
  const g = globalThis as Record<string, unknown>;

  if (snapshot.hasWindow && snapshot.windowDesc) {
    Object.defineProperty(g, "window", snapshot.windowDesc);
  } else {
    delete g["window"];
  }

  if (snapshot.hasLocalStorage && snapshot.localStorageDesc) {
    Object.defineProperty(g, "localStorage", snapshot.localStorageDesc);
  } else {
    delete g["localStorage"];
  }

  if (snapshot.hasCustomEvent && snapshot.customEventDesc) {
    Object.defineProperty(g, "CustomEvent", snapshot.customEventDesc);
  } else {
    delete g["CustomEvent"];
  }
}

describe("acceptance: end-to-end learning workflows", () => {
  let snapshot: GlobalSnapshot;
  let memoryStorage: MemoryStorage;
  let emittedKeys: string[];

  beforeEach(() => {
    snapshot = captureGlobals();
    memoryStorage = new MemoryStorage();
    emittedKeys = [];

    const mockWindow = {
      dispatchEvent: (event: Event): boolean => {
        const custom = event as unknown as {
          type: string;
          detail?: { key?: string };
        };
        if (custom.type === "learning-data-updated" && custom.detail?.key) {
          emittedKeys.push(custom.detail.key);
        }
        return true;
      },
      showToast: (): void => {},
    };

    const g = globalThis as Record<string, unknown>;
    Object.defineProperty(g, "localStorage", {
      value: memoryStorage,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(g, "window", {
      value: mockWindow,
      configurable: true,
      writable: true,
    });
    Object.defineProperty(g, "CustomEvent", {
      value: MockCustomEvent,
      configurable: true,
      writable: true,
    });

    setStorageUser(null);
  });

  afterEach(() => {
    setStorageUser(null);
    restoreGlobals(snapshot);
  });

  it("completes Assignment -> Pomodoro Focus Session -> Activity Log -> 7-day analytics & 12-week heatmap", () => {
    const nowMs = Date.now();
    const todayKey = formatDateKey(nowMs);
    const dueTomorrowKey = formatDateKey(nowMs + 86_400_000);

    // 1. Create and persist assignments, then verify urgency & sorting
    const aiLab: Assignment = {
      id: "assign-ai-astar",
      title: "A* Pathfinding Lab",
      subjectId: "artificial-intelligence",
      kind: "lab",
      dueDate: dueTomorrowKey,
      estimatedHours: 3,
      status: "in-progress",
      priority: "high",
      notes: "Implement admissible Manhattan heuristic",
      createdAt: nowMs - 10_000,
      updatedAt: nowMs - 10_000,
    };
    const econHw: Assignment = {
      id: "assign-econ-npv",
      title: "NPV Cashflow Worksheet",
      subjectId: "engineering-economics",
      kind: "assignment",
      dueDate: formatDateKey(nowMs + 5 * 86_400_000),
      estimatedHours: 2,
      status: "todo",
      priority: "medium",
      createdAt: nowMs - 5_000,
      updatedAt: nowMs - 5_000,
    };

    setAssignments([econHw, aiLab]);
    const persistedAssignments = sortAssignments(getAssignments(), nowMs);
    assert.equal(persistedAssignments.length, 2);
    assert.equal(persistedAssignments[0].id, aiLab.id);
    assert.equal(
      getAssignmentUrgency(persistedAssignments[0], nowMs).tier,
      "due-soon"
    );
    assert.equal(getPlannerSummary(persistedAssignments, nowMs).active, 2);

    // 2. Start a Pomodoro timer bound to the AI lab, advance past targetEndMs, and complete it
    const timerStartMs = nowMs - 25 * 60_000;
    const runningTimer: PomodoroTimerState = {
      mode: "focus",
      focusMinutes: 25,
      breakMinutes: 5,
      longBreakMinutes: 15,
      status: "running",
      remainingSeconds: 25 * 60,
      targetEndMs: nowMs,
      subjectId: aiLab.subjectId,
      assignmentId: aiLab.id,
      completedPomodoros: 0,
    };
    setPomodoroTimerState(runningTimer);
    assert.equal(computeRemainingSeconds(runningTimer, timerStartMs), 25 * 60);
    assert.equal(computeRemainingSeconds(runningTimer, nowMs + 1000), 0);

    const transition = getNextPomodoroMode(
      runningTimer.mode,
      runningTimer.completedPomodoros
    );
    assert.equal(transition.nextMode, "short-break");
    assert.equal(transition.nextCompletedPomodoros, 1);

    setPomodoroTimerState({
      ...runningTimer,
      mode: transition.nextMode,
      status: "idle",
      remainingSeconds: 5 * 60,
      targetEndMs: null,
      completedPomodoros: transition.nextCompletedPomodoros,
    });
    assert.equal(getPomodoroTimerState()?.status, "idle");

    const completedFocus: FocusSession = {
      id: "focus-ai-1",
      subjectId: aiLab.subjectId,
      assignmentId: aiLab.id,
      mode: "focus",
      durationMinutes: 25,
      completedAt: nowMs,
      dateKey: todayKey,
      label: aiLab.title,
    };
    const breakSession: FocusSession = {
      id: "break-ai-1",
      subjectId: aiLab.subjectId,
      mode: "short-break",
      durationMinutes: 5,
      completedAt: nowMs + 5 * 60_000,
      dateKey: todayKey,
    };
    addFocusSession(completedFocus);
    addFocusSession(breakSession);

    addActivityLog({
      type: "focus",
      name: `25m focus: ${aiLab.title}`,
      subject: "Artificial Intelligence",
      timestamp: nowMs,
    });
    updateStreak();

    // 3. Complete the assignment and log completion activity
    setAssignments(
      getAssignments().map((a) =>
        a.id === aiLab.id ? { ...a, status: "done", updatedAt: nowMs + 1000 } : a
      )
    );
    addActivityLog({
      type: "assignment",
      name: aiLab.title,
      subject: "Artificial Intelligence",
      timestamp: nowMs + 1000,
    });

    const updatedSummary = getPlannerSummary(getAssignments(), nowMs + 1000);
    assert.equal(updatedSummary.completed, 1);
    assert.equal(updatedSummary.active, 1);
    assert.equal(updatedSummary.totalEstimatedHoursRemaining, 2);

    // 4. Compute 7-day focus analytics & 12-week consistency heatmap from persisted state
    const sessions = getFocusSessions();
    const activityLog = getActivityLog();
    const dailyCounts = getDailyActivityCounts();

    assert.equal(activityLog.length, 2);
    assert.equal(dailyCounts[todayKey], 2);
    assert.equal(getStreakData().current, 1);

    const todayStats = getTodayFocusStats(sessions, nowMs);
    assert.deepEqual(todayStats, { focusMinutes: 25, sessionCount: 1 });

    const last7Days = aggregateLastNDaysFocus(sessions, 7, nowMs);
    assert.equal(last7Days.length, 7);
    assert.equal(last7Days[6].dateKey, todayKey);
    assert.equal(last7Days[6].focusMinutes, 25);
    assert.equal(last7Days[6].sessionCount, 1);

    const heatmap = buildConsistencyHeatmap({
      sessions,
      activityLog,
      dailyActivityCounts: dailyCounts,
      weeks: 12,
      nowMs,
    });
    assert.equal(heatmap.length, 84);
    const todayCell = heatmap.find((cell) => cell.dateKey === todayKey);
    assert.ok(todayCell);
    // 25 focusMinutes + 2 activities * 15 = 55 => intensity 3
    assert.equal(todayCell.focusMinutes, 25);
    assert.equal(todayCell.activityCount, 2);
    assert.equal(todayCell.intensity, 3);
    assert.ok(emittedKeys.includes(KEYS.FOCUS_SESSIONS));
    assert.ok(emittedKeys.includes(KEYS.DAILY_ACTIVITY_COUNTS));
  });

  it("completes Vault Note -> [[Wiki-Link]] -> Flashcard Draft -> SM-2 Review -> Search -> Export/Import -> Reset", () => {
    const baseMs = 1_750_000_000_000;
    const dayMs = 86_400_000;

    // 1. Create linked Vault Notes
    const gradientNote: VaultNote = {
      id: "note-gd",
      title: "Gradient Descent",
      subjectId: "deep-learning",
      tags: ["optimization", "calculus"],
      content: "Update parameters opposite the gradient.",
      createdAt: baseMs,
      updatedAt: baseMs,
    };
    const backpropNote: VaultNote = {
      id: "note-bp",
      title: "Backpropagation",
      subjectId: "deep-learning",
      tags: ["neural-nets", "optimization"],
      content: [
        "# Backpropagation",
        "",
        "Uses the {{chain rule::calculus}} to compute gradients for [[Gradient Descent|GD]].",
        "",
        "- Propagates error backward through layers",
      ].join("\n"),
      pinned: true,
      createdAt: baseMs + 1000,
      updatedAt: baseMs + 1000,
    };

    setVaultNotes([gradientNote, backpropNote]);
    const persistedNotes = getVaultNotes();
    assert.equal(persistedNotes.length, 2);

    const blocks = parseMarkdown(backpropNote.content);
    assert.equal(blocks[0].type, "heading");
    assert.deepEqual(extractWikiLinks(backpropNote.content), [
      "Gradient Descent",
    ]);
    assert.equal(
      resolveWikiLink("Gradient Descent", persistedNotes)?.id,
      gradientNote.id
    );
    assert.deepEqual(
      getBacklinks(gradientNote, persistedNotes).map((n) => n.id),
      [backpropNote.id]
    );
    const exportedMd = formatNoteAsMarkdownFile(backpropNote);
    assert.equal(exportedMd.filename, "backpropagation.md");
    assert.ok(exportedMd.content.includes("# Backpropagation"));

    // 2. Extract a Cloze flashcard draft from the note and persist the flashcard
    const clozeLine =
      "Uses the {{chain rule::calculus}} to compute gradients.";
    const draft = noteExcerptToFlashcardDraft(backpropNote, clozeLine);
    assert.equal(draft.type, "cloze");
    assert.equal(draft.sourceNoteId, backpropNote.id);

    const clozeParsed = parseCloze(draft.front);
    assert.equal(clozeParsed.hasCloze, true);
    assert.equal(clozeParsed.clozes[0].answer, "chain rule");
    assert.equal(clozeParsed.clozes[0].hint, "calculus");

    const card = createFlashcard(
      {
        id: "fc-bp-1",
        subjectId: draft.subjectId,
        type: draft.type,
        front: draft.front,
        back: draft.back,
        tags: draft.tags,
        sourceNoteId: draft.sourceNoteId,
      },
      baseMs + 2000
    );
    setFlashcards([card]);

    // 3. Review the due flashcard via SM-2 (Again -> Good -> Good)
    const dueInitial = getDueCards(getFlashcards(), baseMs + 2000);
    assert.equal(dueInitial.length, 1);
    assert.equal(previewIntervals(dueInitial[0], baseMs + 2000)[1], "10m");

    const afterAgain = scheduleCard(dueInitial[0], 1, baseMs + 3000);
    assert.equal(afterAgain.lapses, 1);
    assert.equal(afterAgain.repetitions, 0);

    const afterGood1 = scheduleCard(afterAgain, 3, baseMs + 15 * 60_000);
    assert.equal(afterGood1.repetitions, 1);
    assert.equal(afterAgain.intervalDays, 0);
    assert.equal(afterGood1.intervalDays, 1);

    const afterGood2 = scheduleCard(
      afterGood1,
      3,
      baseMs + 15 * 60_000 + dayMs
    );
    assert.equal(afterGood2.repetitions, 2);
    assert.equal(afterGood2.intervalDays, 6);

    setFlashcards([afterGood2]);
    addActivityLog({
      type: "flashcard",
      name: "Reviewed Backpropagation Cloze",
      subject: "Deep Learning",
      timestamp: baseMs + 15 * 60_000 + dayMs,
    });

    assert.deepEqual(
      getDeckStats(getFlashcards(), baseMs + 15 * 60_000 + dayMs),
      {
        total: 1,
        due: 0,
        newCount: 0,
        learning: 1,
        mastered: 0,
      }
    );

    // 4. Find both Note and Flashcard via searchWorkspace
    const searchHits = searchWorkspace("Backpropagation", {
      assignments: getAssignments(),
      flashcards: getFlashcards(),
      notes: getVaultNotes(),
    });
    assert.ok(
      searchHits.some(
        (hit) => hit.type === "note" && hit.href === `/notes?note=${backpropNote.id}`
      )
    );
    assert.ok(
      searchHits.some(
        (hit) => hit.type === "flashcard" && hit.href === "/review"
      )
    );

    // 5. Export full progress, reset, verify wipe, then re-import & verify restoration
    const exportedJson = exportProgress();
    const exportedObj = JSON.parse(exportedJson) as Record<string, string>;
    assert.ok(KEYS.VAULT_NOTES in exportedObj);
    assert.ok(KEYS.SRS_FLASHCARDS in exportedObj);
    assert.ok(KEYS.DAILY_ACTIVITY_COUNTS in exportedObj);

    resetAllProgress();
    assert.equal(getVaultNotes().length, 0);
    assert.equal(getFlashcards().length, 0);
    assert.equal(getAssignments().length, 0);
    assert.equal(getFocusSessions().length, 0);
    assert.equal(getPomodoroTimerState(), null);
    assert.deepEqual(getDailyActivityCounts(), {});

    assert.equal(importProgress(exportedJson), true);
    const restoredNotes = getVaultNotes();
    const restoredCards = getFlashcards();
    assert.equal(restoredNotes.length, 2);
    assert.equal(restoredCards.length, 1);
    assert.equal(restoredCards[0].repetitions, 2);
    assert.equal(restoredCards[0].intervalDays, 6);
    assert.equal(restoredCards[0].lapses, 1);
    assert.equal(
      getBacklinks(restoredNotes[0], restoredNotes).map((n) => n.id)[0],
      backpropNote.id
    );

    // Final clean reset
    resetAllProgress();
    assert.equal(getVaultNotes().length, 0);
    assert.equal(getFlashcards().length, 0);
  });
});
