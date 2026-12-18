import { describe, it } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

const ROOT = fs.existsSync(path.join(process.cwd(), "app"))
  ? process.cwd()
  : path.resolve(__dirname, "..");

function readRepoFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), "utf8");
}

function listFilesRecursive(relDir: string): string[] {
  const start = path.join(ROOT, relDir);
  if (!fs.existsSync(start)) return [];
  const results: string[] = [];

  const walk = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const fullPath = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(fullPath);
      } else if (entry.isFile()) {
        results.push(fullPath);
      }
    }
  };

  walk(start);
  return results;
}

describe("reconciliation: R3 & R4 invariants", () => {
  it("keeps app/subjects absent and excludes /subjects links from navigation, search, dashboard, and feature pages", () => {
    assert.equal(
      fs.existsSync(path.join(ROOT, "app", "subjects")),
      false,
      "app/subjects directory must not exist"
    );

    const checkedFiles = [
      "components/Sidebar.tsx",
      "components/CommandPalette.tsx",
      "lib/search.ts",
      "app/page.tsx",
      "components/notes/NotesVault.tsx",
      ...listFilesRecursive("app/planner").map((p) => path.relative(ROOT, p)),
      ...listFilesRecursive("components/planner").map((p) => path.relative(ROOT, p)),
      ...listFilesRecursive("app/review").map((p) => path.relative(ROOT, p)),
      ...listFilesRecursive("components/review").map((p) => path.relative(ROOT, p)),
    ];

    assert.ok(checkedFiles.length >= 9);

    for (const relPath of checkedFiles) {
      const content = readRepoFile(relPath);
      assert.equal(
        /["'`]\/subjects(?:\/|["'`?#])/.test(content),
        false,
        `Found forbidden /subjects link or route in ${relPath}`
      );
    }
  });

  it("keeps lib/progress.ts and lib/badges.ts free of restored subject progress/badges", () => {
    const progressSrc = readRepoFile("lib/progress.ts");
    const badgesSrc = readRepoFile("lib/badges.ts");

    assert.equal(progressSrc.includes("calculateSubjectProgress"), false);
    assert.equal(progressSrc.includes("calculateTotalProgress"), false);

    for (const forbiddenBadge of ["subj_start", "scholar", "bachelor", "completionist"]) {
      assert.equal(
        badgesSrc.includes(forbiddenBadge),
        false,
        `lib/badges.ts should not contain subject badge ${forbiddenBadge}`
      );
    }
  });

  it("contains no unimplemented future features (.ics/calendar export, AI flashcard generation, knowledge graph)", () => {
    const sourceFiles = [
      ...listFilesRecursive("app"),
      ...listFilesRecursive("components"),
      ...listFilesRecursive("lib"),
    ].filter((filePath) => {
      if (!/\.(ts|tsx|css)$/.test(filePath)) return false;
      const rel = path.relative(ROOT, filePath).replace(/\\/g, "/");
      // lib/data/subjects.ts is untouched 14451bf syllabus text ("Semantic networks, frames and knowledge graph")
      return rel !== "lib/data/subjects.ts";
    });

    assert.ok(sourceFiles.length > 0);

    for (const filePath of sourceFiles) {
      const content = fs.readFileSync(filePath, "utf8");
      const rel = path.relative(ROOT, filePath);

      assert.equal(
        /\.ics\b|text\/calendar|BEGIN:VCALENDAR|exportCalendar/i.test(content),
        false,
        `Found forbidden calendar/.ics export reference in ${rel}`
      );
      assert.equal(
        /aiFlashcard|generateFlashcards|flashcard.*generat/i.test(content),
        false,
        `Found forbidden AI flashcard generation reference in ${rel}`
      );
      assert.equal(
        /knowledge\s*graph|KnowledgeGraph|force-graph|react-force-graph|d3-force|cytoscape/i.test(
          content
        ),
        false,
        `Found forbidden knowledge graph reference in ${rel}`
      );
    }
  });

  it("enforces opacity-only @keyframes page-arrive and dual-theme semantic classes in app/globals.css", () => {
    const css = readRepoFile("app/globals.css");

    const pageArriveMatch = css.match(/@keyframes\s+page-arrive\s*\{[\s\S]*?\n\}/);
    assert.ok(pageArriveMatch, "@keyframes page-arrive must exist in app/globals.css");
    assert.equal(
      /transform/i.test(pageArriveMatch[0]),
      false,
      "@keyframes page-arrive must not apply transform (opacity-only)"
    );
    assert.ok(
      /opacity\s*:\s*0/.test(pageArriveMatch[0]) &&
        /opacity\s*:\s*1/.test(pageArriveMatch[0]),
      "@keyframes page-arrive must animate opacity"
    );

    const requiredSelectors = [
      ".surface-card",
      ".surface-inset",
      ".tone-violet",
      ".tone-emerald",
      ".tone-amber",
      ".tone-sky",
      ".tone-rose",
      ".tone-neutral",
      ".md-code",
      ".md-wikilink",
      ".md-link",
    ];
    for (const selector of requiredSelectors) {
      assert.ok(
        css.includes(selector),
        `app/globals.css must define ${selector}`
      );
    }
  });

  it("enforces R4 layout, sidebar, deep-learning player, and command palette invariants", () => {
    const layoutSrc = readRepoFile("app/layout.tsx");
    assert.ok(
      layoutSrc.includes('data-theme="dark"'),
      'app/layout.tsx must default to data-theme="dark"'
    );

    const sidebarSrc = readRepoFile("components/Sidebar.tsx");
    assert.ok(sidebarSrc.includes('role="switch"'));
    assert.ok(sidebarSrc.includes("learning_journey_theme"));
    assert.ok(sidebarSrc.includes('href: "/checklist"'));
    assert.ok(
      sidebarSrc.includes('window.addEventListener("learning-storage-hydrated", refreshPlaylists)'),
      "Sidebar.tsx must refresh separatePage playlists on learning-storage-hydrated"
    );

    const dlSrc = readRepoFile("app/deep-learning/page.tsx");
    assert.ok(
      dlSrc.includes('params.get("play")') && dlSrc.includes('params.has("play")'),
      "app/deep-learning/page.tsx must preserve ?play= modal opening"
    );
    assert.ok(
      dlSrc.includes("{!done && ("),
      "app/deep-learning/page.tsx must hide progress bar & watch-time row on completed videos"
    );

    const paletteSrc = readRepoFile("components/CommandPalette.tsx");
    assert.ok(paletteSrc.includes("z-[80]"), "CommandPalette must use z-[80]");
    assert.ok(
      paletteSrc.includes("checklist:"),
      "CommandPalette TYPE_META must include checklist"
    );

    const typeMetaMatch = paletteSrc.match(/const\s+TYPE_META[\s\S]*?=\s*\{([\s\S]*?)\};/);
    assert.ok(typeMetaMatch, "TYPE_META must exist in CommandPalette.tsx");
    assert.equal(/\bsubject\s*:/.test(typeMetaMatch[1]), false);
    assert.equal(/\btopic\s*:/.test(typeMetaMatch[1]), false);

    const placeholderMatch = paletteSrc.match(/placeholder="([^"]*)"/);
    assert.ok(placeholderMatch);
    assert.equal(/subjects|topics/i.test(placeholderMatch[1]), false);

    const emptyHintMatch = paletteSrc.match(/Try searching for[^<]*/);
    assert.ok(emptyHintMatch);
    assert.equal(/subjects|topics/i.test(emptyHintMatch[0]), false);
  });

  it("guards Gate 2 dark-mode contrast regressions in PomodoroTimer and Dashboard", () => {
    const uiFiles = [
      ...listFilesRecursive("app"),
      ...listFilesRecursive("components"),
    ].filter((filePath) => /\.(ts|tsx)$/.test(filePath));

    assert.ok(uiFiles.length > 0);

    for (const filePath of uiFiles) {
      const content = fs.readFileSync(filePath, "utf8");
      const rel = path.relative(ROOT, filePath);
      const classTokens = content.match(/className=(?:"[^"]*"|\{`[^`]*`\})/g) ?? [];
      for (const token of classTokens) {
        const hasAmberBg = token.includes("bg-[#F5C775]");
        const hasRemappedDarkText = token.includes("text-[#24261F]");
        assert.equal(
          hasAmberBg && hasRemappedDarkText,
          false,
          `Found bg-[#F5C775] paired with remapped text-[#24261F] in ${rel}: ${token}`
        );
      }
    }

    const pomodoroSrc = readRepoFile("components/planner/PomodoroTimer.tsx");
    assert.equal(
      pomodoroSrc.includes("bg-[#F5C775]") && pomodoroSrc.includes("text-[#24261F]"),
      false,
      "PomodoroTimer.tsx must not pair bg-[#F5C775] with text-[#24261F]"
    );

    const dashboardSrc = readRepoFile("app/page.tsx");
    assert.equal(
      dashboardSrc.includes("divide-white/"),
      false,
      "app/page.tsx must not use unmapped divide-white/ in .dashboard"
    );
    assert.equal(
      dashboardSrc.includes("hover:text-white"),
      false,
      "app/page.tsx must not use unmapped hover:text-white in .dashboard"
    );
  });
});
