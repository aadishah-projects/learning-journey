import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  createFlashcard,
  getDeckStats,
  getDueCards,
  parseCloze,
  previewIntervals,
  scheduleCard,
} from "../lib/srs";
import type { Flashcard } from "../lib/types";

const MINUTE_MS = 60_000;
const DAY_MS = 86_400_000;

describe("srs.ts", () => {
  it("schedules SM-2 intervals for new, learning, and mature cards", () => {
    const now = 1_700_000_000_000;
    const base = createFlashcard(
      {
        id: "card-1",
        subjectId: "artificial-intelligence",
        front: "What is A*?",
        back: "Informed search using f(n) = g(n) + h(n)",
        tags: ["search", "ai"],
      },
      now
    );

    // New card (reps = 0)
    const hardNew = scheduleCard(base, 2, now);
    assert.equal(hardNew.repetitions, 1);
    assert.equal(hardNew.intervalDays, 1);
    assert.equal(hardNew.dueAt, now + 1 * DAY_MS);

    const goodNew = scheduleCard(base, 3, now);
    assert.equal(goodNew.repetitions, 1);
    assert.equal(goodNew.intervalDays, 1);
    assert.equal(goodNew.easeFactor, 2.5);

    const easyNew = scheduleCard(base, 4, now);
    assert.equal(easyNew.repetitions, 1);
    assert.equal(easyNew.intervalDays, 4);
    assert.equal(easyNew.easeFactor, 2.6);

    // Learning card (reps = 1)
    const goodSecond = scheduleCard(goodNew, 3, now + DAY_MS);
    assert.equal(goodSecond.repetitions, 2);
    assert.equal(goodSecond.intervalDays, 6);

    const hardSecond = scheduleCard(goodNew, 2, now + DAY_MS);
    assert.equal(hardSecond.repetitions, 2);
    assert.equal(hardSecond.intervalDays, 3);

    const easySecond = scheduleCard(goodNew, 4, now + DAY_MS);
    assert.equal(easySecond.repetitions, 2);
    assert.equal(easySecond.intervalDays, 8);

    // Mature card (reps >= 2)
    const goodMature = scheduleCard(goodSecond, 3, now + 7 * DAY_MS);
    assert.equal(goodMature.repetitions, 3);
    assert.equal(goodMature.intervalDays, 15); // round(6 * 2.5) = 15

    const easyMature = scheduleCard(goodSecond, 4, now + 7 * DAY_MS);
    assert.equal(easyMature.repetitions, 3);
    assert.ok(easyMature.intervalDays >= 18);

    // Lapse (Again = 1)
    const lapsed = scheduleCard(goodMature, 1, now + 20 * DAY_MS);
    assert.equal(lapsed.repetitions, 0);
    assert.equal(lapsed.intervalDays, 0);
    assert.equal(lapsed.lapses, 1);
    assert.equal(lapsed.dueAt, now + 20 * DAY_MS + 10 * MINUTE_MS);
    assert.ok(lapsed.easeFactor >= 1.3);
  });

  it("sanitizes corrupted/NaN inputs and enforces easeFactor floor >= 1.3", () => {
    const now = 1_700_000_000_000;
    const corrupted: Flashcard = {
      id: "corrupt-1",
      subjectId: "general",
      type: "qa",
      front: "Q",
      back: "A",
      tags: [],
      repetitions: Number.NaN,
      intervalDays: -10,
      easeFactor: 0.4,
      dueAt: now,
      lapses: Number.POSITIVE_INFINITY,
      createdAt: now,
      updatedAt: now,
    };

    const next = scheduleCard(corrupted, 1, now);
    assert.equal(next.repetitions, 0);
    assert.equal(next.intervalDays, 0);
    assert.equal(next.lapses, 1);
    assert.ok(next.easeFactor >= 1.3);
    assert.ok(Number.isFinite(next.dueAt));

    const passed = scheduleCard(corrupted, 3, now);
    assert.equal(passed.repetitions, 1);
    assert.equal(passed.intervalDays, 1);
    assert.ok(passed.easeFactor >= 1.3);
  });

  it("generates human-readable interval previews", () => {
    const now = 1_700_000_000_000;
    const newCard = createFlashcard(
      { id: "c1", subjectId: "general", front: "Q", back: "A" },
      now
    );

    assert.deepEqual(previewIntervals(newCard, now), {
      1: "10m",
      2: "1d",
      3: "1d",
      4: "4d",
    });

    const matureCard: Flashcard = {
      ...newCard,
      repetitions: 4,
      intervalDays: 24,
      easeFactor: 2.5,
    };
    const previews = previewIntervals(matureCard, now);
    assert.equal(previews[1], "10m");
    assert.equal(previews[2], "29d");
    assert.equal(previews[3], "2mo");
    assert.equal(previews[4], "3mo");
  });

  it("parses valid Cloze tokens and leaves malformed/empty tokens literal", () => {
    const single = parseCloze("The {{mitochondria}} generates ATP.");
    assert.equal(single.hasCloze, true);
    assert.deepEqual(single.clozes, [{ index: 1, answer: "mitochondria" }]);
    assert.equal(single.maskedText, "The [...] generates ATP.");
    assert.equal(single.revealedText, "The mitochondria generates ATP.");

    const multiWithHint = parseCloze(
      "{{Backpropagation::training algorithm}} updates {{weights}} via chain rule."
    );
    assert.equal(multiWithHint.hasCloze, true);
    assert.deepEqual(multiWithHint.clozes, [
      { index: 1, answer: "Backpropagation", hint: "training algorithm" },
      { index: 2, answer: "weights" },
    ]);
    assert.equal(
      multiWithHint.maskedText,
      "[... (training algorithm)] updates [...] via chain rule."
    );
    assert.equal(
      multiWithHint.revealedText,
      "Backpropagation updates weights via chain rule."
    );

    const malformed = parseCloze(
      "Literal {{}} and {{   }} and {{::hint}} and unclosed {{open"
    );
    assert.equal(malformed.hasCloze, false);
    assert.deepEqual(malformed.clozes, []);
    assert.equal(
      malformed.maskedText,
      "Literal {{}} and {{   }} and {{::hint}} and unclosed {{open"
    );
    assert.equal(
      malformed.revealedText,
      "Literal {{}} and {{   }} and {{::hint}} and unclosed {{open"
    );

    const nestedOpen = parseCloze("Outer {{incomplete {{valid}} end");
    assert.equal(nestedOpen.hasCloze, true);
    assert.deepEqual(nestedOpen.clozes, [{ index: 1, answer: "valid" }]);
    assert.equal(nestedOpen.maskedText, "Outer {{incomplete [...] end");
    assert.equal(nestedOpen.revealedText, "Outer {{incomplete valid end");
  });

  it("selects due cards by subject and summarizes deck stats", () => {
    const now = 1_700_000_000_000;
    const cards: Flashcard[] = [
      {
        ...createFlashcard(
          { id: "c-due-ai", subjectId: "artificial-intelligence", front: "F1", back: "B1" },
          now - 5000
        ),
        dueAt: now - 1000,
      },
      {
        ...createFlashcard(
          { id: "c-due-econ", subjectId: "engineering-economics", front: "F2", back: "B2" },
          now - 4000
        ),
        dueAt: now - 2000,
        lastReviewedAt: now - 3000,
        repetitions: 1,
        intervalDays: 1,
      },
      {
        ...createFlashcard(
          { id: "c-mastered", subjectId: "artificial-intelligence", front: "F3", back: "B3" },
          now - 10000
        ),
        dueAt: now + 10 * DAY_MS,
        lastReviewedAt: now - DAY_MS,
        repetitions: 4,
        intervalDays: 15,
      },
    ];

    assert.deepEqual(
      getDueCards(cards, now).map((c) => c.id),
      ["c-due-econ", "c-due-ai"]
    );
    assert.deepEqual(
      getDueCards(cards, now, "artificial-intelligence").map((c) => c.id),
      ["c-due-ai"]
    );
    assert.deepEqual(getDeckStats(cards, now), {
      total: 3,
      due: 2,
      newCount: 1,
      learning: 1,
      mastered: 1,
    });
  });
});
