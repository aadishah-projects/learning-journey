"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ComponentType } from "react";
import { useRouter } from "next/navigation";
import {
  CalendarClock,
  CheckSquare,
  Compass,
  CornerDownLeft,
  FileText,
  Layers,
  Search,
  Video,
  X,
} from "lucide-react";
import { searchWorkspace } from "@/lib/search";
import {
  getAssignments,
  getChecklistItems,
  getFlashcards,
  getUserSubjects,
  getVaultNotes,
  KEYS,
} from "@/lib/storage";
import type {
  Assignment,
  ChecklistItem,
  Flashcard,
  SearchResult,
  SearchResultType,
  SubjectTrack,
  VaultNote,
} from "@/lib/types";

const RELEVANT_SEARCH_KEYS = new Set<string>([
  KEYS.PLANNER_ASSIGNMENTS,
  KEYS.SRS_FLASHCARDS,
  KEYS.VAULT_NOTES,
  KEYS.CHECKLIST,
  KEYS.USER_SUBJECTS,
]);

const TYPE_META: Record<
  SearchResultType,
  {
    label: string;
    Icon: ComponentType<{ size?: number; className?: string }>;
    toneClass: string;
  }
> = {
  route: { label: "Page", Icon: Compass, toneClass: "tone-violet" },
  video: { label: "Video", Icon: Video, toneClass: "tone-violet" },
  assignment: { label: "Task", Icon: CalendarClock, toneClass: "tone-amber" },
  flashcard: { label: "Card", Icon: Layers, toneClass: "tone-sky" },
  note: { label: "Note", Icon: FileText, toneClass: "tone-emerald" },
  checklist: { label: "Study list", Icon: CheckSquare, toneClass: "tone-sky" },
};

export function openCommandPalette(): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent("learning-open-command-palette"));
}

