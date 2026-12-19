import type { VaultNote } from "./types";

export type MarkdownInlineToken =
  | { type: "text"; text: string }
  | { type: "code"; text: string }
  | { type: "bold"; text: string; children: MarkdownInlineToken[] }
  | { type: "italic"; text: string; children: MarkdownInlineToken[] }
  | { type: "link"; label: string; url: string }
  | { type: "wikilink"; target: string; alias?: string };

export interface MarkdownListItem {
  text: string;
  tokens: MarkdownInlineToken[];
  checked?: boolean;
}

export type MarkdownBlock =
  | {
      type: "heading";
      level: 1 | 2 | 3 | 4 | 5 | 6;
      text: string;
      tokens: MarkdownInlineToken[];
    }
  | { type: "code"; lang: string; code: string }
  | {
      type: "blockquote";
      blocks: MarkdownBlock[];
      lines: MarkdownInlineToken[][];
    }
  | { type: "list"; ordered: boolean; items: MarkdownListItem[] }
  | {
      type: "table";
      headers: MarkdownInlineToken[][];
      rows: MarkdownInlineToken[][][];
    }
  | { type: "hr" }
  | { type: "paragraph"; text: string; tokens: MarkdownInlineToken[] };

export interface FlashcardDraft {
  subjectId: string;
  chapterId?: string;
  type: "qa" | "cloze";
  front: string;
  back: string;
  tags: string[];
  sourceNoteId: string;
}

export function sanitizeLinkUrl(rawUrl: string): string | null {
  const cleaned = rawUrl.replace(/[\u0000-\u001F\u007F]/g, "").trim();
  if (!cleaned) return null;

  if (/^https?:\/\//i.test(cleaned)) {
    return cleaned.length > 8 || (cleaned.toLowerCase().startsWith("http://") && cleaned.length > 7)
      ? cleaned
      : null;
  }

  if (/^mailto:/i.test(cleaned)) {
    return cleaned.slice(7).trim().length > 0 ? cleaned : null;
  }

  if (/^\/(?![/\\])/.test(cleaned)) {
    return cleaned;
  }

  return null;
}

interface RawSegment {
  kind: "raw" | "code";
  text: string;
}

function splitInlineCodeSegments(input: string): RawSegment[] {
  const segments: RawSegment[] = [];
  let cursor = 0;

  while (cursor < input.length) {
    const openTick = input.indexOf("`", cursor);
    if (openTick === -1) {
      segments.push({ kind: "raw", text: input.slice(cursor) });
      break;
    }

    const closeTick = input.indexOf("`", openTick + 1);
    if (closeTick === -1) {
      segments.push({ kind: "raw", text: input.slice(cursor) });
      break;
    }

    if (openTick > cursor) {
      segments.push({ kind: "raw", text: input.slice(cursor, openTick) });
    }

    const codeText = input.slice(openTick + 1, closeTick);
    if (codeText.length === 0) {
      segments.push({ kind: "raw", text: "``" });
    } else {
      segments.push({ kind: "code", text: codeText });
    }
    cursor = closeTick + 1;
  }

  return segments;
}

interface InlineMatch {
  index: number;
  length: number;
  token: MarkdownInlineToken;
}

function computeMatchingCloseParens(raw: string): Int32Array | null {
  if (raw.indexOf("(") === -1) return null;
  const matchingClose = new Int32Array(raw.length);
  matchingClose.fill(-1);
  const stack: number[] = [];

  for (let j = 0; j < raw.length; j += 1) {
    const ch = raw[j];
    if (ch === "\n") {
      stack.length = 0;
    } else if (ch === "(") {
      stack.push(j);
    } else if (ch === ")" && stack.length > 0) {
      const openIdx = stack.pop()!;
      matchingClose[openIdx] = j;
    }
  }

  return matchingClose;
}

