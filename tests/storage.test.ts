import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  KEYS,
  addActivityLog,
  addFocusSession,
  exportProgress,
  getActivityLog,
  getAssignments,
  getChecklistItems,
  getDLProgress,
  getDailyActivityCounts,
  getFlashcards,
  getFocusSessions,
  getPomodoroTimerState,
  getStreakData,
  getSubjectNotes,
  getUserSemester,
  getUserSubjects,
  getVaultNotes,
  getVideoWatchProgress,
  importProgress,
  normalizeRemotePlaylist,
  resetAllProgress,
  setAssignments,
  setChecklistItems,
  setDailyActivityCounts,
  setFlashcards,
  setFocusSessions,
  setImportedPlaylists,
  setPlaylistCompleted,
  setPomodoroTimerState,
  setStorageUser,
  setSubjectNotes,
  setUserSemester,
  setUserSubjects,
  setVaultNotes,
  setVideoWatchProgress,
} from "../lib/storage";
import { formatDateKey } from "../lib/planner";
import {
  createSubjectId,
  getSubjectTrack,
  type Assignment,
  type ChecklistItem,
  type Flashcard,
  type FocusSession,
  type ImportedPlaylist,
  type PomodoroTimerState,
  type SubjectTrack,
  type VaultNote,
} from "../lib/types";

interface MockStorageOptions {
  throwQuotaOnSet?: boolean;
}

class MemoryStorage implements Storage {
  private store = new Map<string, string>();
  public throwQuotaOnSet = false;
  public setItemCalls = 0;

  constructor(options: MockStorageOptions = {}) {
    this.throwQuotaOnSet = Boolean(options.throwQuotaOnSet);
  }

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
    this.setItemCalls += 1;
    if (this.throwQuotaOnSet) {
      const err = new Error("QuotaExceededError");
      err.name = "QuotaExceededError";
      throw err;
    }
    this.store.set(key, String(value));
  }
}

interface DispatchedEventRecord {
  type: string;
  detail: unknown;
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

class MockCustomEvent<T = unknown> {
  public readonly type: string;
  public readonly detail: T | undefined;