export default function CommandPalette() {
  const router = useRouter();
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [selectedIndex, setSelectedIndex] = useState(0);
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [flashcards, setFlashcards] = useState<Flashcard[]>([]);
  const [notes, setNotes] = useState<VaultNote[]>([]);
  const [checklistItems, setChecklistItems] = useState<ChecklistItem[]>([]);
  const [userSubjects, setUserSubjects] = useState<SubjectTrack[]>([]);

  const inputRef = useRef<HTMLInputElement | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const loadWorkspaceData = useCallback(() => {
    setAssignments(getAssignments());
    setFlashcards(getFlashcards());
    setNotes(getVaultNotes());
    setChecklistItems(getChecklistItems());
    setUserSubjects(getUserSubjects());
  }, []);

  const openPalette = useCallback(() => {
    loadWorkspaceData();
    setQuery("");
    setSelectedIndex(0);
    setIsOpen(true);
  }, [loadWorkspaceData]);

  const closePalette = useCallback(() => {
    setIsOpen(false);
  }, []);

  useEffect(() => {
    const handleGlobalKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setIsOpen((prev) => {
          if (prev) return false;
          loadWorkspaceData();
          setQuery("");
          setSelectedIndex(0);
          return true;
        });
      }
    };

    const handleOpenEvent = () => {
      openPalette();
    };

    window.addEventListener("keydown", handleGlobalKeyDown);
    window.addEventListener("learning-open-command-palette", handleOpenEvent);

    return () => {
      window.removeEventListener("keydown", handleGlobalKeyDown);
      window.removeEventListener("learning-open-command-palette", handleOpenEvent);
    };
  }, [loadWorkspaceData, openPalette]);

  useEffect(() => {
    if (!isOpen) return;

    const focusTimer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 0);

    const handleHydrated = () => {
      loadWorkspaceData();
    };

    const handleDataUpdated = (event: Event) => {
      const key = (event as CustomEvent<{ key?: string }>).detail?.key;
      if (!key || RELEVANT_SEARCH_KEYS.has(key)) {
        loadWorkspaceData();
      }
    };

    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        event.stopImmediatePropagation();
        closePalette();
      }
    };

    window.addEventListener("learning-storage-hydrated", handleHydrated);
    window.addEventListener("learning-data-updated", handleDataUpdated);
    window.addEventListener("keydown", handleEscape, true);

    return () => {
      window.clearTimeout(focusTimer);
      window.removeEventListener("learning-storage-hydrated", handleHydrated);
      window.removeEventListener("learning-data-updated", handleDataUpdated);
      window.removeEventListener("keydown", handleEscape, true);
    };
  }, [closePalette, isOpen, loadWorkspaceData]);

  const results = useMemo<SearchResult[]>(() => {
    if (!isOpen) return [];
    return searchWorkspace(
      query,
      { assignments, flashcards, notes, checklistItems, subjects: userSubjects },
      20
    );
  }, [assignments, checklistItems, flashcards, isOpen, notes, query, userSubjects]);

  const safeSelectedIndex =
    results.length > 0 ? Math.min(selectedIndex, results.length - 1) : 0;

  useEffect(() => {
    if (!isOpen || results.length === 0) return;
    const container = listRef.current;
    if (!container) return;
    const activeEl = container.querySelector<HTMLElement>(
      `[data-result-index="${safeSelectedIndex}"]`
    );
    activeEl?.scrollIntoView({ block: "nearest" });
  }, [isOpen, results.length, safeSelectedIndex]);

  const navigateToResult = useCallback(
    (result: SearchResult) => {
      closePalette();
      router.push(result.href);
    },
    [closePalette, router]
  );

  const handleInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (results.length > 0) {
        setSelectedIndex((prev) => (prev + 1) % results.length);
      }
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (results.length > 0) {
        setSelectedIndex((prev) => (prev - 1 + results.length) % results.length);
      }
      return;
    }

    if (event.key === "Enter") {
      if (results.length > 0) {
        event.preventDefault();
        const target = results[safeSelectedIndex];
        if (target) {
          navigateToResult(target);
        }
      }
      return;
    }

    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closePalette();
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      className="fixed inset-0 z-[80] flex items-start justify-center bg-black/75 px-4 pt-[10vh] backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          closePalette();
        }
      }}
    >
      <div className="surface-card w-full max-w-2xl overflow-hidden rounded-2xl shadow-2xl shadow-black/50">
        <div className="flex items-center gap-3 border-b border-[var(--lj-border)] px-4 py-3.5">
          <Search size={18} className="shrink-0 text-[#7C6FFF]" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setSelectedIndex(0);
            }}
            onKeyDown={handleInputKeyDown}
            placeholder="Jump to pages, videos, tasks, cards, or notes..."
            aria-label="Search workspace"
            className="w-full bg-transparent text-sm text-inherit outline-none placeholder:text-[var(--lj-text-muted)]"
          />
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setSelectedIndex(0);
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="rounded-md px-2 py-1 text-xs font-medium text-[var(--lj-text-secondary)] transition hover:bg-[#7C6FFF]/10"
            >
              Clear
            </button>
          )}
          <button
            type="button"
            onClick={closePalette}
            aria-label="Close command palette"
            className="surface-inset flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-[var(--lj-text-secondary)] transition hover:border-[#7C6FFF]/45"
          >
            <X size={15} />
          </button>
        </div>

        <div
          ref={listRef}
          role="listbox"
          aria-label="Search results"
          className="max-h-[58vh] overflow-y-auto p-2"
        >
          {results.length > 0 ? (
            <div className="space-y-1">
              {results.map((result, index) => {
                const isSelected = index === safeSelectedIndex;
                const meta = TYPE_META[result.type] ?? TYPE_META.route;
                const Icon = meta.Icon;

                return (
                  <button
                    key={result.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    data-result-index={index}
                    onMouseEnter={() => setSelectedIndex(index)}
                    onClick={() => navigateToResult(result)}
                    className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left transition ${
                      isSelected
                        ? "bg-[#7C6FFF]/15 text-inherit ring-1 ring-[#7C6FFF]/45"
                        : "text-inherit hover:bg-[#7C6FFF]/[0.06]"
                    }`}
                  >
                    <div
                      className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${meta.toneClass}`}
                    >
                      <Icon size={17} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-inherit">
                        {result.title}
                      </p>
                      <p className="truncate text-xs text-[var(--lj-text-secondary)]">
                        {result.subtitle}
                      </p>
                    </div>
                    <div className="flex shrink-0 items-center gap-2">
                      <span
                        className={`rounded-md border px-2 py-0.5 text-[11px] font-medium ${meta.toneClass}`}
                      >
                        {result.badge || meta.label}
                      </span>
                      {isSelected && (
                        <CornerDownLeft size={14} className="text-[#7C6FFF]" />
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="px-4 py-10 text-center">
              <p className="text-sm font-semibold text-inherit">
                No matching items
              </p>
              <p className="mt-1 text-xs text-[var(--lj-text-secondary)]">
                Try searching for a page, video, study item, assignment, flashcard, or note.
              </p>
            </div>
          )}
        </div>

        <div className="surface-inset flex flex-wrap items-center justify-between gap-2 border-x-0 border-b-0 px-4 py-2.5 text-[11px] text-[var(--lj-text-secondary)]">
          <div className="flex items-center gap-4">
            <span>↑↓ Navigate</span>
            <span>↵ Open</span>
            <span>Esc Close</span>
          </div>
          <span className="tabular-nums">
            {query.trim()
              ? `${results.length} result${results.length === 1 ? "" : "s"}`
              : "Quick navigation"}
          </span>
        </div>
      </div>
    </div>
  );
}