function findNextBracketLinkMatch(
  raw: string,
  fromIndex: number,
  isImage: boolean,
  matchingClose: Int32Array | null
): InlineMatch | null {
  if (!matchingClose) return null;
  let searchPos = fromIndex;
  let nextCloseBracket = -2;
  let nextNewline = -2;

  while (searchPos < raw.length) {
    const start = isImage
      ? raw.indexOf("![", searchPos)
      : raw.indexOf("[", searchPos);
    if (start === -1) return null;

    const labelStart = start + (isImage ? 2 : 1);
    if (nextCloseBracket !== -1 && nextCloseBracket < labelStart) {
      nextCloseBracket = raw.indexOf("]", labelStart);
    }
    if (nextCloseBracket === -1) return null;
    const closeBracket = nextCloseBracket;

    if (nextNewline !== -1 && nextNewline < labelStart) {
      nextNewline = raw.indexOf("\n", labelStart);
    }
    if (nextNewline !== -1 && nextNewline < closeBracket) {
      searchPos = nextNewline + 1;
      continue;
    }

    if (!isImage && closeBracket === labelStart) {
      searchPos = closeBracket + 1;
      continue;
    }

    if (raw[closeBracket + 1] !== "(") {
      searchPos = closeBracket + 1;
      continue;
    }

    const urlStart = closeBracket + 2;
    const closeParen = matchingClose[closeBracket + 1];

    if (closeParen === -1 || closeParen === urlStart) {
      searchPos = closeBracket + 1;
      continue;
    }

    const labelText = raw.slice(labelStart, closeBracket);
    const urlText = raw.slice(urlStart, closeParen);
    const sanitized = sanitizeLinkUrl(urlText);
    const fullText = raw.slice(start, closeParen + 1);

    let token: MarkdownInlineToken;
    if (!sanitized) {
      token = { type: "text", text: fullText };
    } else if (isImage) {
      const alt = labelText.trim();
      token = {
        type: "link",
        label: alt ? `[Image: ${alt}]` : "[Image]",
        url: sanitized,
      };
    } else {
      token = {
        type: "link",
        label: labelText,
        url: sanitized,
      };
    }

    return {
      index: start,
      length: closeParen + 1 - start,
      token,
    };
  }

  return null;
}

function buildWikilinkToken(inner: string, rawMatch: string): MarkdownInlineToken {
  const pipeIdx = inner.indexOf("|");
  const target = (pipeIdx === -1 ? inner : inner.slice(0, pipeIdx)).trim();
  const alias = pipeIdx === -1 ? undefined : inner.slice(pipeIdx + 1).trim();
  if (!target) {
    return { type: "text", text: rawMatch };
  }
  return {
    type: "wikilink",
    target,
    ...(alias ? { alias } : {}),
  };
}

function findNextWikiMatch(raw: string, fromIndex: number): InlineMatch | null {
  let searchPos = fromIndex;
  let nextDoubleClose = -2;
  let nextCloseBracket = -2;
  let nextNewline = -2;
  let nextInnerOpen = -2;

  while (searchPos < raw.length) {
    const start = raw.indexOf("[[", searchPos);
    if (start === -1) return null;

    const contentStart = start + 2;
    if (contentStart >= raw.length) return null;

    if (nextDoubleClose !== -1 && nextDoubleClose < contentStart) {
      nextDoubleClose = raw.indexOf("]]", contentStart);
    }
    if (nextDoubleClose === -1) return null;

    if (nextInnerOpen !== -1 && nextInnerOpen < start + 1) {
      nextInnerOpen = raw.indexOf("[[", start + 1);
    }
    if (nextInnerOpen !== -1 && nextInnerOpen < nextDoubleClose) {
      searchPos = nextInnerOpen;
      continue;
    }

    if (nextNewline !== -1 && nextNewline < contentStart) {
      nextNewline = raw.indexOf("\n", contentStart);
    }
    if (nextNewline !== -1 && nextNewline < nextDoubleClose) {
      searchPos = nextNewline + 1;
      continue;
    }

    if (nextCloseBracket !== -1 && nextCloseBracket < contentStart) {
      nextCloseBracket = raw.indexOf("]", contentStart);
    }
    if (nextCloseBracket !== -1 && nextCloseBracket < nextDoubleClose) {
      searchPos = nextCloseBracket + 1;
      continue;
    }

    if (nextDoubleClose === contentStart) {
      searchPos = nextDoubleClose + 2;
      continue;
    }

    const inner = raw.slice(contentStart, nextDoubleClose);
    const rawMatch = raw.slice(start, nextDoubleClose + 2);
    return {
      index: start,
      length: nextDoubleClose + 2 - start,
      token: buildWikilinkToken(inner, rawMatch),
    };
  }

  return null;
}

