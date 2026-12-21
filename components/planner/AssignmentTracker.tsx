"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Circle,
  Clock,
  Edit3,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  filterAssignments,
  getAssignmentUrgency,
  getPlannerSummary,
  sanitizeEstimatedHours,
  sortAssignments,
  type AssignmentUrgencyTier,
} from "@/lib/planner";
import {
  addActivityLog,
  getAssignments,
  KEYS,
  setAssignments,
  updateStreak,
} from "@/lib/storage";
import type {
  Assignment,
  AssignmentKind,
  AssignmentPriority,
  AssignmentStatus,
} from "@/lib/types";
import {
  useUserSubjects,
  withSelectedSubjectOption,
} from "@/lib/useUserSubjects";

interface AssignmentDraft {
  title: string;
  subjectId: string;
  kind: AssignmentKind;
  dueDate: string;
  estimatedHours: string;
  priority: AssignmentPriority;
  status: AssignmentStatus;
  notes: string;
}

const DEFAULT_DRAFT: AssignmentDraft = {
  title: "",
  subjectId: "general",
  kind: "assignment",
  dueDate: "",
  estimatedHours: "2",
  priority: "medium",
  status: "todo",
  notes: "",
};

const KIND_LABELS: Record<AssignmentKind, string> = {
  assignment: "Assignment",
  lab: "Lab",
  project: "Project",
  exam: "Exam",
};

const STATUS_LABELS: Record<AssignmentStatus, string> = {
  todo: "To do",
  "in-progress": "In progress",
  done: "Done",
};

const PRIORITY_STYLES: Record<AssignmentPriority, string> = {
  high: "tone-rose",
  medium: "tone-amber",
  low: "tone-neutral",
};

const URGENCY_STYLES: Record<AssignmentUrgencyTier, string> = {
  overdue: "tone-rose",
  "due-today": "tone-amber",
  "due-soon": "tone-sky",
  upcoming: "tone-neutral",
  completed: "tone-emerald",
};

