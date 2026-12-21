"use client";

import { useEffect, useMemo, useState } from "react";
import { Layers, Sparkles, Tag, X } from "lucide-react";
import { createFlashcard, parseCloze } from "@/lib/srs";
import { getFlashcards, getUserSemester, setFlashcards, setUserSemester } from "@/lib/storage";
import type { Flashcard, FlashcardType } from "@/lib/types";
import { getSubjectChapterOptions } from "@/lib/subjectChapters";
import { sameSemester, SEMESTERS } from "@/lib/semesters";
import {
  useUserSubjects,
  withSelectedSubjectOption,
} from "@/lib/useUserSubjects";
import type { FlashcardDraft } from "@/lib/markdown";

export interface CreateFlashcardModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialDraft?: Partial<FlashcardDraft> & { subjectId?: string };
  lockSubject?: boolean;
  editingCard?: Flashcard | null;
  onCreated?: (card: Flashcard) => void;
  onSaved?: (card: Flashcard) => void;
}

function generateCardId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `fc-${crypto.randomUUID()}`;
  }
  return `fc-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export default function CreateFlashcardModal({
  isOpen,
  onClose,
  initialDraft,
  lockSubject = false,
  editingCard,
  onCreated,
  onSaved,
}: CreateFlashcardModalProps) {
  const { subjects } = useUserSubjects();
  const [subjectId, setSubjectId] = useState("general");
  const [semester, setSemester] = useState("7th semester");
  const [chapterUnit, setChapterUnit] = useState("");
  const [chapterId, setChapterId] = useState("");
  const [type, setType] = useState<FlashcardType>("qa");
  const [front, setFront] = useState("");
  const [back, setBack] = useState("");
  const [tagsInput, setTagsInput] = useState("");
  const [sourceNoteId, setSourceNoteId] = useState<string | undefined>(undefined);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!isOpen) return;
    if (editingCard) {
      setSemester(getUserSemester() || "7th semester");
      setSubjectId(editingCard.subjectId || "general");
      const editingChapters = getSubjectChapterOptions(editingCard.subjectId || "general", subjects);
      const editingChapter = editingChapters.find((chapter) => chapter.id === editingCard.chapterId);
      setChapterUnit(editingChapter?.unit || "");
      setChapterId(editingCard.chapterId || "");
      setType(editingCard.type);
      setFront(editingCard.front);
      setBack(editingCard.back);
      setTagsInput(editingCard.tags.join(", "));
      setSourceNoteId(editingCard.sourceNoteId);
      setError("");
      return;
    }

    const currentSemester = getUserSemester() || "7th semester";
    const semesterSubject = subjects.find((track) => track.id !== "general" && sameSemester(track.semester, currentSemester));
    const firstSubject = semesterSubject || subjects.find((track) => track.id !== "general");
    const nextSubjectId = initialDraft?.subjectId || firstSubject?.id || "general";
    setSemester(currentSemester);
    setSubjectId(nextSubjectId);
    const initialChapters = getSubjectChapterOptions(nextSubjectId, subjects);
    const initialChapter = initialChapters.find((chapter) => chapter.id === initialDraft?.chapterId);
    setChapterUnit(initialChapter?.unit || "");
    setChapterId(initialDraft?.chapterId || "");
    setType(initialDraft?.type ?? "qa");
    setFront(initialDraft?.front ?? "");
    setBack(initialDraft?.back ?? "");
    setTagsInput((initialDraft?.tags ?? []).join(", "));
    setSourceNoteId(initialDraft?.sourceNoteId);
    setError("");
  }, [editingCard, initialDraft, isOpen, subjects]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isOpen, onClose]);

  const parsedCloze = useMemo(() => parseCloze(front), [front]);
  const subjectOptions = useMemo(() => {
    const inSemester = subjects.filter((track) => track.id !== "general" && sameSemester(track.semester, semester));
    if (!inSemester.length) return subjects;
    const general = subjects.find((track) => track.id === "general");
    return general ? [general, ...inSemester] : inSemester;
  }, [semester, subjects]);

  if (!isOpen) return null;

  const isEditing = Boolean(editingCard);
  const chapterOptions = getSubjectChapterOptions(subjectId, subjects);
  const chapterUnits = Array.from(new Set(chapterOptions.map((chapter) => chapter.unit)));
  const topicsInUnit = chapterOptions.filter((chapter) => chapter.unit === chapterUnit);

  const changeSemester = (value: string) => {
    setSemester(value);
    setUserSemester(value);
    setChapterUnit("");
    setChapterId("");
    const nextSubject = subjects.find((track) => track.id !== "general" && sameSemester(track.semester, value));
    if (nextSubject) setSubjectId(nextSubject.id);
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const trimmedFront = front.trim();
    const trimmedBack = back.trim();

    if (!trimmedFront) {
      setError(
        type === "cloze"
          ? "Enter a Cloze statement containing {{answer}}."
          : "Enter a question or prompt for the front of the card."
      );
      return;
    }

    if (type === "cloze" && !parsedCloze.hasCloze) {
      setError(
        "Cloze cards require at least one valid {{answer}} or {{answer::hint}} token."
      );
      return;
    }

    if (type === "qa" && !trimmedBack) {
      setError("Enter an answer for the back of the card.");
      return;
    }

    const tags = Array.from(
      new Set(
        tagsInput
          .split(",")
          .map((t) => t.trim())
          .filter((t) => t.length > 0)
      )
    );

    const existing = getFlashcards();

    if (editingCard) {
      const updated: Flashcard = {
        ...editingCard,
        subjectId: subjectId || "general",
        chapterId: chapterId || undefined,
        type,
        front: trimmedFront,
        back: trimmedBack,
        tags,
        ...(sourceNoteId ? { sourceNoteId } : {}),
        updatedAt: Date.now(),
      };
      const next = existing.map((item) =>
        item.id === editingCard.id ? updated : item
      );
      setFlashcards(next);
      window.showToast?.("Flashcard updated", "OK");
      onSaved?.(updated);
      onClose();
      return;
    }

    const newCard = createFlashcard(
      {
        id: generateCardId(),
        subjectId: subjectId || "general",
        chapterId: chapterId || undefined,
        type,
        front: trimmedFront,
        back: trimmedBack,
        tags,
        sourceNoteId,
      },
      Date.now()
    );

    setFlashcards([newCard, ...existing]);
    window.showToast?.("Flashcard added to deck", "OK");
    onCreated?.(newCard);
    onSaved?.(newCard);
    onClose();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-flashcard-title"
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={(event) => {
        if (event.target === event.currentTarget) {
          onClose();
        }
      }}
    >
      <div className="surface-card max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl p-6 shadow-2xl shadow-black/40">
        <div className="flex items-start justify-between gap-4 border-b border-[var(--lj-border)] pb-4">
          <div className="flex items-center gap-3">
            <div className="tone-violet flex h-10 w-10 items-center justify-center rounded-xl border">
              <Layers size={19} />
            </div>
            <div>
              <h2 id="create-flashcard-title" className="text-lg font-bold">
                {isEditing ? "Edit Flashcard" : "Create Flashcard"}
              </h2>
              <p className="text-xs text-[var(--lj-text-secondary)]">
                {sourceNoteId
                  ? "Linked to your Notes Vault entry"
                  : "SM-2 spaced repetition card"}
              </p>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close modal"
            onClick={onClose}
            className="surface-inset flex h-8 w-8 items-center justify-center rounded-lg text-[var(--lj-text-secondary)] transition hover:opacity-80"
          >
            <X size={16} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
            <div>
              <label htmlFor="fc-semester" className="mb-1.5 block text-xs font-semibold text-[var(--lj-text-secondary)]">Semester</label>
              <select id="fc-semester" value={semester} onChange={(event) => changeSemester(event.target.value)} className="surface-inset w-full rounded-xl px-3 py-2.5 text-sm outline-none transition focus:border-[#7C6FFF]">
                {SEMESTERS.map((option) => <option key={option} value={option}>{option.replace(/^./, (letter) => letter.toUpperCase())}</option>)}
              </select>
            </div>
            <div>
              <label
                htmlFor="fc-subject"
                className="mb-1.5 block text-xs font-semibold text-[var(--lj-text-secondary)]"
              >
                Subject
              </label>
              <select
                id="fc-subject"
                disabled={lockSubject}
                value={subjectId}
                onChange={(event) => { setSubjectId(event.target.value); setChapterId(""); setChapterUnit(""); }}
                className="surface-inset w-full rounded-xl px-3 py-2.5 text-sm outline-none transition focus:border-[#7C6FFF]"
              >
                {withSelectedSubjectOption(subjectOptions, subjectId).map((track) => (
                  <option key={track.id} value={track.id}>
                    {track.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="mb-1.5 block text-xs font-semibold text-[var(--lj-text-secondary)]">
                Card Mode
              </span>
              <div className="surface-inset grid grid-cols-2 gap-2 rounded-xl p-1">
                <button
                  type="button"
                  onClick={() => {
                    setType("qa");
                    setError("");
                  }}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                    type === "qa"
                      ? "bg-[var(--lj-primary-deep)] text-white shadow-sm"
                      : "text-[var(--lj-text-secondary)] hover:opacity-80"
                  }`}
                >
                  Q &amp; A
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setType("cloze");
                    setError("");
                  }}
                  className={`rounded-lg px-3 py-2 text-xs font-semibold transition ${
                    type === "cloze"
                      ? "bg-[var(--lj-primary-deep)] text-white shadow-sm"
                      : "text-[var(--lj-text-secondary)] hover:opacity-80"
                  }`}
                >
                  Cloze {"{{...}}"}
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1.5 block text-xs font-semibold text-[var(--lj-text-secondary)]">Chapter (optional)</label>
            {chapterUnits.length ? <div className="grid gap-3 sm:grid-cols-2">
              <select aria-label="Choose syllabus unit" value={chapterUnit} onChange={(event) => { setChapterUnit(event.target.value); setChapterId(""); }} className="surface-inset w-full rounded-xl px-3 py-2.5 text-sm outline-none transition focus:border-[#7C6FFF]">
                <option value="">Choose a unit</option>
                {chapterUnits.map((unit) => <option key={unit} value={unit}>{unit}</option>)}
              </select>
              <select id="fc-chapter" aria-label="Choose chapter topic" value={chapterId} disabled={!chapterUnit} onChange={(event) => setChapterId(event.target.value)} className="surface-inset w-full rounded-xl px-3 py-2.5 text-sm outline-none transition focus:border-[#7C6FFF] disabled:cursor-not-allowed disabled:opacity-55">
                <option value="">{chapterUnit ? "Choose a topic" : "Choose a unit first"}</option>
                {topicsInUnit.map((chapter) => <option key={chapter.id} value={chapter.id}>{chapter.title}</option>)}
              </select>
            </div> : <p className="surface-inset rounded-xl px-3 py-3 text-xs leading-5 text-[var(--lj-text-muted)]">Add chapters in this subject portal to organize cards by topic.</p>}
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label
                htmlFor="fc-front"
                className="block text-xs font-semibold text-[var(--lj-text-secondary)]"
              >
                {type === "cloze" ? "Cloze Template" : "Front / Question"}
              </label>
              {type === "cloze" && (
                <span className="text-[11px] text-[var(--lj-text-secondary)]">
                  Use{" "}
                  <code className="md-code rounded px-1 py-0.5 font-mono">
                    {"{{answer}}"}
                  </code>{" "}
                  or{" "}
                  <code className="md-code rounded px-1 py-0.5 font-mono">
                    {"{{answer::hint}}"}
                  </code>
                </span>
              )}
            </div>
            <textarea
              id="fc-front"
              value={front}
              onChange={(event) => {
                setFront(event.target.value);
                if (error) setError("");
              }}
              rows={3}
              placeholder={
                type === "cloze"
                  ? "e.g., Backpropagation computes gradients using the {{chain rule::calculus}}."
                  : "e.g., What is the time complexity of Merge Sort in the worst case?"
              }
              className="surface-inset w-full resize-y rounded-xl p-3 text-sm leading-6 outline-none transition placeholder:text-[var(--lj-text-muted)] focus:border-[#7C6FFF]"
            />
          </div>

          {type === "cloze" && (
            <div className="surface-inset rounded-xl p-3.5">
              <div className="flex items-center justify-between gap-2">
                <span className="tone-violet inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-semibold">
                  <Sparkles size={12} />
                  Live Cloze Preview
                </span>
                <span
                  className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold tabular-nums ${
                    parsedCloze.hasCloze ? "tone-emerald" : "tone-amber"
                  }`}
                >
                  {parsedCloze.clozes.length}{" "}
                  {parsedCloze.clozes.length === 1 ? "blank" : "blanks"}
                </span>
              </div>
              <div className="mt-2.5 space-y-2 text-xs">
                <div className="surface-card rounded-lg p-2.5">
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--lj-text-secondary)]">
                    Masked Prompt
                  </p>
                  <p className="leading-5">
                    {parsedCloze.maskedText || "Type {{term}} above to preview..."}
                  </p>
                </div>
                <div className="surface-card rounded-lg p-2.5">
                  <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--lj-text-secondary)]">
                    Revealed Answer
                  </p>
                  <p className="leading-5 font-medium">
                    {parsedCloze.revealedText || "—"}
                  </p>
                </div>
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="fc-back"
              className="mb-1.5 block text-xs font-semibold text-[var(--lj-text-secondary)]"
            >
              {type === "cloze" ? "Extra Notes / Source (Optional)" : "Back / Answer"}
            </label>
            <textarea
              id="fc-back"
              value={back}
              onChange={(event) => {
                setBack(event.target.value);
                if (error) setError("");
              }}
              rows={type === "cloze" ? 2 : 3}
              placeholder={
                type === "cloze"
                  ? "Optional context, formula derivation, or reference..."
                  : "e.g., O(n log n) because it divides into halves and merges linearly at each level."
              }
              className="surface-inset w-full resize-y rounded-xl p-3 text-sm leading-6 outline-none transition placeholder:text-[var(--lj-text-muted)] focus:border-[#7C6FFF]"
            />
          </div>

          <div>
            <label
              htmlFor="fc-tags"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[var(--lj-text-secondary)]"
            >
              <Tag size={12} />
              Tags (comma separated)
            </label>
            <input
              id="fc-tags"
              type="text"
              value={tagsInput}
              onChange={(event) => setTagsInput(event.target.value)}
              placeholder="e.g., unit-3, algorithms, exam"
              className="surface-inset w-full rounded-xl px-3 py-2.5 text-sm outline-none transition placeholder:text-[var(--lj-text-muted)] focus:border-[#7C6FFF]"
            />
          </div>

          {error && (
            <div className="tone-rose rounded-xl border px-3.5 py-2.5 text-xs font-medium">
              {error}
            </div>
          )}

          <div className="flex flex-col-reverse gap-2.5 border-t border-[var(--lj-border)] pt-4 sm:flex-row sm:justify-end">
            <button
              type="button"
              onClick={onClose}
              className="surface-inset rounded-lg px-4 py-2.5 text-sm font-semibold transition hover:opacity-85"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-[var(--lj-primary-deep)] px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-[#4939C3]"
            >
              {isEditing ? "Save Changes" : "Save Flashcard"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