function findNextItalicMatch(
  raw: string,
  fromIndex: number,
  italicRegex: RegExp
): InlineMatch | null {
  italicRegex.lastIndex = fromIndex;
  while (true) {
    const m = italicRegex.exec(raw);
    if (!m) return null;
    const p = m.index;
    if (p === fromIndex || raw[p - 1] !== "*") {
      return {
        index: p,
        length: m[0].length,
        token: {
          type: "italic",
          text: m[1],
          children: parseRawSegment(m[1]),
        },
      };
    }
    // Rejected only because raw[p - 1] === '*'; no '*' exists inside m[1],
    // so resume at the closing '*' (p + m[0].length - 1).
    italicRegex.lastIndex = p + m[0].length - 1;
  }
}

function pushTokenCoalesced(
  tokens: MarkdownInlineToken[],
  token: MarkdownInlineToken
): void {
  const prev = tokens[tokens.length - 1];
  if (token.type === "text" && prev?.type === "text") {
    prev.text += token.text;
    return;
  }
  tokens.push(token);
}

function parseRawSegment(raw: string): MarkdownInlineToken[] {
  const tokens: MarkdownInlineToken[] = [];
  if (!raw) return tokens;

  const matchingClose = computeMatchingCloseParens(raw);
  const boldRegex = /\*\*([^*\n]+(?:\*(?!\*)[^*\n]+)*)\*\*/g;
  const italicRegex = /\*([^*\n]+)\*(?!\*)/g;
  const stickyItalicRegex = /\*([^*\n]+)\*(?!\*)/y;

  let nextImage: InlineMatch | null | undefined;
  let nextLink: InlineMatch | null | undefined;
  let nextWiki: InlineMatch | null | undefined;
  let nextBold: InlineMatch | null | undefined;
  let nextItalic: InlineMatch | null | undefined;

  let cursor = 0;

  while (cursor < raw.length) {
    if (nextImage === undefined || (nextImage !== null && nextImage.index < cursor)) {
      nextImage = findNextBracketLinkMatch(raw, cursor, true, matchingClose);
    }

    if (nextLink === undefined || (nextLink !== null && nextLink.index < cursor)) {
      nextLink = findNextBracketLinkMatch(raw, cursor, false, matchingClose);
    }

    if (nextWiki === undefined || (nextWiki !== null && nextWiki.index < cursor)) {
      nextWiki = findNextWikiMatch(raw, cursor);
    }

    if (nextBold === undefined || (nextBold !== null && nextBold.index < cursor)) {
      boldRegex.lastIndex = cursor;
      const m = boldRegex.exec(raw);
      nextBold = m
        ? {
            index: m.index,
            length: m[0].length,
            token: {
              type: "bold",
              text: m[1],
              children: parseRawSegment(m[1]),
            },
          }
        : null;
    }

    if (nextItalic === undefined || (nextItalic !== null && nextItalic.index < cursor)) {
      nextItalic = findNextItalicMatch(raw, cursor, italicRegex);
    }

    let italicCandidate = nextItalic;
    if (
      cursor > 0 &&
      raw[cursor - 1] === "*" &&
      raw[cursor] === "*" &&
      (italicCandidate === null || italicCandidate.index > cursor)
    ) {
      stickyItalicRegex.lastIndex = cursor;
      const sm = stickyItalicRegex.exec(raw);
      if (sm) {
        italicCandidate = {
          index: sm.index,
          length: sm[0].length,
          token: {
            type: "italic",
            text: sm[1],
            children: parseRawSegment(sm[1]),
          },
        };
      }
    }

    let match: InlineMatch | null = nextImage;
    if (nextLink && (match === null || nextLink.index < match.index)) {
      match = nextLink;
    }
    if (nextWiki && (match === null || nextWiki.index < match.index)) {
      match = nextWiki;
    }
    if (nextBold && (match === null || nextBold.index < match.index)) {
      match = nextBold;
    }
    if (italicCandidate && (match === null || italicCandidate.index < match.index)) {
      match = italicCandidate;
    }

    if (!match) {
      if (cursor < raw.length) {
        pushTokenCoalesced(tokens, { type: "text", text: raw.slice(cursor) });
      }
      break;
    }

    if (match.index > cursor) {
      pushTokenCoalesced(tokens, {
        type: "text",
        text: raw.slice(cursor, match.index),
      });
    }

    pushTokenCoalesced(tokens, match.token);
    cursor = match.index + match.length;
  }

  return tokens;
}

