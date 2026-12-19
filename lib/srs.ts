import type { Flashcard, FlashcardType, ReviewRating } from "./types";

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

export interface ClozeItem {
  index: number;
  answer: string;
  hint?: string;
}

export interface ParsedCloze {
  hasCloze: boolean;
  clozes: ClozeItem[];
  maskedText: string;
  revealedText: string;
}

export interface DeckStats {
  total: number;
  due: number;
  newCount: number;
  learning: number;
  mastered: number;
}

export interface CreateFlashcardInput {
  id: string;
  subjectId: string;
  chapterId?: string;
  type?: FlashcardType;
  front: string;
  back: string;
  tags?: string[];
  sourceNoteId?: string;
}

const RATING_QUALITY: Record<ReviewRating, number> = {
  1: 1,
  2: 3,
  3: 4,
  4: 5,
};

export function createFlashcard(
  input: CreateFlashcardInput,
  nowMs: number = Date.now()
): Flashcard {
  const tags = (input.tags ?? [])
    .map((t) => t.trim())
    .filter((t) => t.length > 0);

  return {
    id: input.id,
    subjectId: input.subjectId || "general",
    ...(input.chapterId ? { chapterId: input.chapterId } : {}),
    type: input.type ?? "qa",
    front: input.front,
    back: input.back,
    tags: Array.from(new Set(tags)),
    ...(input.sourceNoteId ? { sourceNoteId: input.sourceNoteId } : {}),
    repetitions: 0,
    intervalDays: 0,
    easeFactor: 2.5,
    dueAt: nowMs,
    lapses: 0,
    createdAt: nowMs,
    updatedAt: nowMs,
  };
}

export function scheduleCard(
  card: Flashcard,
  rating: ReviewRating,
  nowMs: number = Date.now()
): Flashcard {
  const safeEF = Number.isFinite(card.easeFactor)
    ? Math.max(1.3, card.easeFactor)
    : 2.5;
  const safeReps = Number.isFinite(card.repetitions)
    ? Math.max(0, Math.floor(card.repetitions))
    : 0;
  const safeInterval = Number.isFinite(card.intervalDays)
    ? Math.max(0, card.intervalDays)
    : 0;
  const safeLapses = Number.isFinite(card.lapses)
    ? Math.max(0, Math.floor(card.lapses))
    : 0;

  const q = RATING_QUALITY[rating];
  const nextEF = Math.max(
    1.3,
    Math.round((safeEF + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))) * 100) /
      100
  );

  if (rating === 1) {
    return {
      ...card,
      repetitions: 0,
      intervalDays: 0,
      easeFactor: nextEF,
      lapses: safeLapses + 1,
      dueAt: nowMs + 10 * MINUTE_MS,
      lastReviewedAt: nowMs,
      updatedAt: nowMs,
    };
  }

  const nextReps = safeReps + 1;
  let nextIntervalDays: number;

  if (safeReps === 0) {
    nextIntervalDays = rating === 4 ? 4 : 1;
  } else if (safeReps === 1) {
    if (rating === 2) nextIntervalDays = 3;
    else if (rating === 3) nextIntervalDays = 6;
    else nextIntervalDays = 8;
  } else {
    const base = Math.round(safeInterval * nextEF);
    if (rating === 2) {
      nextIntervalDays = Math.max(
        safeInterval + 1,
        Math.round(safeInterval * 1.2)
      );
    } else if (rating === 3) {
      nextIntervalDays = Math.max(safeInterval + 1, base);
    } else {
      nextIntervalDays = Math.max(safeInterval + 2, Math.round(base * 1.3));
    }
  }

  return {
    ...card,
    repetitions: nextReps,
    intervalDays: nextIntervalDays,
    easeFactor: nextEF,
    lapses: safeLapses,
    dueAt: nowMs + nextIntervalDays * DAY_MS,
    lastReviewedAt: nowMs,
    updatedAt: nowMs,
  };
}

export function formatIntervalLabel(
  intervalDays: number,
  isAgain: boolean = false
): string {
  if (isAgain || intervalDays <= 0) {
    return "10m";
  }
  if (intervalDays < 30) {
    return `${intervalDays}d`;
  }
  if (intervalDays < 365) {
    const months = Math.max(1, Math.round(intervalDays / 30));
    return `${months}mo`;
  }
  const years = Math.round((intervalDays / 365) * 10) / 10;
  return `${years}y`;
}

