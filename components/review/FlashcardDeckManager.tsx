"use client";

import { useEffect, useMemo, useState } from "react";
import type { ComponentType } from "react";
import {
  CheckCircle2,
  Clock,
  Edit3,
  Layers,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";
import CreateFlashcardModal from "@/components/notes/CreateFlashcardModal";
import {
  formatIntervalLabel,
  getDeckStats,
  getDueCards,
  parseCloze,
} from "@/lib/srs";
import { setFlashcards } from "@/lib/storage";
import type { Flashcard } from "@/lib/types";
import { getSubjectChapterOptions } from "@/lib/subjectChapters";
import {
  useUserSubjects,
  withSelectedSubjectOption,
} from "@/lib/useUserSubjects";

export interface FlashcardDeckManagerProps {
  cards: Flashcard[];
  nowMs: number;
  subjectFilter: string;
  subjectFilterLocked?: boolean;
  onSubjectFilterChange: (subjectId: string) => void;
  onStartSession: (dueCards: Flashcard[]) => void;
  onCardsChange: (cards: Flashcard[]) => void;
}

function formatDueBadge(card: Flashcard, nowMs: number): {
  label: string;
  toneClass: string;
} {
  if (!Number.isFinite(card.dueAt) || card.dueAt <= nowMs) {
    return {
      label: card.lastReviewedAt === undefined ? "New · Due" : "Due now",
      toneClass: "tone-amber",
    };
  }
  const diffDays = Math.max(
    1,
    Math.ceil((card.dueAt - nowMs) / 86_400_000)
  );
  return {
    label: `In ${formatIntervalLabel(diffDays)}`,
    toneClass: "tone-emerald",
  };
}

export default function FlashcardDeckManager({
  cards,
  nowMs,
  subjectFilter,
  subjectFilterLocked = false,
  onSubjectFilterChange,
  onStartSession,
  onCardsChange,
}: FlashcardDeckManagerProps) {
  const { subjects, getTrack } = useUserSubjects();
  const [searchQuery, setSearchQuery] = useState("");
  const [dueOnly, setDueOnly] = useState(false);
  const [chapterFilter, setChapterFilter] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCard, setEditingCard] = useState<Flashcard | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const chapterOptions = subjectFilter === "all" ? [] : getSubjectChapterOptions(subjectFilter, subjects);

  useEffect(() => setChapterFilter(""), [subjectFilter]);

  const deckStats = useMemo(() => getDeckStats(cards, nowMs), [cards, nowMs]);

  const dueCardsForFilter = useMemo(() => getDueCards(cards, nowMs, subjectFilter)
    .filter((card) => !chapterFilter || (chapterFilter === "__none__" ? !card.chapterId : card.chapterId === chapterFilter)),
  [cards, chapterFilter, nowMs, subjectFilter]);

  const filteredCards = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    return cards
      .filter((card) => {
        if (subjectFilter !== "all" && card.subjectId !== subjectFilter) {
          return false;
        }
        if (chapterFilter && (chapterFilter === "__none__" ? card.chapterId : card.chapterId !== chapterFilter)) return false;
        if (dueOnly && Number.isFinite(card.dueAt) && card.dueAt > nowMs) {
          return false;
        }
        if (!query) return true;
        const trackName = getTrack(card.subjectId).name.toLowerCase();
        return (
          card.front.toLowerCase().includes(query) ||
          card.back.toLowerCase().includes(query) ||
          trackName.includes(query) ||
          card.tags.some((t) => t.toLowerCase().includes(query))
        );
      })
      .sort((a, b) => {
        const aDue = a.dueAt <= nowMs ? 0 : 1;
        const bDue = b.dueAt <= nowMs ? 0 : 1;
        if (aDue !== bDue) return aDue - bDue;
        return b.updatedAt - a.updatedAt;
      });
  }, [cards, chapterFilter, dueOnly, getTrack, nowMs, searchQuery, subjectFilter]);

  const handleOpenCreate = () => {
    setEditingCard(null);
    setModalOpen(true);
  };

  const handleOpenEdit = (card: Flashcard) => {
    setEditingCard(card);
    setModalOpen(true);
  };

  const handleDelete = (cardId: string) => {
    const next = cards.filter((c) => c.id !== cardId);
    setFlashcards(next);
    onCardsChange(next);
    setConfirmDeleteId(null);
    window.showToast?.("Flashcard deleted", "OK");
  };

  return (
    <div className="space-y-6">
      <section className="surface-card rounded-2xl p-6 sm:p-8">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 className="text-3xl font-bold leading-tight tracking-tight sm:text-4xl">
              Flashcards &amp; Spaced Repetition
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-[var(--lj-text-secondary)]">
              Review Q&amp;A and Cloze cards scheduled by SM-2 intervals. Rate
              your recall with 1–4 to tune review spacing.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleOpenCreate}
              className="surface-inset inline-flex items-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold transition hover:border-[#7C6FFF]/60"
            >
              <Plus size={17} />
              New Flashcard
            </button>
            <button
              type="button"
              disabled={dueCardsForFilter.length === 0}
              onClick={() => onStartSession(dueCardsForFilter)}
              className="inline-flex items-center gap-2 rounded-xl bg-[var(--lj-primary-deep)] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#4939C3] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Play size={16} />
              Start Review ({dueCardsForFilter.length} due)
            </button>
          </div>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricTile
          label="Due Today"
          value={deckStats.due}
          subtitle="ready for recall"
          Icon={Clock}
          toneClass="tone-amber"
        />
        <MetricTile
          label="Total"
          value={deckStats.total}
          subtitle="cards in deck"
          Icon={Layers}
          toneClass="tone-violet"
        />
        <MetricTile
          label="Learning"
          value={deckStats.learning + deckStats.newCount}
          subtitle={`${deckStats.newCount} new`}
          Icon={Sparkles}
          toneClass="tone-sky"
        />
        <MetricTile
          label="Mastered"
          value={deckStats.mastered}
          subtitle="7d+ interval"
          Icon={CheckCircle2}
          toneClass="tone-emerald"
        />
      </section>

      <section className="surface-card space-y-4 rounded-2xl p-5">
        <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
          <div className="relative flex-1">
            <Search
              size={16}
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--lj-text-muted)]"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(event) => setSearchQuery(event.target.value)}
              placeholder="Search cards by front, back, tag, or category..."
              className="surface-inset w-full rounded-xl py-2.5 pl-10 pr-4 text-sm outline-none transition placeholder:text-[var(--lj-text-muted)] focus:border-[#7C6FFF]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <select
              aria-label="Filter by category"
              disabled={subjectFilterLocked}
              value={subjectFilter}
              onChange={(event) => onSubjectFilterChange(event.target.value)}
              className="surface-inset rounded-xl px-3 py-2.5 text-sm outline-none transition focus:border-[#7C6FFF]"
            >
              <option value="all">All Categories</option>
              {withSelectedSubjectOption(subjects, subjectFilter).map(
                (track) => (
                  <option key={track.id} value={track.id}>
                    {track.name}
                  </option>
                )
              )}
            </select>

            {subjectFilter !== "all" && (
              <select aria-label="Filter flashcards by chapter" value={chapterFilter} onChange={(event) => setChapterFilter(event.target.value)} className="surface-inset max-w-56 rounded-xl px-3 py-2.5 text-sm outline-none focus:border-[#7C6FFF]">
                <option value="">All chapters</option>
                <option value="__none__">No chapter</option>
                {chapterOptions.map((chapter) => <option key={chapter.id} value={chapter.id}>{chapter.title}</option>)}
              </select>
            )}

            <button
              type="button"
              onClick={() => setDueOnly((prev) => !prev)}
              className={`rounded-xl border px-3.5 py-2.5 text-xs font-semibold transition ${
                dueOnly ? "tone-amber" : "surface-inset text-[var(--lj-text-secondary)]"
              }`}
            >
              {dueOnly ? "Due Only" : "All Cards"}
            </button>
          </div>
        </div>

        {filteredCards.length === 0 ? (
          <div className="surface-inset rounded-xl border-dashed p-10 text-center">
            <Layers size={32} className="mx-auto text-[#7C6FFF]" />
            <h2 className="mt-4 text-lg font-bold">
              {cards.length === 0
                ? "Your flashcard deck is empty"
                : "No matching flashcards"}
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm text-[var(--lj-text-secondary)]">
              {cards.length === 0
                ? "Create your first Q&A or Cloze card here, or turn any note highlight into a flashcard from the Notes Vault."
                : "Try clearing the search query or switching your category filter."}
            </p>
            {cards.length === 0 && (
              <button
                type="button"
                onClick={handleOpenCreate}
                className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[var(--lj-primary-deep)] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#4939C3]"
              >
                <Plus size={16} />
                Create First Card
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredCards.map((card) => {
              const track = getTrack(card.subjectId);
              const dueBadge = formatDueBadge(card, nowMs);
              const clozeInfo =
                card.type === "cloze" ? parseCloze(card.front) : null;

              return (
                <article
                  key={card.id}
                  className="surface-inset rounded-xl p-4 transition"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="min-w-0 flex-1 space-y-2">
                      <div className="flex flex-wrap items-center gap-2">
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
                        <span className="tone-neutral rounded-full border px-2 py-0.5 text-[11px] font-medium">
                          {card.type === "cloze" ? "Cloze" : "Q & A"}
                        </span>
                        {card.chapterId && <span className="tone-violet rounded-full border px-2 py-0.5 text-[11px] font-medium">{chapterOptions.find((chapter) => chapter.id === card.chapterId)?.title || "Chapter"}</span>}
                        <span
                          className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${dueBadge.toneClass}`}
                        >
                          {dueBadge.label}
                        </span>
                      </div>

                      <p className="text-sm font-semibold leading-6">
                        {clozeInfo ? clozeInfo.maskedText : card.front}
                      </p>

                      {(clozeInfo ? clozeInfo.revealedText : card.back) && (
                        <p className="line-clamp-2 text-xs leading-5 text-[var(--lj-text-secondary)]">
                          {clozeInfo
                            ? `Answer: ${clozeInfo.revealedText}${
                                card.back.trim() ? ` — ${card.back}` : ""
                              }`
                            : card.back}
                        </p>
                      )}

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        {card.tags.map((tag) => (
                          <span
                            key={tag}
                            className="tone-neutral rounded border px-1.5 py-0.5 text-[11px]"
                          >
                            #{tag}
                          </span>
                        ))}
                        <span className="text-[11px] tabular-nums text-[var(--lj-text-muted)]">
                          Reps {card.repetitions} · EF {card.easeFactor.toFixed(2)} ·
                          Lapses {card.lapses}
                        </span>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <button
                        type="button"
                        aria-label="Edit flashcard"
                        onClick={() => handleOpenEdit(card)}
                        className="surface-card inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition hover:border-[#7C6FFF]/60"
                      >
                        <Edit3 size={14} />
                        Edit
                      </button>

                      {confirmDeleteId === card.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleDelete(card.id)}
                            className="tone-rose h-9 rounded-lg border px-3 text-xs font-semibold transition"
                          >
                            Confirm
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="surface-card h-9 rounded-lg px-2.5 text-xs text-[var(--lj-text-secondary)]"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          aria-label="Delete flashcard"
                          onClick={() => setConfirmDeleteId(card.id)}
                          className="surface-card inline-flex h-9 w-9 items-center justify-center rounded-lg text-[var(--lj-text-secondary)] transition hover:border-[#FF7C7C]/50"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      <CreateFlashcardModal
        isOpen={modalOpen}
        onClose={() => {
          setModalOpen(false);
          setEditingCard(null);
        }}
        initialDraft={
          editingCard
            ? undefined
            : {
                subjectId: subjectFilter !== "all" ? subjectFilter : "general",
                ...(chapterFilter && chapterFilter !== "__none__" ? { chapterId: chapterFilter } : {}),
              }
        }
        editingCard={editingCard}
        lockSubject={subjectFilterLocked}
        onSaved={(saved) => {
          onCardsChange(
            editingCard
              ? cards.map((c) => (c.id === saved.id ? saved : c))
              : [saved, ...cards]
          );
        }}
      />
    </div>
  );
}

function MetricTile({
  label,
  value,
  subtitle,
  Icon,
  toneClass,
}: {
  label: string;
  value: number;
  subtitle: string;
  Icon: ComponentType<{ size?: number; className?: string }>;
  toneClass: string;
}) {
  return (
    <div className="surface-card rounded-2xl p-4">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-[var(--lj-text-secondary)]">{label}</p>
          <p className="mt-2 text-3xl font-bold tabular-nums">{value}</p>
          <p className="mt-1 text-xs text-[var(--lj-text-secondary)]">{subtitle}</p>
        </div>
        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border ${toneClass}`}
        >
          <Icon size={20} />
        </div>
      </div>
    </div>
  );
}
