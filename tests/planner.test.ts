import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  aggregateLastNDaysFocus,
  buildConsistencyHeatmap,
  clampBreakMinutes,
  clampFocusMinutes,
  clampLongBreakMinutes,
  computeRemainingSeconds,
  filterAssignments,
  formatDateKey,
  getAssignmentUrgency,
  getNextPomodoroMode,
  getPlannerSummary,
  getTodayFocusStats,
  parseDueTimestamp,
  sanitizeEstimatedHours,
  sortAssignments,
} from "../lib/planner";
import type {
  ActivityLog,
  Assignment,
  Flashcard,
  FocusSession,
  PomodoroTimerState,
} from "../lib/types";

const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

function makeAssignment(overrides: Partial<Assignment> = {}): Assignment {
  return {
    id: overrides.id ?? "a-1",
    title: overrides.title ?? "Lab 1",
    subjectId: overrides.subjectId ?? "artificial-intelligence",
    kind: overrides.kind ?? "assignment",
    dueDate: overrides.dueDate ?? "2026-06-15T12:00:00.000Z",
    estimatedHours: overrides.estimatedHours ?? 2,
    status: overrides.status ?? "todo",
    priority: overrides.priority ?? "medium",
    createdAt: overrides.createdAt ?? 1000,
    updatedAt: overrides.updatedAt ?? 1000,
    ...(overrides.notes ? { notes: overrides.notes } : {}),
  };
}

