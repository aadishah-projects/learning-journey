"use client";

import { Fragment, useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  CheckCircle2,
  Eye,
  EyeOff,
  Keyboard,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import {
  formatIntervalLabel,
  parseCloze,
  previewIntervals,
  scheduleCard,
} from "@/lib/srs";
import { addActivityLog, updateStreak } from "@/lib/storage";
import type { Flashcard, ReviewRating } from "@/lib/types";
import { useUserSubjects } from "@/lib/useUserSubjects";
import { getSubjectChapterOptions } from "@/lib/subjectChapters";

export interface ReviewSessionProps {
  initialQueue: Flashcard[];
  subjectFilter: string;
  onUpdateCard: (updated: Flashcard) => void;
  onExit: () => void;
}

const RATING_META: {
  rating: ReviewRating;
  keyHint: string;
  label: string;
  toneClass: string;
}[] = [
  {
    rating: 1,
    keyHint: "1",
    label: "Again",
    toneClass: "tone-rose hover:opacity-90",
  },
  {
    rating: 2,
    keyHint: "2",
    label: "Hard",
    toneClass: "tone-amber hover:opacity-90",
  },
  {
    rating: 3,
    keyHint: "3",
    label: "Good",
    toneClass: "tone-violet hover:opacity-90",
  },
  {
    rating: 4,
    keyHint: "4",
    label: "Easy",
    toneClass: "tone-emerald hover:opacity-90",
  },
];

function isEditableElement(el: EventTarget | Element | null): boolean {
  if (!el || !(el instanceof HTMLElement)) return false;
  const tag = el.tagName;
  if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return true;
  if (el.isContentEditable) return true;
  return Boolean(el.closest("[contenteditable='true']"));
}

function hasOpenModal(): boolean {
  if (typeof document === "undefined") return false;
  return Boolean(
    document.querySelector('[role="dialog"], [aria-modal="true"]')
  );
}

function renderMaskedCloze(maskedText: string): React.ReactNode {
  const parts = maskedText.split(/(\[\.\.\.(?:\s*\([^)]+\))?\])/g);
  return parts.map((part, idx) => {
    if (/^\[\.\.\.(?:\s*\([^)]+\))?\]$/.test(part)) {
      return (
        <span
          key={idx}
          className="tone-violet mx-0.5 inline-block rounded-md border px-2 py-0.5 text-sm font-semibold"
        >
          {part}
        </span>
      );
    }
    return <Fragment key={idx}>{part}</Fragment>;
  });
}

