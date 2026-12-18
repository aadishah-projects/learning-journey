import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { searchWorkspace } from "../lib/search";
import type { Assignment, ChecklistItem, Flashcard, VaultNote } from "../lib/types";

describe("search.ts", () => {
  const assignments: Assignment[] = [
    {
      id: "a-1",
      title: "Minimax Alpha-Beta Lab",
      subjectId: "artificial-intelligence",
      kind: "lab",
      dueDate: "2026-06-20",
      estimatedHours: 3,
      status: "todo",
      priority: "high",
      createdAt: 1000,
      updatedAt: 1000,
    },
  ];

  const flashcards: Flashcard[] = [
    {
      id: "fc-1",
      subjectId: "deep-learning",
      type: "qa",
      front: "What is Scaled Dot-Product Attention?",
      back: "softmax(QK^T / sqrt(d_k)) V",
      tags: ["transformers", "attention"],
      repetitions: 1,
      intervalDays: 1,
      easeFactor: 2.5,
      dueAt: 2000,
      lapses: 0,
      createdAt: 1000,
      updatedAt: 1000,
    },
  ];

  const notes: VaultNote[] = [
    {
      id: "n-1",
      title: "Kendall Queueing Notation",
      subjectId: "simulation-modelling",
      tags: ["queuing", "markov"],
      content: "A/S/c/K/N/D notation for queueing systems.",
      createdAt: 1000,
      updatedAt: 1000,
    },
  ];

  const checklistItems: ChecklistItem[] = [
    {
      id: "cl-1",
      title: "Revise Attention Paper Chapter",
      description: "Read Section 3.2 and annotate scaled dot-product",
      kind: "read",
      completed: false,
      resourceUrl: "https://arxiv.org/abs/1706.03762",
      createdAt: 1000,
    },
    {
      id: "cl-2",
      title: "Submit Lab Report PDF",
      kind: "task",
      completed: true,
      createdAt: 2000,
    },
  ];

  it("returns static navigation routes when query is empty without /subjects", () => {
    const results = searchWorkspace("", { assignments, flashcards, notes, checklistItems }, 20);
    assert.ok(results.length >= 7);
    assert.ok(results.every((r) => r.type === "route"));
    assert.ok(results.some((r) => r.href === "/checklist" && r.title === "Study list"));
    assert.equal(
      results.some((r) => r.href.startsWith("/subjects")),
      false
    );
  });

  it("searches across routes (including /checklist), DL videos, assignments, flashcards, notes, and checklistItems", () => {
    // Route: Planner
    const routeHits = searchWorkspace("Planner & Pomodoro", {
      assignments,
      flashcards,
      notes,
      checklistItems,
    });
    assert.equal(routeHits[0].type, "route");
    assert.equal(routeHits[0].href, "/planner");

    // Route: Study list (/checklist)
    const checklistRouteHits = searchWorkspace("Study list", {
      assignments,
      flashcards,
      notes,
      checklistItems,
    });
    assert.equal(checklistRouteHits[0].type, "route");
    assert.equal(checklistRouteHits[0].href, "/checklist");

    // Checklist items (reading & task)
    const readingHits = searchWorkspace("Revise Attention Paper", {
      assignments,
      flashcards,
      notes,
      checklistItems,
    });
    assert.equal(readingHits[0].type, "checklist");
    assert.equal(readingHits[0].href, "/checklist");
    assert.equal(readingHits[0].badge, "Reading");

    const taskHits = searchWorkspace("Submit Lab Report PDF", {
      assignments,
      flashcards,
      notes,
      checklistItems,
    });
    assert.equal(taskHits[0].type, "checklist");
    assert.equal(taskHits[0].href, "/checklist");
    assert.equal(taskHits[0].badge, "Done");

    // Deep Learning video
    const videoHits = searchWorkspace("Bahdanau vs Luong", {
      assignments,
      flashcards,
      notes,
      checklistItems,
    });
    assert.ok(videoHits.some((r) => r.type === "video" && r.href === "/deep-learning"));

    // Assignment
    const assignmentHits = searchWorkspace("Minimax Alpha-Beta Lab", {
      assignments,
      flashcards,
      notes,
      checklistItems,
    });
    assert.equal(assignmentHits[0].type, "assignment");
    assert.equal(assignmentHits[0].href, "/planner");

    // Flashcard (by front)
    const flashcardHits = searchWorkspace("What is Scaled Dot-Product", {
      assignments,
      flashcards,
      notes,
      checklistItems,
    });
    assert.equal(flashcardHits[0].type, "flashcard");
    assert.equal(flashcardHits[0].href, "/review");

    // Note
    const noteHits = searchWorkspace("Kendall Queueing", {
      assignments,
      flashcards,
      notes,
      checklistItems,
    });
    assert.equal(noteHits[0].type, "note");
    assert.equal(noteHits[0].href, "/notes?note=n-1");
  });

  it("never returns /subjects hits or subject/topic result types", () => {
    const queries = [
      "",
      "subjects",
      "Engineering Economics",
      "Artificial Intelligence",
      "Miller-Rabin",
      "Software Engineering",
      "Analysis of Algorithms",
    ];

    for (const query of queries) {
      const hits = searchWorkspace(query, { assignments, flashcards, notes, checklistItems }, 50);
      assert.equal(
        hits.some((r) => r.href.startsWith("/subjects")),
        false,
        `Unexpected /subjects href for query ${JSON.stringify(query)}`
      );
      assert.equal(
        hits.some((r) => (r.type as string) === "subject" || (r.type as string) === "topic"),
        false,
        `Unexpected subject/topic result type for query ${JSON.stringify(query)}`
      );
    }
  });

  it("ranks exact/prefix title matches above substring/tag matches and respects limit", () => {
    const hits = searchWorkspace("transformers", { assignments, flashcards, notes }, 3);
    assert.ok(hits.length <= 3);
    assert.ok(hits.length >= 1);

    const exactVsSub = searchWorkspace("Notes Vault", {
      assignments,
      flashcards,
      notes: [
        ...notes,
        {
          id: "n-2",
          title: "Random Stuff",
          subjectId: "general",
          tags: ["notes"],
          content: "Mentions Notes Vault inside content",
          createdAt: 1000,
          updatedAt: 1000,
        },
      ],
    });
    assert.equal(exactVsSub[0].id, "route-notes");
  });

  it("includes /profile route and resolves custom user subject names in search", () => {
    const profileHits = searchWorkspace("Profile", {});
    assert.ok(profileHits.some((r) => r.href === "/profile" && r.type === "route"));

    const customHits = searchWorkspace("Distributed Systems", {
      subjects: [
        {
          id: "distributed-systems",
          name: "Distributed Systems",
          accentColor: "#7C6FFF",
        },
      ],
      notes: [
        {
          id: "n-dist",
          title: "Raft Consensus",
          subjectId: "distributed-systems",
          tags: [],
          content: "Leader election and log replication",
          createdAt: 1000,
          updatedAt: 1000,
        },
      ],
    });
    assert.equal(customHits[0]?.id, "note-n-dist");
    assert.ok(customHits[0]?.subtitle.includes("Distributed Systems"));
  });
});