describe("planner.ts", () => {
  it("validates calendar round-trip in parseDueTimestamp", () => {
    assert.ok(Number.isNaN(parseDueTimestamp("")));
    assert.ok(Number.isNaN(parseDueTimestamp("   ")));
    assert.ok(Number.isNaN(parseDueTimestamp("2026-02-31")));
    assert.ok(Number.isNaN(parseDueTimestamp("2026-02-29"))); // 2026 is not leap year
    assert.ok(Number.isNaN(parseDueTimestamp("2026-13-01")));

    const leapDay = parseDueTimestamp("2024-02-29");
    assert.ok(Number.isFinite(leapDay));
    const parsedDate = new Date(leapDay);
    assert.equal(parsedDate.getFullYear(), 2024);
    assert.equal(parsedDate.getMonth(), 1);
    assert.equal(parsedDate.getDate(), 29);
    assert.equal(parsedDate.getHours(), 23);
    assert.equal(parsedDate.getMinutes(), 59);
  });

  it("classifies urgency boundary conditions accurately", () => {
    const dueMs = Date.parse("2026-06-15T12:00:00.000Z");
    const assignment = makeAssignment({
      dueDate: "2026-06-15T12:00:00.000Z",
    });

    // diffMs = -1 => overdue
    assert.equal(
      getAssignmentUrgency(assignment, dueMs + 1).tier,
      "overdue"
    );
    // diffMs = 0 => due-today
    assert.equal(
      getAssignmentUrgency(assignment, dueMs).tier,
      "due-today"
    );
    // diffMs = 24h => due-today
    assert.equal(
      getAssignmentUrgency(assignment, dueMs - DAY_MS).tier,
      "due-today"
    );
    // diffMs = 24h + 1ms => due-soon
    assert.equal(
      getAssignmentUrgency(assignment, dueMs - DAY_MS - 1).tier,
      "due-soon"
    );
    // diffMs = 72h => due-soon
    assert.equal(
      getAssignmentUrgency(assignment, dueMs - 3 * DAY_MS).tier,
      "due-soon"
    );
    // diffMs = 72h + 1ms => upcoming
    assert.equal(
      getAssignmentUrgency(assignment, dueMs - 3 * DAY_MS - 1).tier,
      "upcoming"
    );
    // done => completed regardless of due date
    assert.equal(
      getAssignmentUrgency(
        makeAssignment({
          dueDate: "2020-01-01",
          status: "done",
        }),
        dueMs
      ).tier,
      "completed"
    );
  });

  it("sanitizes estimatedHours and sorts assignments deterministically", () => {
    assert.equal(sanitizeEstimatedHours(-5), 0);
    assert.equal(sanitizeEstimatedHours(Number.NaN), 0);
    assert.equal(sanitizeEstimatedHours(Infinity), 0);
    assert.equal(sanitizeEstimatedHours(2500), 1000);
    assert.equal(sanitizeEstimatedHours(3.5), 3.5);

    const nowMs = Date.parse("2026-06-10T12:00:00.000Z");
    const items: Assignment[] = [
      makeAssignment({
        id: "done-overdue",
        dueDate: "2026-06-01T12:00:00.000Z",
        status: "done",
        priority: "high",
      }),
      makeAssignment({
        id: "no-date",
        dueDate: "",
        priority: "high",
        createdAt: 100,
      }),
      makeAssignment({
        id: "upcoming-low",
        dueDate: "2026-06-20T12:00:00.000Z",
        priority: "low",
        createdAt: 200,
      }),
      makeAssignment({
        id: "due-today-med",
        dueDate: "2026-06-11T00:00:00.000Z",
        priority: "medium",
        createdAt: 300,
      }),
      makeAssignment({
        id: "overdue-low",
        dueDate: "2026-06-09T12:00:00.000Z",
        priority: "low",
        createdAt: 400,
      }),
      makeAssignment({
        id: "due-today-high-same-due",
        dueDate: "2026-06-11T00:00:00.000Z",
        priority: "high",
        createdAt: 500,
      }),
    ];

    const sorted = sortAssignments(items, nowMs);
    assert.deepEqual(
      sorted.map((a) => a.id),
      [
        "overdue-low",
        "due-today-high-same-due",
        "due-today-med",
        "upcoming-low",
        "no-date",
        "done-overdue",
      ]
    );
    // Original array must remain untouched
    assert.equal(items[0].id, "done-overdue");
  });

  it("filters assignments and summarizes remaining workload", () => {
    const nowMs = Date.parse("2026-06-10T12:00:00.000Z");
    const items = [
      makeAssignment({
        id: "1",
        title: "AI Search Lab",
        subjectId: "artificial-intelligence",
        kind: "lab",
        status: "todo",
        dueDate: "2026-06-09T12:00:00.000Z",
        estimatedHours: 4,
      }),
      makeAssignment({
        id: "2",
        title: "Econ Cashflow",
        subjectId: "engineering-economics",
        kind: "assignment",
        status: "done",
        dueDate: "2026-06-09T12:00:00.000Z",
        estimatedHours: 10,
      }),
      makeAssignment({
        id: "3",
        title: "A* Notes Review",
        subjectId: "artificial-intelligence",
        kind: "exam",
        status: "in-progress",
        dueDate: "2026-06-10T18:00:00.000Z",
        estimatedHours: 3,
      }),
    ];

    const filtered = filterAssignments(items, {
      status: "active",
      subjectId: "artificial-intelligence",
      search: "lab",
    });
    assert.deepEqual(
      filtered.map((a) => a.id),
      ["1"]
    );

    const summary = getPlannerSummary(items, nowMs);
    assert.equal(summary.total, 3);
    assert.equal(summary.active, 2);
    assert.equal(summary.completed, 1);
    assert.equal(summary.overdue, 1);
    assert.equal(summary.dueToday, 1);
    assert.equal(summary.urgentCount, 2);
    assert.equal(summary.totalEstimatedHoursRemaining, 7);
  });

  it("computes remaining seconds and enforces pomodoro bounds", () => {
    assert.equal(clampFocusMinutes(0), 1);
    assert.equal(clampFocusMinutes(500), 180);
    assert.equal(clampBreakMinutes(0), 1);
    assert.equal(clampBreakMinutes(120), 60);
    assert.equal(clampLongBreakMinutes(undefined, 10), 30);
    assert.equal(clampLongBreakMinutes(undefined, 5), 15);
    assert.equal(clampLongBreakMinutes(200, 5), 90);

    assert.deepEqual(getNextPomodoroMode("focus", 0), {
      nextMode: "short-break",
      nextCompletedPomodoros: 1,
    });
    assert.deepEqual(getNextPomodoroMode("focus", 3), {
      nextMode: "long-break",
      nextCompletedPomodoros: 4,
    });
    assert.deepEqual(getNextPomodoroMode("long-break", 4), {
      nextMode: "focus",
      nextCompletedPomodoros: 4,
    });

    const baseNow = 1_700_000_000_000;
    const running: PomodoroTimerState = {
      mode: "focus",
      focusMinutes: 25,
      breakMinutes: 5,
      status: "running",
      remainingSeconds: 1500,
      targetEndMs: baseNow + 90_500,
      subjectId: "general",
      completedPomodoros: 0,
    };
    assert.equal(computeRemainingSeconds(running, baseNow), 91);
    assert.equal(computeRemainingSeconds(running, baseNow + 100_000), 0);

    const paused: PomodoroTimerState = {
      ...running,
      status: "paused",
      remainingSeconds: 420,
      targetEndMs: null,
    };
    assert.equal(computeRemainingSeconds(paused, baseNow), 420);

    const idle: PomodoroTimerState = {
      ...running,
      status: "idle",
      remainingSeconds: 1500,
      targetEndMs: null,
    };
    assert.equal(computeRemainingSeconds(idle, baseNow), 1500);
  });

  it("aggregates 7-day focus excluding breaks and builds 12-week heatmap", () => {
    const nowLocal = new Date(2026, 5, 15, 15, 0, 0, 0).getTime();
    const todayKey = formatDateKey(nowLocal);
    const yesterdayMs = new Date(2026, 5, 14, 14, 0, 0, 0).getTime();
    const yesterdayKey = formatDateKey(yesterdayMs);
    const sixtyDaysAgoMs = new Date(2026, 3, 16, 12, 0, 0, 0).getTime();
    const sixtyDaysAgoKey = formatDateKey(sixtyDaysAgoMs);

    const sessions: FocusSession[] = [
      {
        id: "s1",
        subjectId: "artificial-intelligence",
        mode: "focus",
        durationMinutes: 50,
        completedAt: nowLocal,
        dateKey: todayKey,
      },
      {
        id: "s2",
        subjectId: "artificial-intelligence",
        mode: "short-break",
        durationMinutes: 10,
        completedAt: nowLocal,
        dateKey: todayKey,
      },
      {
        id: "s3",
        subjectId: "engineering-economics",
        mode: "long-break",
        durationMinutes: 15,
        completedAt: yesterdayMs,
        dateKey: yesterdayKey,
      },
      {
        id: "s4",
        subjectId: "engineering-economics",
        mode: "focus",
        durationMinutes: 25,
        completedAt: yesterdayMs,
        dateKey: yesterdayKey,
      },
    ];

    const buckets = aggregateLastNDaysFocus(sessions, 7, nowLocal);
    assert.equal(buckets.length, 7);
    assert.equal(buckets[6].dateKey, todayKey);
    assert.equal(buckets[6].focusMinutes, 50);
    assert.equal(buckets[6].sessionCount, 1);
    assert.equal(buckets[5].dateKey, yesterdayKey);
    assert.equal(buckets[5].focusMinutes, 25);
    assert.equal(buckets[5].sessionCount, 1);

    assert.deepEqual(getTodayFocusStats(sessions, nowLocal), {
      focusMinutes: 50,
      sessionCount: 1,
    });

    // Simulate activity_log capped at 50 entries on another day, while dailyActivityCounts
    // retains historical activity from 60 days ago!
    const activityLog: ActivityLog[] = [
      { type: "focus", name: "Pomodoro", timestamp: nowLocal },
    ];
    const flashcards: Flashcard[] = [
      {
        id: "c1",
        subjectId: "general",
        type: "qa",
        front: "Q",
        back: "A",
        tags: [],
        repetitions: 1,
        intervalDays: 1,
        easeFactor: 2.5,
        dueAt: nowLocal + HOUR_MS,
        lastReviewedAt: yesterdayMs,
        lapses: 0,
        createdAt: yesterdayMs,
        updatedAt: yesterdayMs,
      },
    ];

    const cells = buildConsistencyHeatmap({
      sessions,
      activityLog,
      flashcards,
      dailyActivityCounts: {
        [sixtyDaysAgoKey]: 6, // 6 * 15 = 90 => intensity 4
      },
      weeks: 12,
      nowMs: nowLocal,
    });

    assert.equal(cells.length, 84);
    const todayCell = cells.find((c) => c.dateKey === todayKey)!;
    // 50 + 1*15 = 65 => intensity 3
    assert.equal(todayCell.focusMinutes, 50);
    assert.equal(todayCell.activityCount, 1);
    assert.equal(todayCell.intensity, 3);

    const yesterdayCell = cells.find((c) => c.dateKey === yesterdayKey)!;
    // 25 + 1*15 = 40 => intensity 2
    assert.equal(yesterdayCell.focusMinutes, 25);
    assert.equal(yesterdayCell.activityCount, 1);
    assert.equal(yesterdayCell.intensity, 2);

    const historicalCell = cells.find((c) => c.dateKey === sixtyDaysAgoKey)!;
    assert.equal(historicalCell.activityCount, 6);
    assert.equal(historicalCell.intensity, 4);

    const emptyCell = cells[0];
    assert.equal(emptyCell.intensity, 0);
  });
});