export default function ReviewSession({
  initialQueue,
  subjectFilter,
  onUpdateCard,
  onExit,
}: ReviewSessionProps) {
  const { getTrack, subjects } = useUserSubjects();
  const [queue, setQueue] = useState<Flashcard[]>(() => initialQueue);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  const [reviewedCount, setReviewedCount] = useState(0);
  const [requeuedIds, setRequeuedIds] = useState<Record<string, boolean>>({});
  const [ratingCounts, setRatingCounts] = useState<Record<ReviewRating, number>>({
    1: 0,
    2: 0,
    3: 0,
    4: 0,
  });
  const [nowMs, setNowMs] = useState(() => Date.now());

  const safeIndex =
    queue.length === 0 ? 0 : Math.min(currentIndex, queue.length - 1);
  const currentCard = queue[safeIndex] ?? null;

  const intervals = useMemo(() => {
    if (!currentCard) return null;
    return previewIntervals(currentCard, nowMs);
  }, [currentCard, nowMs]);

  const parsedCloze = useMemo(() => {
    if (!currentCard || currentCard.type !== "cloze") return null;
    return parseCloze(currentCard.front);
  }, [currentCard]);

  const handleRate = useCallback(
    (rating: ReviewRating) => {
      if (!currentCard) return;
      const actionNow = Date.now();
      const updated = scheduleCard(currentCard, rating, actionNow);
      const track = getTrack(currentCard.subjectId);

      onUpdateCard(updated);

      const previewText =
        currentCard.type === "cloze"
          ? parseCloze(currentCard.front).revealedText
          : currentCard.front;
      const shortLabel =
        previewText.length > 60
          ? `${previewText.slice(0, 57)}...`
          : previewText;

      addActivityLog({
        type: "flashcard",
        name: `Reviewed card: ${shortLabel}`,
        subject: track.name,
        timestamp: actionNow,
      });
      updateStreak();

      setReviewedCount((prev) => prev + 1);
      setRatingCounts((prev) => ({
        ...prev,
        [rating]: prev[rating] + 1,
      }));
      setNowMs(actionNow);
      setIsFlipped(false);

      if (rating === 1) {
        setRequeuedIds((prev) => ({ ...prev, [currentCard.id]: true }));
        setQueue((prevQueue) => {
          const withoutCurrent = prevQueue.filter(
            (_, idx) => idx !== safeIndex
          );
          const nextQueue = [...withoutCurrent, updated];
          setCurrentIndex(
            Math.min(safeIndex, Math.max(0, nextQueue.length - 1))
          );
          return nextQueue;
        });
      } else {
        setRequeuedIds((prev) => {
          if (!prev[currentCard.id]) return prev;
          const next = { ...prev };
          delete next[currentCard.id];
          return next;
        });
        setQueue((prevQueue) => {
          const nextQueue = prevQueue.filter((_, idx) => idx !== safeIndex);
          setCurrentIndex(
            Math.min(safeIndex, Math.max(0, nextQueue.length - 1))
          );
          return nextQueue;
        });
      }
    },
    [currentCard, getTrack, onUpdateCard, safeIndex]
  );

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) {
        return;
      }
      if (
        isEditableElement(event.target) ||
        isEditableElement(document.activeElement)
      ) {
        return;
      }
      if (hasOpenModal()) {
        return;
      }
      if (!currentCard) return;

      if (event.code === "Space" || event.key === " ") {
        event.preventDefault();
        setIsFlipped((prev) => !prev);
        return;
      }

      if (
        isFlipped &&
        (event.key === "1" ||
          event.key === "2" ||
          event.key === "3" ||
          event.key === "4")
      ) {
        event.preventDefault();
        handleRate(Number(event.key) as ReviewRating);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [currentCard, handleRate, isFlipped]);

  const filterTrackName =
    subjectFilter === "all"
      ? "All Categories"
      : getTrack(subjectFilter).name;

  if (!currentCard) {
    return (
      <div className="surface-card mx-auto max-w-2xl rounded-2xl border-[#3EE0A0]/40 p-8 text-center">
        <div className="tone-emerald mx-auto flex h-14 w-14 items-center justify-center rounded-2xl border">
          <CheckCircle2 size={28} />
        </div>
        <h2 className="mt-5 text-2xl font-bold">Session Complete</h2>
        <p className="mt-2 text-sm text-[var(--lj-text-secondary)]">
          You finished all due cards in{" "}
          <span className="font-semibold">{filterTrackName}</span>.
        </p>

        <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="surface-inset rounded-xl p-3">
            <p className="text-[11px] font-medium text-[var(--lj-text-secondary)]">Reviews</p>
            <p className="mt-1 text-xl font-bold tabular-nums">
              {reviewedCount}
            </p>
          </div>
          {RATING_META.map((item) => (
            <div key={item.rating} className="surface-inset rounded-xl p-3">
              <p className="text-[11px] font-medium text-[var(--lj-text-secondary)]">
                {item.label}
              </p>
              <p className="mt-1 text-xl font-bold tabular-nums">
                {ratingCounts[item.rating]}
              </p>
            </div>
          ))}
        </div>

        <button
          type="button"
          onClick={onExit}
          className="mt-7 inline-flex items-center gap-2 rounded-lg bg-[var(--lj-primary-deep)] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#4939C3]"
        >
          <ArrowLeft size={16} />
          Back to Deck Manager
        </button>
      </div>
    );
  }

  const track = getTrack(currentCard.subjectId);
  const chapterName = currentCard.chapterId
    ? getSubjectChapterOptions(currentCard.subjectId, subjects).find((chapter) => chapter.id === currentCard.chapterId)?.title
    : undefined;
  const isRequeued = Boolean(requeuedIds[currentCard.id]);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div className="surface-card flex flex-wrap items-center justify-between gap-3 rounded-2xl px-4 py-3">
        <button
          type="button"
          onClick={onExit}
          className="surface-inset inline-flex items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold transition hover:opacity-85"
        >
          <ArrowLeft size={15} />
          Exit Session
        </button>

        <div className="flex flex-wrap items-center gap-2.5 text-xs">
          <span className="tone-neutral rounded-full border px-3 py-1 font-medium">
            {filterTrackName}
          </span>
          <span className="tone-violet rounded-full border px-3 py-1 font-semibold tabular-nums">
            {queue.length} remaining
          </span>
          <span className="tone-emerald rounded-full border px-3 py-1 font-semibold tabular-nums">
            {reviewedCount} done
          </span>
        </div>
      </div>

      <div className="surface-card rounded-2xl p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--lj-border)] pb-4">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className="surface-inset inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium"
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
            <span className="tone-neutral rounded-full border px-2.5 py-1 text-[11px] font-medium">
              {currentCard.type === "cloze" ? "Cloze" : "Q & A"}
            </span>
            {chapterName && <span className="tone-violet rounded-full border px-2.5 py-1 text-[11px] font-medium">{chapterName}</span>}
            {isRequeued && (
              <span className="tone-amber inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold">
                <RotateCcw size={11} />
                Due in 10m
              </span>
            )}
          </div>

          <div className="text-xs tabular-nums text-[var(--lj-text-secondary)]">
            Reps {currentCard.repetitions} · Interval{" "}
            {currentCard.intervalDays > 0
              ? formatIntervalLabel(currentCard.intervalDays)
              : "New"}{" "}
            · EF {currentCard.easeFactor.toFixed(2)}
          </div>
        </div>

        <div className="grid py-8 [perspective:1100px]" aria-live="polite">
          <div
            aria-hidden={isFlipped}
            className="col-start-1 row-start-1 transition-transform duration-500 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none"
            style={{ transform: isFlipped ? "rotateY(-180deg)" : "rotateY(0deg)", backfaceVisibility: "hidden" }}
          >
            <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-[var(--lj-text-secondary)]">
              {currentCard.type === "cloze" ? "Cloze Prompt" : "Question"}
            </p>
            {currentCard.type === "cloze" && parsedCloze ? (
              <div className="text-lg font-medium leading-8 sm:text-xl">{renderMaskedCloze(parsedCloze.maskedText)}</div>
            ) : (
              <div className="whitespace-pre-wrap text-lg font-medium leading-8 sm:text-xl">{currentCard.front}</div>
            )}
          </div>
          <div
            aria-hidden={!isFlipped}
            className="col-start-1 row-start-1 transition-transform duration-500 ease-[cubic-bezier(.2,.8,.2,1)] motion-reduce:transition-none"
            style={{ transform: isFlipped ? "rotateY(0deg)" : "rotateY(180deg)", backfaceVisibility: "hidden" }}
          >
            <span className="tone-emerald mb-2 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold">
              <Sparkles size={12} /> {currentCard.type === "cloze" ? "Revealed" : "Answer"}
            </span>
            <div className="surface-inset mt-2 whitespace-pre-wrap rounded-xl p-4 text-base leading-7">
              {currentCard.type === "cloze" && parsedCloze ? parsedCloze.revealedText : currentCard.back}
            </div>
            {currentCard.type === "cloze" && currentCard.back.trim() && (
              <p className="mt-4 whitespace-pre-wrap text-sm leading-6 text-[var(--lj-text-secondary)]">{currentCard.back}</p>
            )}
          </div>
        </div>

        {currentCard.tags.length > 0 && (
          <div className="mb-5 flex flex-wrap gap-1.5">
            {currentCard.tags.map((tag) => (
              <span
                key={tag}
                className="tone-neutral rounded-md border px-2 py-0.5 text-[11px]"
              >
                #{tag}
              </span>
            ))}
          </div>
        )}

        <div className="border-t border-[var(--lj-border)] pt-5">
          {!isFlipped ? (
            <button
              type="button"
              onClick={() => setIsFlipped(true)}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-[var(--lj-primary-deep)] px-5 py-3.5 text-sm font-semibold text-white transition hover:bg-[#4939C3]"
            >
              <Eye size={18} />
              Show Answer
              <span className="ml-1 rounded border border-white/25 bg-black/20 px-1.5 py-0.5 text-[11px]">
                Space
              </span>
            </button>
          ) : (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-[var(--lj-text-secondary)]">
                  Rate Recall
                </span>
                <button
                  type="button"
                  onClick={() => setIsFlipped(false)}
                  className="inline-flex items-center gap-1.5 text-xs text-[var(--lj-text-secondary)] transition hover:opacity-80"
                >
                  <EyeOff size={13} />
                  Hide answer (Space)
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                {RATING_META.map((item) => (
                  <button
                    key={item.rating}
                    type="button"
                    onClick={() => handleRate(item.rating)}
                    className={`flex flex-col items-center justify-center gap-1 rounded-xl border px-3 py-3 transition ${item.toneClass}`}
                  >
                    <div className="flex items-center gap-1.5 text-sm font-bold">
                      <span className="rounded border border-current/30 px-1.5 py-0.5 text-[11px] tabular-nums">
                        {item.keyHint}
                      </span>
                      <span>{item.label}</span>
                    </div>
                    <span className="text-xs tabular-nums opacity-85">
                      {intervals ? intervals[item.rating] : ""}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="flex items-center justify-center gap-2 text-xs text-[var(--lj-text-secondary)]">
        <Keyboard size={14} />
        <span>
          Shortcuts: <code className="md-code rounded px-1 py-0.5 font-mono text-[11px]">Space</code> flip card ·{" "}
          <code className="md-code rounded px-1 py-0.5 font-mono text-[11px]">1–4</code> rate recall when revealed
        </span>
      </div>
    </div>
  );
}