  constructor(type: string, init?: CustomEventInit<T>) {
    this.type = type;
    this.detail = init?.detail;
  }
}

describe("storage.ts", () => {
  let snapshot: GlobalSnapshot;
  let memoryStorage: MemoryStorage;
  let dispatchedEvents: DispatchedEventRecord[];
  let toastMessages: { message: string; icon?: string }[];

  beforeEach(() => {
    snapshot = captureGlobals();
    memoryStorage = new MemoryStorage();
    dispatchedEvents = [];
    toastMessages = [];

    const mockWindow = {
      dispatchEvent: (event: Event): boolean => {
        const custom = event as unknown as { type: string; detail?: unknown };
        dispatchedEvents.push({ type: custom.type, detail: custom.detail });
        return true;
      },
      showToast: (message: string, icon?: string): void => {
        toastMessages.push({ message, icon });
      },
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

  it("reads missing dl_progress and streak_data without writing or emitting events", () => {
    const dl = getDLProgress();
    const streak = getStreakData();

    assert.equal(dl.length, 7);
    assert.deepEqual(streak, { current: 0, lastActive: "", longest: 0 });
    assert.equal(memoryStorage.setItemCalls, 0);
    assert.equal(memoryStorage.length, 0);
    assert.equal(dispatchedEvents.length, 0);
  });

  it("persists all new domain entities and handles setPomodoroTimerState(null)", () => {
    const assignment: Assignment = {
      id: "a1",
      title: "AI Assignment",
      subjectId: "artificial-intelligence",
      kind: "assignment",
      dueDate: "2026-07-01",
      estimatedHours: 4,
      status: "todo",
      priority: "high",
      createdAt: 1000,
      updatedAt: 1000,
    };
    setAssignments([assignment]);
    assert.equal(getAssignments().length, 1);

    const session: FocusSession = {
      id: "fs1",
      subjectId: "artificial-intelligence",
      mode: "focus",
      durationMinutes: 25,
      completedAt: 2000,
      dateKey: "2026-06-15",
    };
    addFocusSession(session);
    assert.equal(getFocusSessions().length, 1);

    const timer: PomodoroTimerState = {
      mode: "focus",
      focusMinutes: 25,
      breakMinutes: 5,
      longBreakMinutes: 15,
      status: "running",
      remainingSeconds: 1500,
      targetEndMs: 500_000,
      subjectId: "general",
      completedPomodoros: 0,
    };
    setPomodoroTimerState(timer);
    assert.equal(getPomodoroTimerState()?.status, "running");

    setPomodoroTimerState(null);
    assert.equal(getPomodoroTimerState(), null);
    assert.equal(memoryStorage.getItem(KEYS.POMODORO_TIMER), null);

    const card: Flashcard = {
      id: "fc1",
      subjectId: "deep-learning",
      type: "qa",
      front: "What is ReLU?",
      back: "max(0, x)",
      tags: ["activation"],
      repetitions: 0,
      intervalDays: 0,
      easeFactor: 2.5,
      dueAt: 1000,
      lapses: 0,
      createdAt: 1000,
      updatedAt: 1000,
    };
    setFlashcards([card]);
    assert.equal(getFlashcards().length, 1);

    const note: VaultNote = {
      id: "n1",
      title: "Optimization",
      subjectId: "deep-learning",
      tags: ["adam"],
      content: "Momentum + RMSProp",
      createdAt: 1000,
      updatedAt: 1000,
    };
    setVaultNotes([note]);
    assert.equal(getVaultNotes().length, 1);
  });

  it("caps focus_sessions at 500 entries on write", () => {
    const many: FocusSession[] = Array.from({ length: 520 }, (_, i) => ({
      id: `s-${i}`,
      subjectId: "general",
      mode: "focus",
      durationMinutes: 25,
      completedAt: 1_700_000_000_000 + i * 1000,
      dateKey: "2026-06-15",
    }));
    setFocusSessions(many);
    const stored = getFocusSessions();
    assert.equal(stored.length, 500);
    assert.equal(stored[0].id, "s-519");
  });

  it("exports, validates imports (rejecting arrays/primitives/non-mirrored keys), and resets all progress", () => {
    setAssignments([
      {
        id: "a1",
        title: "Lab 1",
        subjectId: "elective-2",
        kind: "lab",
        dueDate: "2026-07-05",
        estimatedHours: 2,
        status: "todo",
        priority: "medium",
        createdAt: 1000,
        updatedAt: 1000,
      },
    ]);
    setSubjectNotes("elective-2", "Master theorem quick note");
    const todayKey = formatDateKey(Date.now());
    setDailyActivityCounts({ [todayKey]: 3 });

    const exported = exportProgress();
    const parsedExport = JSON.parse(exported) as Record<string, string>;
    assert.ok(KEYS.PLANNER_ASSIGNMENTS in parsedExport);
    assert.ok(KEYS.DAILY_ACTIVITY_COUNTS in parsedExport);
    assert.equal(parsedExport["subject_elective-2_notes"], "Master theorem quick note");

    resetAllProgress();
    assert.equal(getAssignments().length, 0);
    assert.deepEqual(getDailyActivityCounts(), {});
    assert.equal(getSubjectNotes("elective-2"), "");

    // Invalid JSON / arrays / primitives must be rejected
    assert.equal(importProgress("not json"), false);
    assert.equal(importProgress("[]"), false);
    assert.equal(importProgress('"hello"'), false);
    assert.equal(importProgress("123"), false);
    assert.equal(importProgress("null"), false);

    // Valid object imports mirrored keys and ignores non-mirrored keys
    const mixedPayload = JSON.stringify({
      [KEYS.PLANNER_ASSIGNMENTS]: parsedExport[KEYS.PLANNER_ASSIGNMENTS],
      [KEYS.DAILY_ACTIVITY_COUNTS]: parsedExport[KEYS.DAILY_ACTIVITY_COUNTS],
      "subject_elective-2_notes": "Restored note",
      evil_untracked_key: "should-not-be-written",
    });
    assert.equal(importProgress(mixedPayload), true);
    assert.equal(getAssignments().length, 1);
    assert.equal(getSubjectNotes("elective-2"), "Restored note");
    assert.deepEqual(getDailyActivityCounts(), { [todayKey]: 3 });
    assert.equal(memoryStorage.getItem("evil_untracked_key"), null);
  });

  it("handles QuotaExceededError without throwing and shows toast", () => {
    memoryStorage.throwQuotaOnSet = true;

    assert.doesNotThrow(() => {
      setVaultNotes([
        {
          id: "n-quota",
          title: "Large Note",
          subjectId: "general",
          tags: [],
          content: "Test",
          createdAt: 1000,
          updatedAt: 1000,
        },
      ]);
    });

    assert.equal(toastMessages.length, 1);
    assert.equal(toastMessages[0].icon, "ERR");
    assert.equal(dispatchedEvents.length, 0);
  });

  it("tracks daily_activity_counts in addActivityLog beyond 50 log cap and prunes >120 days", () => {
    const now = Date.now();
    const todayKey = formatDateKey(now);
    const old150Key = formatDateKey(now - 150 * 86_400_000);
    const kept60Key = formatDateKey(now - 60 * 86_400_000);

    // Seed raw storage with a 150-day-old key and a 60-day-old key
    memoryStorage.setItem(
      KEYS.DAILY_ACTIVITY_COUNTS,
      JSON.stringify({
        [old150Key]: 5,
        [kept60Key]: 4,
      })
    );

    for (let i = 0; i < 55; i += 1) {
      addActivityLog({
        type: i % 2 === 0 ? "focus" : "flashcard",
        name: `Session ${i}`,
        subject: "Deep Learning",
        timestamp: now,
      });
    }

    // activity_log is capped at 50
    assert.equal(getActivityLog().length, 50);

    // daily_activity_counts retains full 55 count for today, keeps 60-day key, and prunes 150-day key
    const counts = getDailyActivityCounts();
    assert.equal(counts[todayKey], 55);
    assert.equal(counts[kept60Key], 4);
    assert.equal(counts[old150Key], undefined);
  });

  it("falls back to [] on corrupted or non-array learning_checklist JSON and normalizes items", () => {
    const invalidPayloads = ["{corrupted json", "123", '"hello"', "null", '{"id":"x"}'];

    for (const payload of invalidPayloads) {
      memoryStorage.setItem(KEYS.CHECKLIST, payload);
      assert.deepEqual(
        getChecklistItems(),
        [],
        `Expected [] for payload ${payload}`
      );
    }

    // Mixed array with invalid entries drops invalid ones and normalizes valid items
    memoryStorage.setItem(
      KEYS.CHECKLIST,
      JSON.stringify([
        null,
        { id: 123, title: "bad id" },
        {
          id: "item-1",
          title: "Read Attention Is All You Need",
          description: "Focus on multi-head equations",
          kind: "read",
          completed: true,
          resourceUrl: "https://arxiv.org/abs/1706.03762",
          attachmentId: "att-1",
          createdAt: 123456,
        },
        {
          id: "item-2",
          title: "Solve practice sheet",
          kind: "unknown-kind",
          completed: "not-bool",
          createdAt: 234567,
        },
      ])
    );

    const items = getChecklistItems();
    assert.equal(items.length, 2);
    assert.deepEqual(items[0], {
      id: "item-1",
      title: "Read Attention Is All You Need",
      description: "Focus on multi-head equations",
      kind: "read",
      completed: true,
      resourceUrl: "https://arxiv.org/abs/1706.03762",
      attachmentId: "att-1",
      createdAt: 123456,
    });
    assert.deepEqual(items[1], {
      id: "item-2",
      title: "Solve practice sheet",
      kind: "task",
      completed: false,
      createdAt: 234567,
    });
  });

  it("round-trips KEYS.CHECKLIST and video_watch_progress_* through exportProgress, importProgress, and resetAllProgress", () => {
    const checklist: ChecklistItem[] = [
      {
        id: "cl-1",
        title: "Implement Transformer block",
        description: "LayerNorm + residual connection",
        kind: "task",
        completed: false,
        createdAt: 1_700_000_000_000,
      },
      {
        id: "cl-2",
        title: "Read Optimization Notes",
        kind: "read",
        completed: true,
        resourceUrl: "https://example.com/opt",
        createdAt: 1_700_000_001_000,
      },
    ];
    setChecklistItems(checklist);

    const watchKey = "deep-learning:42";
    setVideoWatchProgress(watchKey, 1500, 1200); // clamped to duration 1200
    assert.deepEqual(getVideoWatchProgress(watchKey), {
      seconds: 1200,
      duration: 1200,
    });

    setVideoWatchProgress("tutorial:pl1:vid9", -30, 600); // clamped to 0
    assert.deepEqual(getVideoWatchProgress("tutorial:pl1:vid9"), {
      seconds: 0,
      duration: 600,
    });

    const exported = exportProgress();
    const parsedExport = JSON.parse(exported) as Record<string, string>;
    assert.ok(KEYS.CHECKLIST in parsedExport);
    assert.ok(
      `video_watch_progress_${encodeURIComponent(watchKey)}` in parsedExport
    );

    resetAllProgress();
    assert.deepEqual(getChecklistItems(), []);
    assert.deepEqual(getVideoWatchProgress(watchKey), { seconds: 0, duration: 0 });
    assert.deepEqual(getVideoWatchProgress("tutorial:pl1:vid9"), {
      seconds: 0,
      duration: 0,
    });

    assert.equal(importProgress(exported), true);
    assert.deepEqual(getChecklistItems(), checklist);
    assert.deepEqual(getVideoWatchProgress(watchKey), {
      seconds: 1200,
      duration: 1200,
    });
    assert.deepEqual(getVideoWatchProgress("tutorial:pl1:vid9"), {
      seconds: 0,
      duration: 600,
    });
  });

  it("preserves ImportedPlaylist.favorite and separatePage in normalizeRemotePlaylist", () => {
    assert.equal(normalizeRemotePlaylist("pl-bad", {}), null);

    const withFlags = normalizeRemotePlaylist("pl-1", {
      playlistId: "pl-1",
      playlistTitle: "Stanford CS224N",
      videos: [
        {
          videoId: "v1",
          title: "Lecture 1",
          duration: "45m",
          durationSeconds: 2700,
        },
      ],
      addedAt: 1_700_000_000_000,
      favorite: true,
      separatePage: true,
    });

    assert.ok(withFlags);
    assert.equal(withFlags.favorite, true);
    assert.equal(withFlags.separatePage, true);

    const withoutFlags = normalizeRemotePlaylist("pl-2", {
      playlistTitle: "Unflagged Playlist",
      videos: [],
      addedAt: 1_700_000_000_500,
      favorite: false,
      separatePage: false,
    });

    assert.ok(withoutFlags);
    assert.equal(withoutFlags.playlistId, "pl-2");
    assert.equal("favorite" in withoutFlags, false);
    assert.equal("separatePage" in withoutFlags, false);
  });

  it("emits learning-playlists-changed, learning-playlist-progress-changed, and learning-video-watch-progress-changed events", () => {
    const playlist: ImportedPlaylist = {
      playlistId: "pl-emit",
      playlistTitle: "Deep Learning Tutorials",
      videos: [
        {
          videoId: "vid-1",
          title: "Intro",
          duration: "10m",
          durationSeconds: 600,
        },
      ],
      addedAt: 1_700_000_000_000,
      favorite: true,
      separatePage: true,
    };

    dispatchedEvents = [];
    setImportedPlaylists("tutorials", [playlist]);
    assert.ok(
      dispatchedEvents.some((e) => e.type === "learning-playlists-changed"),
      "Expected learning-playlists-changed event"
    );

    dispatchedEvents = [];
    setPlaylistCompleted("pl-emit", ["vid-1"]);
    assert.ok(
      dispatchedEvents.some(
        (e) => e.type === "learning-playlist-progress-changed"
      ),
      "Expected learning-playlist-progress-changed event"
    );

    dispatchedEvents = [];
    setVideoWatchProgress("deep-learning:1", 120, 600);
    assert.ok(
      dispatchedEvents.some(
        (e) => e.type === "learning-video-watch-progress-changed"
      ),
      "Expected learning-video-watch-progress-changed event"
    );
    assert.ok(
      dispatchedEvents.some(
        (e) =>
          e.type === "learning-data-updated" &&
          (e.detail as { key?: string } | undefined)?.key ===
            `video_watch_progress_${encodeURIComponent("deep-learning:1")}`
      ),
      "Expected learning-data-updated event for video watch progress key"
    );
  });

  it("isolates custom subjects and semester per user and preserves General fallback", () => {
    // Default starter subjects exclude old 6th-sem courses and include General
    const defaults = getUserSubjects();
    assert.ok(defaults.some((s) => s.id === "general"));
    assert.equal(
      defaults.some((s) => s.id === "engineering-economics"),
      false
    );

    const sem7Subjects: SubjectTrack[] = [
      { id: "distributed-systems", name: "Distributed Systems", accentColor: "#7C6FFF" },
      { id: "compiler-design", name: "Compiler Design", accentColor: "#3EE0A0" },
    ];

    setStorageUser("user-a");
    setUserSemester("7th Semester");
    setUserSubjects(sem7Subjects);

    const userASubjects = getUserSubjects();
    assert.deepEqual(
      userASubjects.map((s) => s.id),
      ["distributed-systems", "compiler-design", "general"]
    );
    assert.equal(getUserSemester(), "7th Semester");
    assert.equal(
      getSubjectTrack("distributed-systems", userASubjects).name,
      "Distributed Systems"
    );
    assert.equal(
      getSubjectTrack("removed-custom-course", userASubjects).name,
      "Removed Custom Course"
    );
    assert.equal(
      createSubjectId("Distributed Systems", userASubjects.map((s) => s.id)),
      "distributed-systems-2"
    );
    assert.equal(createSubjectId("General", []), "subject");

    // Switching to another signed-in user isolates their profile & subjects
    setStorageUser("user-b");
    assert.equal(getUserSemester(), "");
    assert.equal(
      getUserSubjects().some((s) => s.id === "distributed-systems"),
      false
    );

    // Export & import preserves user_subjects and user_semester
    setStorageUser("user-a");
    const exported = exportProgress();
    resetAllProgress();
    assert.equal(getUserSemester(), "");
    assert.equal(importProgress(exported), true);
    assert.equal(getUserSemester(), "7th Semester");
    assert.deepEqual(
      getUserSubjects().map((s) => s.id),
      ["distributed-systems", "compiler-design", "general"]
    );
  });
});
