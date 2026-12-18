import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { parseInline, parseMarkdown } from "../lib/markdown";

describe("challenger_regression: markdown parser hangs & ReDoS", () => {
  it("terminates cleanly on fenced code lines containing info-string spaces or extra backticks", () => {
    const inputs = [
      '```ts title="demo"\nconst x = 1;\n```',
      "````markdown\n# Heading\n````",
      "```python # comment",
    ];

    for (const md of inputs) {
      const script = [
        "const { createJiti } = require('jiti');",
        "const j = createJiti(process.cwd() + '/index.ts');",
        "const { parseMarkdown } = j('./lib/markdown.ts');",
        "const blocks = parseMarkdown(process.env.MD_INPUT || '');",
        "process.stdout.write(JSON.stringify({ count: blocks.length }));",
      ].join(" ");

      const res = spawnSync(process.execPath, ["-e", script], {
        cwd: process.cwd(),
        env: { ...process.env, MD_INPUT: md },
        encoding: "utf8",
        timeout: 1500,
      });

      assert.equal(
        res.error,
        undefined,
        `parseMarkdown hung/timed out on ${JSON.stringify(md)}: ${res.error?.message ?? ""}`
      );
      assert.equal(
        res.status,
        0,
        `parseMarkdown exited with status ${res.status} on ${JSON.stringify(md)}: ${res.stderr}`
      );
      const parsed = JSON.parse(res.stdout) as { count: number };
      assert.ok(parsed.count >= 1);
    }
  });

  it("avoids catastrophic backtracking (ReDoS) on unclosed parentheses in links and images", () => {
    const linkPayload = `[a](${"a".repeat(23)}(`;
    const imagePayload = `![a](${"a".repeat(23)}(`;

    const t0 = performance.now();
    const linkTokens = parseInline(linkPayload);
    const linkMs = performance.now() - t0;

    assert.ok(linkTokens.length >= 1);
    assert.ok(
      linkMs < 50,
      `parseInline took ${linkMs.toFixed(1)}ms on unclosed link parens (ReDoS)`
    );

    const t1 = performance.now();
    const imageTokens = parseInline(imagePayload);
    const imageMs = performance.now() - t1;

    assert.ok(imageTokens.length >= 1);
    assert.ok(
      imageMs < 50,
      `parseInline took ${imageMs.toFixed(1)}ms on unclosed image parens (ReDoS)`
    );
  });

  it("avoids quadratic O(N^2) slowdown on repeated unclosed link/image openers before a closing paren", () => {
    const linkPayload = `${"[a](".repeat(10000)})`;
    const imagePayload = `${"![a](".repeat(10000)})`;

    const t0 = performance.now();
    const linkTokens = parseInline(linkPayload);
    const linkMs = performance.now() - t0;

    assert.ok(linkTokens.length >= 1);
    assert.ok(
      linkMs < 250,
      `parseInline took ${linkMs.toFixed(1)}ms on repeated [a]( before ')' (expected < 250ms)`
    );

    const t1 = performance.now();
    const imageTokens = parseInline(imagePayload);
    const imageMs = performance.now() - t1;

    assert.ok(imageTokens.length >= 1);
    assert.ok(
      imageMs < 250,
      `parseInline took ${imageMs.toFixed(1)}ms on repeated ![a]( before ')' (expected < 250ms)`
    );
  });

  it("does not overflow the call stack on deeply nested blockquotes", () => {
    const nestedQuote = `${"> ".repeat(3000)}hello`;
    const blocks = parseMarkdown(nestedQuote);
    assert.ok(blocks.length >= 1);
  });
});
