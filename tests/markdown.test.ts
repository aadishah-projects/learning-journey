import { describe, it } from "node:test";
import assert from "node:assert/strict";
import {
  extractWikiLinks,
  formatNoteAsMarkdownFile,
  getBacklinks,
  noteExcerptToFlashcardDraft,
  parseInline,
  parseMarkdown,
  resolveWikiLink,
  sanitizeLinkUrl,
} from "../lib/markdown";
import type { VaultNote } from "../lib/types";

function makeNote(overrides: Partial<VaultNote> = {}): VaultNote {
  return {
    id: overrides.id ?? "note-1",
    title: overrides.title ?? "Backpropagation",
    subjectId: overrides.subjectId ?? "deep-learning",
    tags: overrides.tags ?? ["dl", "math"],
    content: overrides.content ?? "Chain rule gradient computation.",
    createdAt: overrides.createdAt ?? 1000,
    updatedAt: overrides.updatedAt ?? 1000,
    ...(overrides.pinned !== undefined ? { pinned: overrides.pinned } : {}),
  };
}

describe("markdown.ts", () => {
  it("parses headings, lists, task lists, code blocks, blockquotes, hr, and tables", () => {
    const md = [
      "# Main Heading",
      "",
      "> Quoted **idea**",
      "",
      "- Item one",
      "- [x] Done task",
      "- [ ] Open task",
      "",
      "1. First step",
      "2. Second step",
      "",
      "```ts",
      "const x = [[NotWikiLink]];",
      "```",
      "",
      "| Name | Score |",
      "| --- | --- |",
      "| A* | 100 |",
      "",
      "---",
      "",
      "Regular *italic* and **bold** paragraph.",
    ].join("\n");

    const blocks = parseMarkdown(md);
    assert.equal(blocks[0].type, "heading");
    if (blocks[0].type === "heading") {
      assert.equal(blocks[0].level, 1);
      assert.equal(blocks[0].text, "Main Heading");
    }

    assert.equal(blocks[1].type, "blockquote");
    assert.equal(blocks[2].type, "list");
    if (blocks[2].type === "list") {
      assert.equal(blocks[2].ordered, false);
      assert.equal(blocks[2].items.length, 3);
      assert.equal(blocks[2].items[1].checked, true);
      assert.equal(blocks[2].items[2].checked, false);
    }

    assert.equal(blocks[3].type, "list");
    if (blocks[3].type === "list") {
      assert.equal(blocks[3].ordered, true);
      assert.equal(blocks[3].items.length, 2);
    }

    assert.equal(blocks[4].type, "code");
    if (blocks[4].type === "code") {
      assert.equal(blocks[4].lang, "ts");
      assert.equal(blocks[4].code, "const x = [[NotWikiLink]];");
    }

    assert.equal(blocks[5].type, "table");
    if (blocks[5].type === "table") {
      assert.equal(blocks[5].headers.length, 2);
      assert.equal(blocks[5].rows.length, 1);
    }

    assert.equal(blocks[6].type, "hr");
    assert.equal(blocks[7].type, "paragraph");
  });

  it("enforces inline code precedence over wiki-links, links, bold, and italic", () => {
    const tokens = parseInline(
      "Use `[[InsideCode]]` and `**NotBold**` and `*NotItalic*` plus [[RealLink|Alias]] and **Bold**"
    );

    assert.deepEqual(
      tokens.map((t) => t.type),
      ["text", "code", "text", "code", "text", "code", "text", "wikilink", "text", "bold"]
    );

    const wiki = tokens.find((t) => t.type === "wikilink");
    assert.deepEqual(wiki, {
      type: "wikilink",
      target: "RealLink",
      alias: "Alias",
    });
  });

  it("sanitizes link URLs and blocks XSS, raw HTML interpretation, and image tags", () => {
    assert.equal(sanitizeLinkUrl("https://example.com/docs"), "https://example.com/docs");
    assert.equal(sanitizeLinkUrl("HTTP://example.com"), "HTTP://example.com");
    assert.equal(sanitizeLinkUrl("mailto:study@example.com"), "mailto:study@example.com");
    assert.equal(sanitizeLinkUrl("/notes?note=1"), "/notes?note=1");

    assert.equal(sanitizeLinkUrl("javascript:alert(1)"), null);
    assert.equal(sanitizeLinkUrl("JaVaScRiPt:alert(1)"), null);
    assert.equal(sanitizeLinkUrl("java\tscript:alert(1)"), null);
    assert.equal(sanitizeLinkUrl("java\u0000script:alert(1)"), null);
    assert.equal(sanitizeLinkUrl("data:text/html,<script>alert(1)</script>"), null);
    assert.equal(sanitizeLinkUrl("vbscript:msgbox(1)"), null);
    assert.equal(sanitizeLinkUrl("file:///etc/passwd"), null);
    assert.equal(sanitizeLinkUrl("http:evil.com"), null);
    assert.equal(sanitizeLinkUrl("//evil.com/payload"), null);
    assert.equal(sanitizeLinkUrl(""), null);

    // Unsafe links become plain text tokens, never link tokens
    const xssBlocks = parseMarkdown(
      '<script>alert(1)</script> <img src=x onerror=alert(1)> [bad](javascript:alert(1)) [data](data:text/html,hi) [schemeless](http:evil.com) [proto](//evil.com)'
    );
    assert.equal(xssBlocks.length, 1);
    assert.equal(xssBlocks[0].type, "paragraph");
    if (xssBlocks[0].type === "paragraph") {
      assert.equal(
        xssBlocks[0].tokens.some((t) => t.type === "link"),
        false
      );
      assert.ok(xssBlocks[0].text.includes("<script>alert(1)</script>"));
    }

    // Markdown images MUST NOT produce an image node; safe images become [Image: alt] link
    const imgTokens = parseInline(
      "![Diagram](https://example.com/diag.png) ![Evil](javascript:alert(1))"
    );
    assert.deepEqual(imgTokens, [
      { type: "link", label: "[Image: Diagram]", url: "https://example.com/diag.png" },
      { type: "text", text: " ![Evil](javascript:alert(1))" },
    ]);
  });

  it("extracts unique wiki-links ignoring code, resolves targets, and finds backlinks", () => {
    const content = [
      "See [[Gradient Descent]] and [[Gradient Descent|GD]] and [[MLP]].",
      "Inline `[[IgnoredInline]]`",
      "```",
      "[[IgnoredFence]]",
      "```",
    ].join("\n");

    assert.deepEqual(extractWikiLinks(content), ["Gradient Descent", "MLP"]);

    const gdNote = makeNote({ id: "gd", title: "Gradient Descent" });
    const mlpNote = makeNote({
      id: "mlp",
      title: "MLP",
      content: "Builds on [[Gradient Descent]] and [[Backpropagation]].",
    });
    const bpNote = makeNote({
      id: "bp",
      title: "Backpropagation",
      content: "Uses [[Gradient Descent]] and [[bp]] self-ref.",
    });

    const notes = [gdNote, mlpNote, bpNote];
    assert.equal(resolveWikiLink("gradient descent", notes)?.id, "gd");
    assert.equal(resolveWikiLink("bp", notes)?.id, "bp");
    assert.equal(resolveWikiLink("missing", notes), null);

    const backlinksToGd = getBacklinks(gdNote, notes);
    assert.deepEqual(
      backlinksToGd.map((n) => n.id),
      ["mlp", "bp"]
    );
    // Self-links must not be returned as backlinks
    assert.deepEqual(
      getBacklinks(bpNote, notes).map((n) => n.id),
      ["mlp"]
    );
  });

  it("creates flashcard drafts and exports markdown files", () => {
    const note = makeNote({
      id: "n-1",
      title: "A* Search Algorithm",
      subjectId: "artificial-intelligence",
      tags: ["search", "heuristics"],
      content: "f(n) = g(n) + h(n)\nAdmissible heuristic never overestimates.",
    });

    const qaDraft = noteExcerptToFlashcardDraft(note, "Admissible heuristic never overestimates.");
    assert.equal(qaDraft.type, "qa");
    assert.equal(qaDraft.subjectId, "artificial-intelligence");
    assert.equal(qaDraft.sourceNoteId, "n-1");
    assert.equal(qaDraft.back, "Admissible heuristic never overestimates.");

    const clozeDraft = noteExcerptToFlashcardDraft(
      note,
      "An {{admissible}} heuristic never overestimates."
    );
    assert.equal(clozeDraft.type, "cloze");
    assert.equal(clozeDraft.front, "An {{admissible}} heuristic never overestimates.");

    const exported = formatNoteAsMarkdownFile(note);
    assert.equal(exported.filename, "a-search-algorithm.md");
    assert.ok(exported.content.includes("# A* Search Algorithm"));
    assert.ok(exported.content.includes("#search #heuristics"));
    assert.ok(exported.content.includes("f(n) = g(n) + h(n)"));
  });
});