export function parseInline(source: string): MarkdownInlineToken[] {
  if (!source) return [];
  const segments = splitInlineCodeSegments(source);
  const tokens: MarkdownInlineToken[] = [];

  for (const seg of segments) {
    if (seg.kind === "code") {
      tokens.push({ type: "code", text: seg.text });
    } else {
      for (const t of parseRawSegment(seg.text)) {
        pushTokenCoalesced(tokens, t);
      }
    }
  }

  return tokens;
}

function isHorizontalRule(line: string): boolean {
  return /^(?:-{3,}|\*{3,}|_{3,})\s*$/.test(line.trim());
}

function isHeadingLine(line: string): boolean {
  return /^(#{1,6})\s+.+$/.test(line);
}

function isListLine(line: string): boolean {
  return /^\s*(?:[-*+]|\d+\.)\s+/.test(line);
}

function isTableSeparator(line: string): boolean {
  return /^\|?\s*:?-{3,}:?\s*(?:\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(
    line.trim()
  );
}

function splitTableCells(line: string): string[] {
  let trimmed = line.trim();
  if (trimmed.startsWith("|")) trimmed = trimmed.slice(1);
  if (trimmed.endsWith("|")) trimmed = trimmed.slice(0, -1);
  return trimmed.split("|").map((cell) => cell.trim());
}

const MAX_BLOCKQUOTE_DEPTH = 16;

function stripAllLeadingBlockquotePrefixes(line: string): string {
  let pos = 0;
  const len = line.length;
  while (pos < len) {
    let p = pos;
    while (p < len && (line[p] === " " || line[p] === "\t" || /\s/.test(line[p]))) {
      p += 1;
    }
    if (p >= len || line[p] !== ">") {
      break;
    }
    p += 1;
    if (p < len && (line[p] === " " || line[p] === "\t" || /\s/.test(line[p]))) {
      p += 1;
    }
    pos = p;
  }
  return pos === 0 ? line : line.slice(pos);
}

function parseBlockLines(
  lines: string[],
  depth: number,
  allowBlockquotes: boolean
): MarkdownBlock[] {
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    // Fenced code block
    const fenceMatch = /^(`{3,})([^`]*)$/.exec(trimmed);
    if (fenceMatch) {
      const fenceLen = fenceMatch[1].length;
      const lang = fenceMatch[2].trim().split(/\s+/)[0] || "";
      const closingFencePrefix = "`".repeat(fenceLen);
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length) {
        const closeTrimmed = lines[i].trim();
        if (
          closeTrimmed.startsWith(closingFencePrefix) &&
          /^`+\s*$/.test(closeTrimmed)
        ) {
          break;
        }
        codeLines.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      blocks.push({
        type: "code",
        lang,
        code: codeLines.join("\n"),
      });
      continue;
    }

    // Horizontal rule
    if (isHorizontalRule(line)) {
      blocks.push({ type: "hr" });
      i += 1;
      continue;
    }

    // Heading
    const headingMatch = /^(#{1,6})\s+(.+)$/.exec(line);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3 | 4 | 5 | 6;
      const text = headingMatch[2].trim();
      blocks.push({
        type: "heading",
        level,
        text,
        tokens: parseInline(text),
      });
      i += 1;
      continue;
    }

    // Blockquote
    if (allowBlockquotes && line.trimStart().startsWith(">")) {
      const quoteLines: string[] = [];
      if (depth >= MAX_BLOCKQUOTE_DEPTH) {
        while (i < lines.length && lines[i].trimStart().startsWith(">")) {
          quoteLines.push(stripAllLeadingBlockquotePrefixes(lines[i]));
          i += 1;
        }
        const innerBlocks = parseBlockLines(quoteLines, depth, false);
        blocks.push({
          type: "blockquote",
          blocks: innerBlocks,
          lines: quoteLines.map((q) => parseInline(q)),
        });
      } else {
        while (i < lines.length && lines[i].trimStart().startsWith(">")) {
          quoteLines.push(lines[i].replace(/^\s*>\s?/, ""));
          i += 1;
        }
        const innerBlocks = parseMarkdownInternal(
          quoteLines.join("\n"),
          depth + 1
        );
        blocks.push({
          type: "blockquote",
          blocks: innerBlocks,
          lines: quoteLines.map((q) => parseInline(q)),
        });
      }
      continue;
    }

    // Pipe table
    if (
      line.includes("|") &&
      i + 1 < lines.length &&
      isTableSeparator(lines[i + 1])
    ) {
      const headerCells = splitTableCells(line);
      i += 2;
      const bodyRows: MarkdownInlineToken[][][] = [];
      while (i < lines.length && lines[i].includes("|") && lines[i].trim() !== "") {
        const rowCells = splitTableCells(lines[i]);
        bodyRows.push(rowCells.map((cell) => parseInline(cell)));
        i += 1;
      }
      blocks.push({
        type: "table",
        headers: headerCells.map((cell) => parseInline(cell)),
        rows: bodyRows,
      });
      continue;
    }

    // Ordered or unordered / task list
    const orderedMatch = /^\s*\d+\.\s+(.*)$/.exec(line);
    const unorderedMatch = /^\s*[-*+]\s+(.*)$/.exec(line);
    if (orderedMatch || unorderedMatch) {
      const ordered = Boolean(orderedMatch);
      const items: MarkdownListItem[] = [];

      while (i < lines.length) {
        const cur = lines[i];
        const curOrdered = /^\s*\d+\.\s+(.*)$/.exec(cur);
        const curTask = /^\s*[-*+]\s+\[([ xX])\]\s+(.*)$/.exec(cur);
        const curUnordered = /^\s*[-*+]\s+(.*)$/.exec(cur);

        if (ordered) {
          if (!curOrdered) break;
          const itemText = curOrdered[1];
          items.push({
            text: itemText,
            tokens: parseInline(itemText),
          });
        } else {
          if (curTask) {
            const checked = curTask[1].toLowerCase() === "x";
            const itemText = curTask[2];
            items.push({
              text: itemText,
              tokens: parseInline(itemText),
              checked,
            });
          } else if (curUnordered && !curOrdered) {
            const itemText = curUnordered[1];
            items.push({
              text: itemText,
              tokens: parseInline(itemText),
            });
          } else {
            break;
          }
        }
        i += 1;
      }

      blocks.push({
        type: "list",
        ordered,
        items,
      });
      continue;
    }

    // Paragraph
    const paraLines: string[] = [];
    while (i < lines.length) {
      const cur = lines[i];
      const curTrimmed = cur.trim();
      if (!curTrimmed) break;
      if (
        paraLines.length > 0 &&
        (/^(`{3,})([^`]*)$/.test(curTrimmed) ||
          isHorizontalRule(cur) ||
          isHeadingLine(cur) ||
          (allowBlockquotes && cur.trimStart().startsWith(">")) ||
          isListLine(cur) ||
          (cur.includes("|") &&
            i + 1 < lines.length &&
            isTableSeparator(lines[i + 1])))
      ) {
        break;
      }
      paraLines.push(curTrimmed);
      i += 1;
    }

    const text = paraLines.join(" ");
    blocks.push({
      type: "paragraph",
      text,
      tokens: parseInline(text),
    });
  }

  return blocks;
}

function parseMarkdownInternal(source: string, depth = 0): MarkdownBlock[] {
  const normalized = source.replace(/\r\n?/g, "\n");
  const lines = normalized.split("\n");
  return parseBlockLines(lines, depth, true);
}

export function parseMarkdown(source: string): MarkdownBlock[] {
  return parseMarkdownInternal(source, 0);
}

function collectWikiLinksFromTokens(
  tokens: MarkdownInlineToken[],
  seen: Set<string>,
  result: string[]
): void {
  for (const token of tokens) {
    if (token.type === "wikilink") {
      if (!seen.has(token.target)) {
        seen.add(token.target);
        result.push(token.target);
      }
    } else if (token.type === "bold" || token.type === "italic") {
      collectWikiLinksFromTokens(token.children, seen, result);
    }
  }
}

function collectWikiLinksFromBlocks(
  blocks: MarkdownBlock[],
  seen: Set<string>,
  result: string[]
): void {
  for (const block of blocks) {
    switch (block.type) {
      case "heading":
      case "paragraph":
        collectWikiLinksFromTokens(block.tokens, seen, result);
        break;
      case "list":
        for (const item of block.items) {
          collectWikiLinksFromTokens(item.tokens, seen, result);
        }
        break;
      case "blockquote":
        collectWikiLinksFromBlocks(block.blocks, seen, result);
        break;
      case "table":
        for (const cell of block.headers) {
          collectWikiLinksFromTokens(cell, seen, result);
        }
        for (const row of block.rows) {
          for (const cell of row) {
            collectWikiLinksFromTokens(cell, seen, result);
          }
        }
        break;
      case "code":
      case "hr":
        break;
    }
  }
}

export function extractWikiLinks(markdown: string): string[] {
  const blocks = parseMarkdown(markdown);
  const seen = new Set<string>();
  const result: string[] = [];
  collectWikiLinksFromBlocks(blocks, seen, result);
  return result;
}

export function resolveWikiLink(
  target: string,
  notes: VaultNote[]
): VaultNote | null {
  const normalized = target.trim().toLowerCase();
  if (!normalized) return null;

  const byTitle = notes.find(
    (note) => note.title.trim().toLowerCase() === normalized
  );
  if (byTitle) return byTitle;

  const byId = notes.find((note) => note.id.trim().toLowerCase() === normalized);
  return byId ?? null;
}

export function getBacklinks(
  note: VaultNote,
  notes: VaultNote[]
): VaultNote[] {
  const titleLower = note.title.trim().toLowerCase();
  const idLower = note.id.trim().toLowerCase();

  return notes.filter((candidate) => {
    if (candidate.id === note.id) return false;
    const links = extractWikiLinks(candidate.content);
    return links.some((target) => {
      const normalized = target.trim().toLowerCase();
      return normalized === titleLower || normalized === idLower;
    });
  });
}

function hasValidClozeSyntax(text: string): boolean {
  const match = /\{\{([^}]+)\}\}/.exec(text);
  if (!match) return false;
  const inner = match[1];
  if (inner.includes("{{")) return false;
  const sepIdx = inner.indexOf("::");
  const answer = sepIdx === -1 ? inner : inner.slice(0, sepIdx);
  return answer.trim().length > 0;
}

export function noteExcerptToFlashcardDraft(
  note: VaultNote,
  selection?: string
): FlashcardDraft {
  const trimmedSelection = selection?.trim() ?? "";

  if (trimmedSelection.length > 0) {
    if (hasValidClozeSyntax(trimmedSelection)) {
      return {
        subjectId: note.subjectId || "general",
        ...(note.chapterId ? { chapterId: note.chapterId } : {}),
        type: "cloze",
        front: trimmedSelection,
        back: note.title,
        tags: [...note.tags],
        sourceNoteId: note.id,
      };
    }

    return {
      subjectId: note.subjectId || "general",
      ...(note.chapterId ? { chapterId: note.chapterId } : {}),
      type: "qa",
      front: note.title ? `${note.title} — Key Concept` : "Key Concept",
      back: trimmedSelection,
      tags: [...note.tags],
      sourceNoteId: note.id,
    };
  }

  const firstMeaningful = note.content
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith("```"))
    .slice(0, 4)
    .join(" ")
    .slice(0, 400);

  return {
    subjectId: note.subjectId || "general",
    ...(note.chapterId ? { chapterId: note.chapterId } : {}),
    type: "qa",
    front: note.title || "Untitled Note",
    back: firstMeaningful,
    tags: [...note.tags],
    sourceNoteId: note.id,
  };
}

export function formatNoteAsMarkdownFile(note: VaultNote): {
  filename: string;
  content: string;
} {
  const slug = note.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  const filename = `${slug || `note-${note.id}`}.md`;

  const lines: string[] = [`# ${note.title || "Untitled Note"}`];
  if (note.chapterId) lines.push(`Chapter: ${note.chapterId}`);
  if (note.tags.length > 0) {
    lines.push(`Tags: ${note.tags.map((t) => `#${t}`).join(" ")}`);
  }
  lines.push("");
  lines.push(note.content);

  return {
    filename,
    content: lines.join("\n"),
  };
}