export function previewIntervals(
  card: Flashcard,
  nowMs: number = Date.now()
): Record<ReviewRating, string> {
  return {
    1: formatIntervalLabel(scheduleCard(card, 1, nowMs).intervalDays, true),
    2: formatIntervalLabel(scheduleCard(card, 2, nowMs).intervalDays, false),
    3: formatIntervalLabel(scheduleCard(card, 3, nowMs).intervalDays, false),
    4: formatIntervalLabel(scheduleCard(card, 4, nowMs).intervalDays, false),
  };
}

export function parseCloze(template: string): ParsedCloze {
  const clozes: ClozeItem[] = [];
  let maskedText = "";
  let revealedText = "";
  let cursor = 0;

  while (cursor < template.length) {
    const openIdx = template.indexOf("{{", cursor);
    if (openIdx === -1) {
      const tail = template.slice(cursor);
      maskedText += tail;
      revealedText += tail;
      break;
    }

    if (openIdx > cursor) {
      const before = template.slice(cursor, openIdx);
      maskedText += before;
      revealedText += before;
    }

    const closeIdx = template.indexOf("}}", openIdx + 2);
    if (closeIdx === -1) {
      const rest = template.slice(openIdx);
      maskedText += rest;
      revealedText += rest;
      break;
    }

    const nestedOpenIdx = template.indexOf("{{", openIdx + 2);
    if (nestedOpenIdx !== -1 && nestedOpenIdx < closeIdx) {
      const literalPrefix = template.slice(openIdx, nestedOpenIdx);
      maskedText += literalPrefix;
      revealedText += literalPrefix;
      cursor = nestedOpenIdx;
      continue;
    }

    const rawInner = template.slice(openIdx + 2, closeIdx);
    const sepIdx = rawInner.indexOf("::");
    const rawAnswer = sepIdx === -1 ? rawInner : rawInner.slice(0, sepIdx);
    const rawHint = sepIdx === -1 ? undefined : rawInner.slice(sepIdx + 2);
    const answer = rawAnswer.trim();
    const hint = rawHint?.trim();

    if (answer.length === 0) {
      const literalToken = template.slice(openIdx, closeIdx + 2);
      maskedText += literalToken;
      revealedText += literalToken;
      cursor = closeIdx + 2;
      continue;
    }

    const index = clozes.length + 1;
    clozes.push({
      index,
      answer,
      ...(hint ? { hint } : {}),
    });

    maskedText += hint ? `[... (${hint})]` : "[...]";
    revealedText += answer;
    cursor = closeIdx + 2;
  }

  return {
    hasCloze: clozes.length > 0,
    clozes,
    maskedText,
    revealedText,
  };
}

export function getDueCards(
  cards: Flashcard[],
  nowMs: number = Date.now(),
  subjectId?: string
): Flashcard[] {
  return cards
    .filter((card) => {
      if (subjectId && subjectId !== "all" && card.subjectId !== subjectId) {
        return false;
      }
      if (!Number.isFinite(card.dueAt)) return true;
      return card.dueAt <= nowMs;
    })
    .sort((a, b) => {
      const aDue = Number.isFinite(a.dueAt) ? a.dueAt : 0;
      const bDue = Number.isFinite(b.dueAt) ? b.dueAt : 0;
      if (aDue !== bDue) return aDue - bDue;
      if (b.lapses !== a.lapses) return b.lapses - a.lapses;
      return a.createdAt - b.createdAt;
    });
}

export function getDeckStats(
  cards: Flashcard[],
  nowMs: number = Date.now()
): DeckStats {
  let due = 0;
  let newCount = 0;
  let learning = 0;
  let mastered = 0;

  for (const card of cards) {
    if (!Number.isFinite(card.dueAt) || card.dueAt <= nowMs) {
      due += 1;
    }
    if (card.repetitions === 0 && card.lastReviewedAt === undefined) {
      newCount += 1;
    } else if (card.repetitions >= 3 && card.intervalDays >= 7) {
      mastered += 1;
    } else {
      learning += 1;
    }
  }

  return {
    total: cards.length,
    due,
    newCount,
    learning,
    mastered,
  };
}
