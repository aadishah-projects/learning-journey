"use client";

import { BrandArt } from "@/components/BrandAssets";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  ArrowUpRight,
  BookMarked,
  Columns2,
  Download,
  Edit3,
  Eye,
  FileText,
  FolderInput,
  Layers,
  Link2,
  Pin,
  Plus,
  Search,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import CreateFlashcardModal from "@/components/notes/CreateFlashcardModal";
import MarkdownRenderer from "@/components/notes/MarkdownRenderer";
import { subjects } from "@/lib/data/subjects";
import {
  formatNoteAsMarkdownFile,
  getBacklinks,
  noteExcerptToFlashcardDraft,
  resolveWikiLink,
  type FlashcardDraft,
} from "@/lib/markdown";
import {
  addActivityLog,
  getSubjectNotes,
  getVaultNotes,
  KEYS,
  setVaultNotes,
  updateStreak,
} from "@/lib/storage";
import type { VaultNote } from "@/lib/types";
import { getSubjectChapterOptions } from "@/lib/subjectChapters";
import {
  useUserSubjects,
  withSelectedSubjectOption,
} from "@/lib/useUserSubjects";

type ViewMode = "split" | "edit" | "preview";

function generateNoteId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `note-${crypto.randomUUID()}`;
  }
  return `note-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function formatRelativeTime(timestamp: number, nowMs: number): string {
  if (!nowMs || !Number.isFinite(timestamp)) return "Just now";
  const diffSec = Math.max(0, Math.floor((nowMs - timestamp) / 1000));
  if (diffSec < 60) return "Just now";
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  return `${diffDay}d ago`;
}

export default function NotesVault() {
  const searchParams = useSearchParams();
  const { subjects: userSubjects, getTrack } = useUserSubjects();
  const [mounted, setMounted] = useState(false);
  const [notes, setNotes] = useState<VaultNote[]>([]);
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(0);

  const [searchQuery, setSearchQuery] = useState("");
  const [subjectFilter, setSubjectFilter] = useState("all");
  const [chapterFilter, setChapterFilter] = useState("");
  useEffect(() => {
    setSubjectFilter(searchParams.get("subject") || "all");
    setChapterFilter("");
  }, [searchParams]);
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [pinnedOnly, setPinnedOnly] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>("split");

  const [tagInput, setTagInput] = useState("");
  const [selectedText, setSelectedText] = useState("");
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [pendingWikiTarget, setPendingWikiTarget] = useState<string | null>(null);
  const [showImportPanel, setShowImportPanel] = useState(false);

  const [flashcardModalOpen, setFlashcardModalOpen] = useState(false);
  const [flashcardDraft, setFlashcardDraft] = useState<FlashcardDraft | undefined>(
    undefined
  );

  const [legacyQuickNotes, setLegacyQuickNotes] = useState<
    {
      subjectId: string;
      subjectName: string;
      accentColor: string;
      content: string;
    }[]
  >([]);

  const editorRef = useRef<HTMLTextAreaElement | null>(null);
  const isSelfWritingRef = useRef(false);

  const loadFromStorage = useCallback((preferredNoteId?: string | null) => {
    const loadedNotes = getVaultNotes();
    setNotes(loadedNotes);
    setNowMs(Date.now());

    const legacy = subjects
      .map((sub) => ({
        subjectId: sub.id,
        subjectName: sub.name,
        accentColor: sub.accentColor,
        content: getSubjectNotes(sub.id),
      }))
      .filter((item) => item.content.trim().length > 0);
    setLegacyQuickNotes(legacy);

    setActiveNoteId((currentId) => {
      if (
        preferredNoteId &&
        loadedNotes.some((note) => note.id === preferredNoteId)
      ) {
        return preferredNoteId;
      }
      if (currentId && loadedNotes.some((note) => note.id === currentId)) {
        return currentId;
      }
      if (loadedNotes.length > 0) {
        const sorted = [...loadedNotes].sort((a, b) => {
          if (Boolean(a.pinned) !== Boolean(b.pinned)) {
            return a.pinned ? -1 : 1;
          }
          return b.updatedAt - a.updatedAt;
        });
        return sorted[0].id;
      }
      return null;
    });
  }, []);

  useEffect(() => {
    setMounted(true);
    const params = new URLSearchParams(window.location.search);
    const initialNoteParam = params.get("note");
    loadFromStorage(initialNoteParam);

    const handlePopState = () => {
      const nextParams = new URLSearchParams(window.location.search);
      const nextNoteId = nextParams.get("note");
      if (nextNoteId) {
        setActiveNoteId(nextNoteId);
      }
    };

    const handleHydrated = () => {
      const nextParams = new URLSearchParams(window.location.search);
      loadFromStorage(nextParams.get("note"));
    };

    const handleDataUpdated = (event: Event) => {
      if (isSelfWritingRef.current) return;
      const detail = (event as CustomEvent<{ key?: string }>).detail;
      if (
        !detail?.key ||
        detail.key === KEYS.VAULT_NOTES ||
        (detail.key.startsWith("subject_") && detail.key.endsWith("_notes"))
      ) {
        loadFromStorage();
      }
    };

    window.addEventListener("popstate", handlePopState);
    window.addEventListener("learning-storage-hydrated", handleHydrated);
    window.addEventListener("learning-data-updated", handleDataUpdated);

    return () => {
      window.removeEventListener("popstate", handlePopState);
      window.removeEventListener("learning-storage-hydrated", handleHydrated);
      window.removeEventListener("learning-data-updated", handleDataUpdated);
    };
  }, [loadFromStorage]);

  const selectNote = useCallback((noteId: string | null) => {
    setActiveNoteId(noteId);
    setSelectedText("");
    setConfirmDeleteId(null);
    if (typeof window !== "undefined") {
      const url = new URL(window.location.href);
      if (noteId) {
        url.searchParams.set("note", noteId);
      } else {
        url.searchParams.delete("note");
      }
      window.history.replaceState(null, "", url.toString());
    }
  }, []);

  const persistNotes = useCallback((nextNotes: VaultNote[]) => {
    setNotes(nextNotes);
    setNowMs(Date.now());
    isSelfWritingRef.current = true;
    try {
      setVaultNotes(nextNotes);
    } finally {
      isSelfWritingRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (!pendingWikiTarget) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setPendingWikiTarget(null);
      }
    };
    window.addEventListener("keydown", handleEscape);
    return () => window.removeEventListener("keydown", handleEscape);
  }, [pendingWikiTarget]);

  const activeNote = useMemo(
    () => notes.find((note) => note.id === activeNoteId) ?? null,
    [activeNoteId, notes]
  );

  const allTags = useMemo(() => {
    const counts = new Map<string, number>();
    for (const note of notes) {
      for (const tag of note.tags) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([tag]) => tag);
  }, [notes]);

  const filteredNotes = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return [...notes]
      .filter((note) => {
        if (pinnedOnly && !note.pinned) return false;
        if (subjectFilter !== "all" && note.subjectId !== subjectFilter) {
          return false;
        }
        if (chapterFilter === "unassigned" && note.chapterId) return false;
        if (chapterFilter && chapterFilter !== "unassigned" && note.chapterId !== chapterFilter) return false;
        if (tagFilter && !note.tags.includes(tagFilter)) return false;
        if (!query) return true;
        const trackName = getTrack(note.subjectId).name.toLowerCase();
        return (
          note.title.toLowerCase().includes(query) ||
          note.content.toLowerCase().includes(query) ||
          trackName.includes(query) ||
          note.tags.some((tag) => tag.toLowerCase().includes(query))
        );
      })
      .sort((a, b) => {
        if (Boolean(a.pinned) !== Boolean(b.pinned)) {
          return a.pinned ? -1 : 1;
        }
        return b.updatedAt - a.updatedAt;
      });
  }, [chapterFilter, getTrack, notes, pinnedOnly, searchQuery, subjectFilter, tagFilter]);

  const backlinks = useMemo(() => {
    if (!activeNote) return [];
    return getBacklinks(activeNote, notes);
  }, [activeNote, notes]);

  const handleCreateNote = (
    customTitle?: string,
    customSubjectId?: string,
    customContent?: string
  ) => {
    const now = Date.now();
    const title = customTitle?.trim() || "Untitled Note";
    const subjectId =
      customSubjectId || (subjectFilter !== "all" ? subjectFilter : "general");
    const inheritedChapterId = activeNote?.subjectId === subjectId ? activeNote.chapterId : undefined;

    const newNote: VaultNote = {
      id: generateNoteId(),
      title,
      subjectId,
      ...(chapterFilter && chapterFilter !== "unassigned"
        ? { chapterId: chapterFilter }
        : inheritedChapterId ? { chapterId: inheritedChapterId } : {}),
      tags: [],
      content: customContent ?? "",
      pinned: false,
      createdAt: now,
      updatedAt: now,
    };

    const next = [newNote, ...notes];
    persistNotes(next);
    selectNote(newNote.id);
    if (viewMode === "preview") {
      setViewMode("split");
    }

    addActivityLog({
      type: "note",
      name: `Created note: ${title}`,
      subject: getTrack(subjectId).name,
      timestamp: now,
    });
    updateStreak();
    window.showToast?.(`Created "${title}"`, "OK");
  };

  const updateActiveNote = (updater: (note: VaultNote) => VaultNote) => {
    if (!activeNote) return;
    const now = Date.now();
    const next = notes.map((note) =>
      note.id === activeNote.id ? { ...updater(note), updatedAt: now } : note
    );
    persistNotes(next);
  };

  const handleAddTag = () => {
    if (!activeNote) return;
    const cleaned = tagInput
      .trim()
      .replace(/^#+/, "")
      .toLowerCase();
    if (!cleaned) return;
    if (!activeNote.tags.includes(cleaned)) {
      updateActiveNote((note) => ({
        ...note,
        tags: [...note.tags, cleaned],
      }));
    }
    setTagInput("");
  };

  const handleRemoveTag = (tagToRemove: string) => {
    if (!activeNote) return;
    updateActiveNote((note) => ({
      ...note,
      tags: note.tags.filter((t) => t !== tagToRemove),
    }));
  };

  const handleDeleteNote = (noteId: string) => {
    const remaining = notes.filter((note) => note.id !== noteId);
    persistNotes(remaining);
    setConfirmDeleteId(null);
    if (activeNoteId === noteId) {
      selectNote(remaining[0]?.id ?? null);
    }
    window.showToast?.("Note deleted", "OK");
  };

  const handleExportMarkdown = () => {
    if (!activeNote) return;
    const { filename, content } = formatNoteAsMarkdownFile(activeNote);
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    URL.revokeObjectURL(url);
    window.showToast?.(`Exported ${filename}`, "OK");
  };

  const handleCreateFlashcardFromNote = () => {
    if (!activeNote) return;
    const draft = noteExcerptToFlashcardDraft(activeNote, selectedText);
    setFlashcardDraft(draft);
    setFlashcardModalOpen(true);
  };

  const handleCaptureSelection = () => {
    const el = editorRef.current;
    if (!el) return;
    const start = el.selectionStart ?? 0;
    const end = el.selectionEnd ?? 0;
    if (end > start) {
      setSelectedText(el.value.slice(start, end));
    } else {
      setSelectedText("");
    }
  };

  const handleNavigateWikiLink = (target: string) => {
    const matched = resolveWikiLink(target, notes);
    if (matched) {
      selectNote(matched.id);
      window.showToast?.(`Opened [[${matched.title}]]`, "OK");
      return;
    }
    setPendingWikiTarget(target);
  };

  const handleImportLegacyQuickNote = (item: {
    subjectId: string;
    subjectName: string;
    content: string;
  }) => {
    const now = Date.now();
    const deterministicId = `subject-note-${item.subjectId}`;
    const existing = notes.find((note) => note.id === deterministicId);

    const importedNote: VaultNote = existing
      ? {
          ...existing,
          content: item.content,
          updatedAt: now,
        }
      : {
          id: deterministicId,
          title: `${item.subjectName} — Quick Study Notes`,
          subjectId: item.subjectId,
          tags: ["quick-note"],
          content: item.content,
          pinned: false,
          createdAt: now,
          updatedAt: now,
        };

    const next = existing
      ? notes.map((note) => (note.id === deterministicId ? importedNote : note))
      : [importedNote, ...notes];

    persistNotes(next);
    selectNote(importedNote.id);
    setShowImportPanel(false);

    addActivityLog({
      type: "note",
      name: `Imported quick note: ${item.subjectName}`,
      subject: item.subjectName,
      timestamp: now,
    });
    updateStreak();
    window.showToast?.(`Imported ${item.subjectName} quick note`, "OK");
  };

  if (!mounted) {
    return (
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="surface-card h-32 animate-pulse rounded-2xl" />
        <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
          <div className="surface-card h-[34rem] animate-pulse rounded-2xl" />
          <div className="surface-card h-[34rem] animate-pulse rounded-2xl" />
        </div>
      </div>
    );
  }

  const activeTrack = activeNote
    ? getTrack(activeNote.subjectId)
    : null;
  const activeSubjectOptions = activeNote
    ? withSelectedSubjectOption(userSubjects, activeNote.subjectId)
    : userSubjects;
  const filterSubjectOptions = withSelectedSubjectOption(
    userSubjects,
    subjectFilter
  );
  const filterChapterOptions = subjectFilter === "all"
    ? []
    : getSubjectChapterOptions(subjectFilter, userSubjects);
  const activeChapterOptions = activeNote
    ? getSubjectChapterOptions(activeNote.subjectId, userSubjects)
    : [];

  return (
    <div className="mx-auto max-w-7xl space-y-5">
      <section className="surface-card rounded-2xl p-5 sm:p-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
              Notes Vault
            </h1>
            <p className="mt-1.5 text-sm text-[var(--lj-text-secondary)]">
              Write structured Markdown notes, link ideas with{" "}
              <code className="md-code rounded border px-1.5 py-0.5 font-mono text-xs">
                [[Wiki-Links]]
              </code>
              , inspect backlinks, and turn excerpts into flashcards.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <BrandArt name="notes" className="hidden w-28 lg:block" />
            {legacyQuickNotes.length > 0 && (
              <button
                type="button"
                onClick={() => setShowImportPanel((prev) => !prev)}
                className="tone-amber inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold transition"
              >
                <FolderInput size={15} />
                Import Quick Notes ({legacyQuickNotes.length})
              </button>
            )}
            <button
              type="button"
              onClick={() => handleCreateNote()}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--lj-primary-deep)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#4939C3]"
            >
              <Plus size={16} />
              New Note
            </button>
          </div>
        </div>

        {showImportPanel && legacyQuickNotes.length > 0 && (
          <div className="surface-inset mt-4 rounded-xl border-[#F5C775]/45 p-4">
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold">
                  Saved Quick Notes Ready to Import
                </h2>
                <p className="text-xs text-[var(--lj-text-secondary)]">
                  Non-destructive import: copies saved quick notes into the Vault
                  without removing existing saved quick notes.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close import helper"
                onClick={() => setShowImportPanel(false)}
                className="rounded-lg p-1 text-[var(--lj-text-secondary)] transition hover:opacity-80"
              >
                <X size={16} />
              </button>
            </div>
            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {legacyQuickNotes.map((item) => {
                const alreadyExists = notes.some(
                  (n) => n.id === `subject-note-${item.subjectId}`
                );
                return (
                  <div
                    key={item.subjectId}
                    className="surface-card flex items-center justify-between gap-3 rounded-xl p-3"
                  >
                    <div className="min-w-0">
                      <p className="flex items-center gap-1.5 truncate text-xs font-semibold">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: item.accentColor }}
                        />
                        <span className="truncate">{item.subjectName}</span>
                      </p>
                      <p className="mt-0.5 text-[11px] tabular-nums text-[var(--lj-text-secondary)]">
                        {item.content.length} chars
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleImportLegacyQuickNote(item)}
                      className="tone-emerald shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold transition"
                    >
                      {alreadyExists ? "Re-import" : "Import"}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>

      <div className="grid gap-5 lg:grid-cols-[320px_minmax(0,1fr)]">
        {/* Sidebar note list */}
        <aside className="surface-card flex flex-col rounded-2xl p-4 lg:max-h-[78vh]">
          <div className="space-y-3">
            <div className="relative">
              <Search
                size={15}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[var(--lj-text-muted)]"
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search notes, tags..."
                className="surface-inset w-full rounded-xl py-2 pl-9 pr-3 text-sm outline-none transition placeholder:text-[var(--lj-text-muted)] focus:border-[#7C6FFF]"
              />
            </div>

            <div className="flex items-center gap-2">
              <select
                aria-label="Filter notes by category"
                disabled={Boolean(searchParams.get("subject"))}
                value={subjectFilter}
                onChange={(event) => setSubjectFilter(event.target.value)}
                className="surface-inset min-w-0 flex-1 rounded-xl px-2.5 py-2 text-xs outline-none transition focus:border-[#7C6FFF]"
              >
                <option value="all">All Categories</option>
                {filterSubjectOptions.map((track) => (
                  <option key={track.id} value={track.id}>
                    {track.name}
                  </option>
                ))}
              </select>

              {subjectFilter !== "all" && (
                <select
                  aria-label="Filter notes by chapter"
                  value={chapterFilter}
                  onChange={(event) => setChapterFilter(event.target.value)}
                  className="surface-inset min-w-0 flex-1 rounded-xl px-2.5 py-2 text-xs outline-none focus:border-[#7C6FFF]"
                >
                  <option value="">All chapters</option>
                  <option value="unassigned">No chapter</option>
                  {filterChapterOptions.map((chapter) => (
                    <option key={chapter.id} value={chapter.id}>{chapter.title}</option>
                  ))}
                </select>
              )}

              <button
                type="button"
                aria-label="Toggle pinned notes filter"
                onClick={() => setPinnedOnly((prev) => !prev)}
                className={`inline-flex items-center gap-1 rounded-xl border px-2.5 py-2 text-xs font-semibold transition ${
                  pinnedOnly ? "tone-amber" : "surface-inset text-[var(--lj-text-secondary)]"
                }`}
              >
                <Pin size={13} />
                Pinned
              </button>
            </div>

            {allTags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {allTags.slice(0, 12).map((tag) => {
                  const active = tagFilter === tag;
                  return (
                    <button
                      key={tag}
                      type="button"
                      onClick={() => setTagFilter(active ? null : tag)}
                      className={`rounded-md border px-2 py-0.5 text-[11px] font-medium transition ${
                        active ? "tone-violet" : "tone-neutral"
                      }`}
                    >
                      #{tag}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <div className="mt-4 flex-1 space-y-2 overflow-y-auto pr-1">
            {filteredNotes.length === 0 ? (
              <div className="surface-inset rounded-xl border-dashed p-6 text-center">
                <FileText size={26} className="mx-auto text-[#7C6FFF]" />
                <p className="mt-2 text-xs font-semibold">
                  {notes.length === 0
                    ? "No notes yet"
                    : "No notes match your filters"}
                </p>
                <p className="mt-1 text-[11px] text-[var(--lj-text-secondary)]">
                  {notes.length === 0
                    ? "Create a new Markdown note to start building your knowledge base."
                    : "Try clearing search or tag filters."}
                </p>
              </div>
            ) : (
              filteredNotes.map((note) => {
                const track = getTrack(note.subjectId);
                const selected = note.id === activeNote?.id;

                return (
                  <button
                    key={note.id}
                    type="button"
                    onClick={() => selectNote(note.id)}
                    className={`surface-inset w-full rounded-xl p-3 text-left transition ${
                      selected
                        ? "border-[#7C6FFF]/70 ring-1 ring-[#7C6FFF]/30"
                        : "hover:opacity-90"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="line-clamp-1 text-sm font-semibold">
                        {note.title || "Untitled Note"}
                      </p>
                      {note.pinned && (
                        <Pin
                          size={13}
                          className="mt-0.5 shrink-0 text-[#F5C775]"
                          aria-label="Pinned"
                        />
                      )}
                    </div>
                    <div className="mt-1.5 flex items-center justify-between gap-2 text-[11px]">
                      <span className="inline-flex min-w-0 items-center gap-1.5 font-medium text-[var(--lj-text-secondary)]">
                        <span
                          className="h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: track.accentColor }}
                        />
                        <span className="truncate">{track.name}</span>
                      </span>
                      <span className="shrink-0 tabular-nums text-[var(--lj-text-muted)]">
                        {formatRelativeTime(note.updatedAt, nowMs)}
                      </span>
                    </div>
                    {note.chapterId && <span className="tone-violet mt-2 inline-flex rounded border px-1.5 py-0.5 text-[10px]">{getSubjectChapterOptions(note.subjectId, userSubjects).find((chapter) => chapter.id === note.chapterId)?.title || "Chapter"}</span>}
                    {note.content.trim() && (
                      <p className="mt-1.5 line-clamp-2 text-xs leading-5 text-[var(--lj-text-secondary)]">
                        {note.content}
                      </p>
                    )}
                    {note.tags.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {note.tags.slice(0, 3).map((tag) => (
                          <span
                            key={tag}
                            className="tone-neutral rounded border px-1.5 py-0.5 text-[10px]"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Main Workspace */}
        <section className="min-w-0 space-y-4">
          {!activeNote ? (
            <div className="surface-card flex min-h-[32rem] flex-col items-center justify-center rounded-2xl p-8 text-center">
              <BookMarked size={40} className="text-[#7C6FFF]" />
              <h2 className="mt-4 text-2xl font-bold">Select or create a note</h2>
              <p className="mt-2 max-w-md text-sm leading-6 text-[var(--lj-text-secondary)]">
                Organize lecture summaries, formulas, and concept maps with
                Markdown and{" "}
                <code className="md-code rounded border px-1.5 py-0.5 font-mono text-xs">
                  [[Wiki-Links]]
                </code>
                .
              </p>
              <button
                type="button"
                onClick={() => handleCreateNote()}
                className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[var(--lj-primary-deep)] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#4939C3]"
              >
                <Plus size={16} />
                Create First Note
              </button>
            </div>
          ) : (
            <div className="surface-card space-y-4 rounded-2xl p-5">
              {/* Top metadata & actions bar */}
              <div className="flex flex-col gap-3 border-b border-[var(--lj-border)] pb-4">
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <input
                    type="text"
                    aria-label="Note title"
                    value={activeNote.title}
                    onChange={(event) =>
                      updateActiveNote((note) => ({
                        ...note,
                        title: event.target.value,
                      }))
                    }
                    placeholder="Note title..."
                    className="min-w-0 flex-1 rounded-xl border border-transparent bg-transparent px-2 py-1 text-2xl font-bold outline-none transition focus:border-black/15"
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    <div className="surface-inset inline-flex rounded-xl p-1">
                      <button
                        type="button"
                        onClick={() => setViewMode("edit")}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                          viewMode === "edit"
                            ? "bg-[var(--lj-primary-deep)] text-white"
                            : "text-[var(--lj-text-secondary)] hover:opacity-80"
                        }`}
                      >
                        <Edit3 size={13} />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode("split")}
                        className={`hidden items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition md:inline-flex ${
                          viewMode === "split"
                            ? "bg-[var(--lj-primary-deep)] text-white"
                            : "text-[var(--lj-text-secondary)] hover:opacity-80"
                        }`}
                      >
                        <Columns2 size={13} />
                        Split
                      </button>
                      <button
                        type="button"
                        onClick={() => setViewMode("preview")}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition ${
                          viewMode === "preview"
                            ? "bg-[var(--lj-primary-deep)] text-white"
                            : "text-[var(--lj-text-secondary)] hover:opacity-80"
                        }`}
                      >
                        <Eye size={13} />
                        Preview
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      aria-label="Note category"
                      disabled={Boolean(searchParams.get("subject"))}
                      value={activeNote.subjectId}
                      onChange={(event) =>
                        updateActiveNote((note) => ({
                          ...note,
                          subjectId: event.target.value,
                          chapterId: undefined,
                        }))
                      }
                      className="surface-inset rounded-lg px-2.5 py-1.5 text-xs font-semibold outline-none transition focus:border-[#7C6FFF]"
                      style={{
                        borderColor: activeTrack
                          ? `${activeTrack.accentColor}55`
                          : undefined,
                      }}
                    >
                      {activeSubjectOptions.map((track) => (
                        <option key={track.id} value={track.id}>
                          {track.name}
                        </option>
                      ))}
                    </select>

                    <select
                      aria-label="Note chapter"
                      value={activeNote.chapterId || ""}
                      onChange={(event) => updateActiveNote((note) => ({ ...note, chapterId: event.target.value || undefined }))}
                      className="surface-inset max-w-52 rounded-lg px-2.5 py-1.5 text-xs font-semibold outline-none transition focus:border-[#7C6FFF]"
                    >
                      <option value="">No chapter</option>
                      {activeChapterOptions.map((chapter) => (
                        <option key={chapter.id} value={chapter.id}>{chapter.title}</option>
                      ))}
                    </select>

                    <button
                      type="button"
                      onClick={() =>
                        updateActiveNote((note) => ({
                          ...note,
                          pinned: !note.pinned,
                        }))
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition ${
                        activeNote.pinned
                          ? "tone-amber"
                          : "surface-inset text-[var(--lj-text-secondary)]"
                      }`}
                    >
                      <Pin size={13} />
                      {activeNote.pinned ? "Pinned" : "Pin"}
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={handleCreateFlashcardFromNote}
                      className="tone-emerald inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition"
                    >
                      <Layers size={14} />
                      {selectedText.trim()
                        ? "Flashcard from Selection"
                        : "Create Flashcard"}
                    </button>

                    <button
                      type="button"
                      onClick={handleExportMarkdown}
                      className="surface-inset inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition hover:opacity-85"
                    >
                      <Download size={14} />
                      Export .md
                    </button>

                    {confirmDeleteId === activeNote.id ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleDeleteNote(activeNote.id)}
                          className="tone-rose rounded-lg border px-2.5 py-1.5 text-xs font-semibold"
                        >
                          Confirm Delete
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="surface-inset rounded-lg px-2 py-1.5 text-xs text-[var(--lj-text-secondary)]"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        aria-label="Delete note"
                        onClick={() => setConfirmDeleteId(activeNote.id)}
                        className="surface-inset inline-flex h-8 w-8 items-center justify-center rounded-lg text-[var(--lj-text-secondary)] transition hover:border-[#FF7C7C]/50"
                      >
                        <Trash2 size={14} />
                      </button>
                    )}
                  </div>
                </div>

                {/* Tags bar */}
                <div className="flex flex-wrap items-center gap-1.5 pt-1">
                  <Tag size={13} className="mr-1 text-[var(--lj-text-muted)]" />
                  {activeNote.tags.map((tag) => (
                    <span
                      key={tag}
                      className="tone-violet inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium"
                    >
                      #{tag}
                      <button
                        type="button"
                        aria-label={`Remove tag ${tag}`}
                        onClick={() => handleRemoveTag(tag)}
                        className="opacity-75 hover:opacity-100"
                      >
                        <X size={11} />
                      </button>
                    </span>
                  ))}
                  <input
                    type="text"
                    value={tagInput}
                    onChange={(event) => setTagInput(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === "Enter" || event.key === ",") {
                        event.preventDefault();
                        handleAddTag();
                      }
                    }}
                    onBlur={handleAddTag}
                    placeholder="+ Add tag"
                    className="surface-inset w-28 rounded-md px-2 py-0.5 text-[11px] outline-none transition placeholder:text-[var(--lj-text-muted)] focus:border-[#7C6FFF]"
                  />
                </div>
              </div>

              {/* Editor & Preview Grid */}
              <div
                className={`grid gap-4 ${
                  viewMode === "split" ? "md:grid-cols-2" : "grid-cols-1"
                }`}
              >
                {(viewMode === "edit" || viewMode === "split") && (
                  <div className="flex flex-col">
                    <div className="mb-1.5 flex items-center justify-between text-[11px] text-[var(--lj-text-secondary)]">
                      <span className="font-semibold uppercase tracking-wider">
                        Markdown Source
                      </span>
                      <span>
                        Supports{" "}
                        <code className="md-code rounded px-1 py-0.5 font-mono">
                          [[Note Title]]
                        </code>{" "}
                        &amp;{" "}
                        <code className="md-code rounded px-1 py-0.5 font-mono">
                          {"{{cloze}}"}
                        </code>
                      </span>
                    </div>
                    <textarea
                      key={activeNote.id}
                      ref={editorRef}
                      aria-label="Note markdown editor"
                      value={activeNote.content}
                      onChange={(event) =>
                        updateActiveNote((note) => ({
                          ...note,
                          content: event.target.value,
                        }))
                      }
                      onSelect={handleCaptureSelection}
                      onKeyUp={handleCaptureSelection}
                      onMouseUp={handleCaptureSelection}
                      placeholder="# Key Concepts&#10;&#10;Write your notes in Markdown. Link related notes using [[Other Note]]..."
                      className="surface-inset min-h-[24rem] w-full flex-1 resize-y rounded-xl p-4 font-mono text-xs leading-6 outline-none transition placeholder:text-[var(--lj-text-muted)] focus:border-[#7C6FFF]"
                    />
                  </div>
                )}

                {(viewMode === "preview" || viewMode === "split") && (
                  <div className="flex flex-col">
                    <div className="mb-1.5 flex items-center justify-between text-[11px] text-[var(--lj-text-secondary)]">
                      <span className="font-semibold uppercase tracking-wider">
                        Rendered Preview
                      </span>
                      <span>Live Markdown &amp; wiki-links</span>
                    </div>
                    <div className="surface-inset min-h-[24rem] flex-1 overflow-y-auto rounded-xl p-4">
                      <MarkdownRenderer
                        content={activeNote.content}
                        onNavigateWikiLink={handleNavigateWikiLink}
                      />
                    </div>
                  </div>
                )}
              </div>

              {/* Backlinks Panel */}
              <div className="surface-inset rounded-xl p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Link2 size={15} className="text-[#7C6FFF]" />
                    <h3 className="text-xs font-semibold uppercase tracking-wider">
                      Backlinks ({backlinks.length})
                    </h3>
                  </div>
                  <span className="text-xs text-[var(--lj-text-secondary)]">
                    Notes linking to &ldquo;{activeNote.title || "Untitled Note"}&rdquo;
                  </span>
                </div>

                {backlinks.length === 0 ? (
                  <p className="mt-2.5 text-xs text-[var(--lj-text-secondary)]">
                    No other notes reference{" "}
                    <code className="md-code rounded px-1 py-0.5 font-mono">
                      [[{activeNote.title || activeNote.id}]]
                    </code>{" "}
                    yet.
                  </p>
                ) : (
                  <div className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                    {backlinks.map((linkNote) => {
                      const linkTrack = getTrack(linkNote.subjectId);
                      return (
                        <button
                          key={linkNote.id}
                          type="button"
                          onClick={() => selectNote(linkNote.id)}
                          className="surface-card group flex items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left transition hover:border-[#7C6FFF]/60"
                        >
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold">
                              {linkNote.title}
                            </p>
                            <p className="mt-0.5 flex items-center gap-1.5 truncate text-[11px] text-[var(--lj-text-secondary)]">
                              <span
                                className="h-1.5 w-1.5 shrink-0 rounded-full"
                                style={{ backgroundColor: linkTrack.accentColor }}
                              />
                              <span className="truncate">{linkTrack.name}</span>
                            </p>
                          </div>
                          <ArrowUpRight
                            size={14}
                            className="shrink-0 text-[var(--lj-text-muted)] transition group-hover:translate-x-0.5"
                          />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Unresolved Wiki-Link Create Prompt Modal */}
      {pendingWikiTarget && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="wikilink-create-title"
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
          onClick={(event) => {
            if (event.target === event.currentTarget) {
              setPendingWikiTarget(null);
            }
          }}
        >
          <div className="surface-card w-full max-w-md rounded-2xl p-6 shadow-2xl shadow-black/40">
            <div className="flex items-center gap-3">
              <div className="tone-violet flex h-10 w-10 items-center justify-center rounded-xl border">
                <Link2 size={18} />
              </div>
              <div>
                <h2 id="wikilink-create-title" className="text-lg font-bold">
                  Create linked note?
                </h2>
                <p className="text-xs text-[var(--lj-text-secondary)]">
                  Unresolved wiki-link target
                </p>
              </div>
            </div>
            <p className="mt-4 text-sm leading-6 text-[var(--lj-text-secondary)]">
              No note titled{" "}
              <span className="md-wikilink inline-block rounded border px-1.5 py-0.5 text-xs font-semibold">
                [[{pendingWikiTarget}]]
              </span>{" "}
              exists yet. Would you like to create it now?
            </p>
            <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
              <button
                type="button"
                onClick={() => setPendingWikiTarget(null)}
                className="surface-inset rounded-lg px-4 py-2 text-sm font-semibold transition hover:opacity-85"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = pendingWikiTarget;
                  setPendingWikiTarget(null);
                  handleCreateNote(
                    target,
                    activeNote?.subjectId || "general",
                    `# ${target}\n\n`
                  );
                }}
                className="rounded-lg bg-[var(--lj-primary-deep)] px-4 py-2 text-sm font-semibold text-white transition hover:bg-[#4939C3]"
              >
                Create Note
              </button>
            </div>
          </div>
        </div>
      )}

      <CreateFlashcardModal
        isOpen={flashcardModalOpen}
        onClose={() => setFlashcardModalOpen(false)}
        initialDraft={flashcardDraft}
        lockSubject={Boolean(searchParams.get("subject"))}
      />
    </div>
  );
}