function generateId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `asgn-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function AssignmentTracker({ initialSubjectFilter = "all" }: { initialSubjectFilter?: string }) {
  const { subjects, getTrack } = useUserSubjects();
  const [mounted, setMounted] = useState(false);
  const [nowMs, setNowMs] = useState<number>(0);
  const [items, setItems] = useState<Assignment[]>([]);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<AssignmentStatus | "all" | "active">("all");
  const [subjectFilter, setSubjectFilter] = useState<string>(initialSubjectFilter);
  const [kindFilter, setKindFilter] = useState<AssignmentKind | "all">("all");

  const [formOpen, setFormOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draft, setDraft] = useState<AssignmentDraft>(DEFAULT_DRAFT);

  const loadAssignments = useCallback(() => {
    setItems(getAssignments());
    setNowMs(Date.now());
  }, []);

  useEffect(() => {
    setMounted(true);
    loadAssignments();

    const interval = window.setInterval(() => {
      setNowMs(Date.now());
    }, 60_000);

    const handleHydrated = () => loadAssignments();
    const handleDataUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ key?: string }>).detail;
      if (detail?.key === KEYS.PLANNER_ASSIGNMENTS) {
        loadAssignments();
      }
    };

    window.addEventListener("learning-storage-hydrated", handleHydrated);
    window.addEventListener("learning-data-updated", handleDataUpdated);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("learning-storage-hydrated", handleHydrated);
      window.removeEventListener("learning-data-updated", handleDataUpdated);
    };
  }, [loadAssignments]);

  const summary = useMemo(
    () => (mounted ? getPlannerSummary(items, nowMs) : null),
    [items, mounted, nowMs]
  );

  const visibleAssignments = useMemo(() => {
    if (!mounted) return [];
    const filtered = filterAssignments(items, {
      status: statusFilter,
      subjectId: subjectFilter,
      kind: kindFilter,
      search,
    });
    return sortAssignments(filtered, nowMs);
  }, [items, kindFilter, mounted, nowMs, search, statusFilter, subjectFilter]);

  const openCreateForm = () => {
    setEditingId(null);
    setDraft({
      ...DEFAULT_DRAFT,
      subjectId: subjectFilter !== "all" ? subjectFilter : subjects[0]?.id || "general",
    });
    setFormOpen(true);
  };

  const openEditForm = (item: Assignment) => {
    setEditingId(item.id);
    setDraft({
      title: item.title,
      subjectId: item.subjectId,
      kind: item.kind,
      dueDate: item.dueDate,
      estimatedHours: String(item.estimatedHours),
      priority: item.priority,
      status: item.status,
      notes: item.notes ?? "",
    });
    setFormOpen(true);
  };

  const closeForm = () => {
    setFormOpen(false);
    setEditingId(null);
    setDraft(DEFAULT_DRAFT);
  };

  const logCompletion = (assignment: Assignment) => {
    const track = getTrack(assignment.subjectId);
    addActivityLog({
      type: "assignment",
      name: assignment.title,
      subject: track.name,
      timestamp: Date.now(),
    });
    updateStreak();
    window.showToast?.(`Completed: ${assignment.title}`, "OK");
  };

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const title = draft.title.trim();
    if (!title) {
      window.showToast?.("Please enter an assignment title", "ERR");
      return;
    }

    const parsedHours = Number.parseFloat(draft.estimatedHours);
    const estimatedHours = sanitizeEstimatedHours(parsedHours);
    const now = Date.now();
    const trimmedNotes = draft.notes.trim();

    if (editingId) {
      const previous = items.find((item) => item.id === editingId);
      const updatedList = items.map((item) => {
        if (item.id !== editingId) return item;
        const nextItem: Assignment = {
          ...item,
          title,
          subjectId: draft.subjectId,
          kind: draft.kind,
          dueDate: draft.dueDate.trim(),
          estimatedHours,
          priority: draft.priority,
          status: draft.status,
          updatedAt: now,
        };
        if (trimmedNotes) {
          nextItem.notes = trimmedNotes;
        } else {
          delete nextItem.notes;
        }
        return nextItem;
      });

      setItems(updatedList);
      setAssignments(updatedList);

      if (previous && previous.status !== "done" && draft.status === "done") {
        const completedItem = updatedList.find((item) => item.id === editingId);
        if (completedItem) logCompletion(completedItem);
      } else {
        window.showToast?.("Assignment updated", "OK");
      }
      closeForm();
      return;
    }

    const created: Assignment = {
      id: generateId(),
      title,
      subjectId: draft.subjectId,
      kind: draft.kind,
      dueDate: draft.dueDate.trim(),
      estimatedHours,
      status: draft.status,
      priority: draft.priority,
      ...(trimmedNotes ? { notes: trimmedNotes } : {}),
      createdAt: now,
      updatedAt: now,
    };

    const nextItems = [created, ...items];
    setItems(nextItems);
    setAssignments(nextItems);

    if (created.status === "done") {
      logCompletion(created);
    } else {
      window.showToast?.("Assignment added", "OK");
    }
    closeForm();
  };

  const handleStatusChange = (id: string, nextStatus: AssignmentStatus) => {
    const target = items.find((item) => item.id === id);
    if (!target || target.status === nextStatus) return;

    const now = Date.now();
    const nextItems = items.map((item) =>
      item.id === id ? { ...item, status: nextStatus, updatedAt: now } : item
    );
    setItems(nextItems);
    setAssignments(nextItems);

    if (target.status !== "done" && nextStatus === "done") {
      logCompletion({ ...target, status: "done", updatedAt: now });
    }
  };

  const handleToggleDone = (item: Assignment) => {
    const nextStatus: AssignmentStatus =
      item.status === "done" ? "todo" : "done";
    handleStatusChange(item.id, nextStatus);
  };

  const handleDelete = (item: Assignment) => {
    const nextItems = items.filter((entry) => entry.id !== item.id);
    setItems(nextItems);
    setAssignments(nextItems);
    if (editingId === item.id) {
      closeForm();
    }
    window.showToast?.("Assignment deleted", "OK");
  };

  if (!mounted || !summary) {
    return (
      <section className="surface-card rounded-2xl p-6">
        <div className="surface-inset h-8 w-56 animate-pulse rounded-lg" />
        <div className="mt-4 space-y-3">
          <div className="surface-inset h-16 animate-pulse rounded-xl" />
          <div className="surface-inset h-16 animate-pulse rounded-xl" />
        </div>
      </section>
    );
  }

  return (
    <section className="surface-card rounded-2xl p-5 sm:p-6">
      <div className="flex flex-col gap-4 border-b border-[var(--lj-border)] pb-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold">Assignments &amp; Deadlines</h2>
          <p className="mt-1 text-sm tabular-nums text-[var(--lj-text-secondary)]">
            {summary.active} active · {summary.urgentCount} urgent ·{" "}
            {summary.totalEstimatedHoursRemaining}h estimated remaining
          </p>
        </div>
        <button
          type="button"
          onClick={() => (formOpen ? closeForm() : openCreateForm())}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-[var(--lj-primary-deep)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#4939C3]"
        >
          {formOpen ? <X size={16} /> : <Plus size={16} />}
          {formOpen ? "Close form" : "New assignment"}
        </button>
      </div>

      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="surface-inset mt-5 rounded-xl p-4 sm:p-5"
        >
          <div className="mb-4 flex items-center justify-between">
            <h3 className="text-sm font-semibold">
              {editingId ? "Edit assignment" : "Add assignment"}
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-[var(--lj-text-secondary)]">
                Title *
              </label>
              <input
                type="text"
                required
                value={draft.title}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, title: e.target.value }))
                }
                placeholder="e.g., Implement A* Search Lab 3"
                className="surface-card w-full rounded-lg px-3 py-2 text-sm outline-none placeholder:text-[var(--lj-text-muted)] focus:border-[#7C6FFF]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--lj-text-secondary)]">
                Category
              </label>
              <select
                value={draft.subjectId}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, subjectId: e.target.value }))
                }
                className="surface-card w-full rounded-lg px-3 py-2 text-sm outline-none focus:border-[#7C6FFF]"
              >
                {withSelectedSubjectOption(subjects, draft.subjectId).map(
                  (track) => (
                    <option key={track.id} value={track.id}>
                      {track.name}
                    </option>
                  )
                )}
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--lj-text-secondary)]">
                Kind
              </label>
              <select
                value={draft.kind}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    kind: e.target.value as AssignmentKind,
                  }))
                }
                className="surface-card w-full rounded-lg px-3 py-2 text-sm outline-none focus:border-[#7C6FFF]"
              >
                <option value="assignment">Assignment</option>
                <option value="lab">Lab</option>
                <option value="project">Project</option>
                <option value="exam">Exam</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--lj-text-secondary)]">
                Due Date
              </label>
              <input
                type="date"
                value={draft.dueDate}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, dueDate: e.target.value }))
                }
                className="surface-card w-full rounded-lg px-3 py-2 text-sm tabular-nums outline-none focus:border-[#7C6FFF]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--lj-text-secondary)]">
                Estimated Hours
              </label>
              <input
                type="number"
                min={0}
                max={1000}
                step={0.5}
                value={draft.estimatedHours}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    estimatedHours: e.target.value,
                  }))
                }
                className="surface-card w-full rounded-lg px-3 py-2 text-sm tabular-nums outline-none focus:border-[#7C6FFF]"
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--lj-text-secondary)]">
                Priority
              </label>
              <select
                value={draft.priority}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    priority: e.target.value as AssignmentPriority,
                  }))
                }
                className="surface-card w-full rounded-lg px-3 py-2 text-sm outline-none focus:border-[#7C6FFF]"
              >
                <option value="high">High</option>
                <option value="medium">Medium</option>
                <option value="low">Low</option>
              </select>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-[var(--lj-text-secondary)]">
                Status
              </label>
              <select
                value={draft.status}
                onChange={(e) =>
                  setDraft((prev) => ({
                    ...prev,
                    status: e.target.value as AssignmentStatus,
                  }))
                }
                className="surface-card w-full rounded-lg px-3 py-2 text-sm outline-none focus:border-[#7C6FFF]"
              >
                <option value="todo">To do</option>
                <option value="in-progress">In progress</option>
                <option value="done">Done</option>
              </select>
            </div>

            <div className="sm:col-span-2">
              <label className="mb-1.5 block text-xs font-medium text-[var(--lj-text-secondary)]">
                Notes (optional)
              </label>
              <textarea
                rows={2}
                value={draft.notes}
                onChange={(e) =>
                  setDraft((prev) => ({ ...prev, notes: e.target.value }))
                }
                placeholder="Submission details, chapters, or rubric reminders..."
                className="surface-card w-full rounded-lg px-3 py-2 text-sm outline-none placeholder:text-[var(--lj-text-muted)] focus:border-[#7C6FFF]"
              />
            </div>
          </div>

          <div className="mt-4 flex justify-end gap-2">
            <button
              type="button"
              onClick={closeForm}
              className="surface-card rounded-lg px-4 py-2 text-sm font-medium transition hover:opacity-85"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[var(--lj-primary-deep)] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#4939C3]"
            >
              {editingId ? "Save changes" : "Add assignment"}
            </button>
          </div>
        </form>
      )}

      {/* Filter Toolbar */}
      <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="relative">
          <Search
            size={15}
            className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--lj-text-muted)]"
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search assignments..."
            aria-label="Search assignments"
            className="surface-inset w-full rounded-lg py-2 pl-9 pr-3 text-sm outline-none placeholder:text-[var(--lj-text-muted)] focus:border-[#7C6FFF]"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) =>
            setStatusFilter(
              e.target.value as AssignmentStatus | "all" | "active"
            )
          }
          aria-label="Filter by status"
          className="surface-inset rounded-lg px-3 py-2 text-sm outline-none focus:border-[#7C6FFF]"
        >
          <option value="all">All statuses</option>
          <option value="active">Active (Todo &amp; In progress)</option>
          <option value="todo">To do</option>
          <option value="in-progress">In progress</option>
          <option value="done">Done</option>
        </select>

        <select
          disabled={initialSubjectFilter !== "all"}
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          aria-label="Filter by category"
          className="surface-inset rounded-lg px-3 py-2 text-sm outline-none focus:border-[#7C6FFF]"
        >
          <option value="all">All categories</option>
          {withSelectedSubjectOption(subjects, subjectFilter).map((track) => (
            <option key={track.id} value={track.id}>
              {track.name}
            </option>
          ))}
        </select>

        <select
          value={kindFilter}
          onChange={(e) =>
            setKindFilter(e.target.value as AssignmentKind | "all")
          }
          aria-label="Filter by kind"
          className="surface-inset rounded-lg px-3 py-2 text-sm outline-none focus:border-[#7C6FFF]"
        >
          <option value="all">All types</option>
          <option value="assignment">Assignments</option>
          <option value="lab">Labs</option>
          <option value="project">Projects</option>
          <option value="exam">Exams</option>
        </select>
      </div>

      {/* Assignments List */}
      <div className="mt-5 space-y-2.5">
        {visibleAssignments.length === 0 ? (
          <div className="surface-inset rounded-xl border-dashed p-8 text-center">
            <p className="text-sm font-semibold">
              {items.length === 0
                ? "No assignments tracked yet"
                : "No matching assignments"}
            </p>
            <p className="mt-1 text-xs text-[var(--lj-text-secondary)]">
              {items.length === 0
                ? "Add an assignment, lab, project, or exam to track urgency and link focus sessions."
                : "Try clearing a filter or adjusting your search query."}
            </p>
          </div>
        ) : (
          visibleAssignments.map((item) => {
            const track = getTrack(item.subjectId);
            const urgency = getAssignmentUrgency(item, nowMs);
            const isDone = item.status === "done";

            return (
              <article
                key={item.id}
                className={`surface-inset rounded-xl p-4 transition ${
                  isDone
                    ? "border-[#3EE0A0]/40 opacity-85"
                    : urgency.tier === "overdue"
                      ? "border-[#FF7C7C]/45"
                      : ""
                }`}
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 flex-1 items-start gap-3">
                    <button
                      type="button"
                      onClick={() => handleToggleDone(item)}
                      aria-label={
                        isDone ? "Mark as incomplete" : "Mark as completed"
                      }
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border transition ${
                        isDone
                          ? "tone-emerald"
                          : "surface-card text-[var(--lj-text-muted)] hover:border-[#3EE0A0]/50"
                      }`}
                    >
                      {isDone ? <CheckCircle2 size={15} /> : <Circle size={15} />}
                    </button>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <h3
                          className={`text-sm font-semibold ${
                            isDone ? "text-[var(--lj-text-muted)] line-through" : ""
                          }`}
                        >
                          {item.title}
                        </h3>
                        <span
                          className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${URGENCY_STYLES[urgency.tier]}`}
                        >
                          {urgency.tier === "overdue" && (
                            <AlertTriangle size={11} />
                          )}
                          {urgency.label}
                        </span>
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-[var(--lj-text-secondary)]">
                        <span
                          className="surface-card inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-medium"
                          style={{
                            borderColor: `${track.accentColor}44`,
                          }}
                        >
                          <span
                            className="h-1.5 w-1.5 shrink-0 rounded-full"
                            style={{ backgroundColor: track.accentColor }}
                          />
                          {track.name}
                        </span>

                        <span className="tone-neutral rounded-md border px-2 py-0.5 text-[11px] font-medium">
                          {KIND_LABELS[item.kind]}
                        </span>

                        <span
                          className={`rounded-md border px-2 py-0.5 text-[11px] font-medium capitalize ${PRIORITY_STYLES[item.priority]}`}
                        >
                          {item.priority}
                        </span>

                        {item.dueDate && (
                          <span className="inline-flex items-center gap-1 text-[11px] tabular-nums text-[var(--lj-text-secondary)]">
                            <Calendar size={12} />
                            {item.dueDate}
                          </span>
                        )}

                        {item.estimatedHours > 0 && (
                          <span className="inline-flex items-center gap-1 text-[11px] tabular-nums text-[var(--lj-text-secondary)]">
                            <Clock size={12} />
                            {item.estimatedHours}h
                          </span>
                        )}
                      </div>

                      {item.notes && (
                        <p className="mt-2 text-xs leading-5 text-[var(--lj-text-secondary)]">
                          {item.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-2 self-end sm:self-start">
                    <select
                      value={item.status}
                      onChange={(e) =>
                        handleStatusChange(
                          item.id,
                          e.target.value as AssignmentStatus
                        )
                      }
                      aria-label={`Status for ${item.title}`}
                      className="surface-card rounded-lg px-2.5 py-1.5 text-xs font-medium outline-none focus:border-[#7C6FFF]"
                    >
                      {(Object.keys(STATUS_LABELS) as AssignmentStatus[]).map(
                        (statusKey) => (
                          <option key={statusKey} value={statusKey}>
                            {STATUS_LABELS[statusKey]}
                          </option>
                        )
                      )}
                    </select>

                    <button
                      type="button"
                      onClick={() => openEditForm(item)}
                      aria-label={`Edit ${item.title}`}
                      className="surface-card flex h-8 w-8 items-center justify-center rounded-lg text-[var(--lj-text-secondary)] transition hover:border-[#7C6FFF]/50"
                    >
                      <Edit3 size={14} />
                    </button>

                    <button
                      type="button"
                      onClick={() => handleDelete(item)}
                      aria-label={`Delete ${item.title}`}
                      className="surface-card flex h-8 w-8 items-center justify-center rounded-lg text-[var(--lj-text-secondary)] transition hover:border-[#FF7C7C]/60"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
