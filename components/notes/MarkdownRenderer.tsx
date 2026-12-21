"use client";

import { Fragment } from "react";
import Link from "next/link";
import { CheckSquare, ExternalLink, Link2, Square } from "lucide-react";
import {
  parseMarkdown,
  sanitizeLinkUrl,
  type MarkdownBlock,
  type MarkdownInlineToken,
} from "@/lib/markdown";

export interface MarkdownRendererProps {
  content: string;
  onNavigateWikiLink?: (target: string) => void;
  className?: string;
  emptyText?: string;
}

export default function MarkdownRenderer({
  content,
  onNavigateWikiLink,
  className = "",
  emptyText = "Nothing to preview yet.",
}: MarkdownRendererProps) {
  if (!content.trim()) {
    return (
      <p className={`text-sm italic text-[var(--lj-text-muted)] ${className}`}>
        {emptyText}
      </p>
    );
  }

  const blocks = parseMarkdown(content);

  return (
    <div className={`space-y-2 ${className}`}>
      {renderBlocks(blocks, "md", onNavigateWikiLink)}
    </div>
  );
}

function renderBlocks(
  blocks: MarkdownBlock[],
  keyPrefix: string,
  onNavigateWikiLink?: (target: string) => void
): React.ReactNode[] {
  return blocks.map((block, index) => {
    const key = `${keyPrefix}-${index}`;

    switch (block.type) {
      case "heading": {
        const inline = renderInlineTokens(
          block.tokens,
          `${key}-h`,
          onNavigateWikiLink
        );
        switch (block.level) {
          case 1:
            return (
              <h1
                key={key}
                className="mt-4 border-b border-[var(--lj-border)] pb-2 text-2xl font-bold first:mt-0"
              >
                {inline}
              </h1>
            );
          case 2:
            return (
              <h2 key={key} className="mt-4 text-xl font-bold first:mt-0">
                {inline}
              </h2>
            );
          case 3:
            return (
              <h3 key={key} className="mt-3 text-lg font-semibold first:mt-0">
                {inline}
              </h3>
            );
          case 4:
            return (
              <h4 key={key} className="mt-3 text-base font-semibold first:mt-0">
                {inline}
              </h4>
            );
          case 5:
            return (
              <h5
                key={key}
                className="mt-2 text-sm font-semibold uppercase tracking-wider text-[var(--lj-text-secondary)] first:mt-0"
              >
                {inline}
              </h5>
            );
          case 6:
            return (
              <h6
                key={key}
                className="mt-2 text-xs font-semibold uppercase tracking-widest text-[var(--lj-text-muted)] first:mt-0"
              >
                {inline}
              </h6>
            );
        }
      }

      case "code":
        return (
          <div key={key} className="surface-card my-3 overflow-hidden rounded-xl">
            {block.lang && (
              <div className="border-b border-[var(--lj-border)] px-3 py-1 font-mono text-[11px] uppercase tracking-[0.16em] text-[var(--lj-text-secondary)]">
                {block.lang}
              </div>
            )}
            <pre className="overflow-x-auto p-3.5 font-mono text-xs leading-6">
              <code>{block.code}</code>
            </pre>
          </div>
        );

      case "blockquote":
        return (
          <blockquote
            key={key}
            className="my-3 rounded-r-xl border-l-2 border-[#7C6FFF] bg-[#7C6FFF]/[0.08] py-2 pl-4 pr-3 text-sm"
          >
            {renderBlocks(block.blocks, `${key}-bq`, onNavigateWikiLink)}
          </blockquote>
        );

      case "list": {
        if (block.ordered) {
          return (
            <ol
              key={key}
              className="my-2.5 list-decimal space-y-1.5 pl-5 text-sm leading-7"
            >
              {block.items.map((item, itemIdx) => (
                <li key={`${key}-ol-${itemIdx}`} className="pl-1">
                  {renderInlineTokens(
                    item.tokens,
                    `${key}-ol-${itemIdx}`,
                    onNavigateWikiLink
                  )}
                </li>
              ))}
            </ol>
          );
        }

        const hasTasks = block.items.some((item) => item.checked !== undefined);
        if (hasTasks) {
          return (
            <ul key={key} className="my-2.5 space-y-1.5 text-sm leading-7">
              {block.items.map((item, itemIdx) => (
                <li
                  key={`${key}-task-${itemIdx}`}
                  className="flex items-start gap-2.5"
                >
                  {item.checked !== undefined ? (
                    item.checked ? (
                      <CheckSquare
                        size={16}
                        className="mt-1.5 shrink-0 text-[#3EE0A0]"
                        aria-label="Completed task"
                      />
                    ) : (
                      <Square
                        size={16}
                        className="mt-1.5 shrink-0 text-[var(--lj-text-muted)]"
                        aria-label="Incomplete task"
                      />
                    )
                  ) : (
                    <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-[#7C6FFF]" />
                  )}
                  <span
                    className={
                      item.checked ? "text-[var(--lj-text-muted)] line-through" : ""
                    }
                  >
                    {renderInlineTokens(
                      item.tokens,
                      `${key}-task-${itemIdx}`,
                      onNavigateWikiLink
                    )}
                  </span>
                </li>
              ))}
            </ul>
          );
        }

        return (
          <ul
            key={key}
            className="my-2.5 list-disc space-y-1.5 pl-5 text-sm leading-7"
          >
            {block.items.map((item, itemIdx) => (
              <li key={`${key}-ul-${itemIdx}`} className="pl-1">
                {renderInlineTokens(
                  item.tokens,
                  `${key}-ul-${itemIdx}`,
                  onNavigateWikiLink
                )}
              </li>
            ))}
          </ul>
        );
      }

      case "table":
        return (
          <div key={key} className="surface-card my-3 overflow-x-auto rounded-xl">
            <table className="w-full border-collapse text-left text-sm">
              <thead className="border-b border-[var(--lj-border)]">
                <tr>
                  {block.headers.map((headerTokens, colIdx) => (
                    <th
                      key={`${key}-th-${colIdx}`}
                      className="px-3.5 py-2.5 text-xs font-semibold uppercase tracking-wider"
                    >
                      {renderInlineTokens(
                        headerTokens,
                        `${key}-th-${colIdx}`,
                        onNavigateWikiLink
                      )}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-black/10">
                {block.rows.map((row, rowIdx) => (
                  <tr key={`${key}-tr-${rowIdx}`} className="transition">
                    {row.map((cellTokens, colIdx) => (
                      <td
                        key={`${key}-td-${rowIdx}-${colIdx}`}
                        className="px-3.5 py-2.5"
                      >
                        {renderInlineTokens(
                          cellTokens,
                          `${key}-td-${rowIdx}-${colIdx}`,
                          onNavigateWikiLink
                        )}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );

      case "hr":
        return <hr key={key} className="my-4 border-[var(--lj-border)]" />;

      case "paragraph":
        return (
          <p key={key} className="my-2 text-sm leading-7">
            {renderInlineTokens(
              block.tokens,
              `${key}-p`,
              onNavigateWikiLink
            )}
          </p>
        );
    }
  });
}

function renderInlineTokens(
  tokens: MarkdownInlineToken[],
  keyPrefix: string,
  onNavigateWikiLink?: (target: string) => void
): React.ReactNode[] {
  return tokens.map((token, index) => {
    const key = `${keyPrefix}-${index}`;

    switch (token.type) {
      case "text":
        return <Fragment key={key}>{token.text}</Fragment>;

      case "code":
        return (
          <code
            key={key}
            className="md-code rounded border px-1.5 py-0.5 font-mono text-[0.85em]"
          >
            {token.text}
          </code>
        );

      case "bold":
        return (
          <strong key={key} className="font-bold">
            {renderInlineTokens(
              token.children,
              `${key}-b`,
              onNavigateWikiLink
            )}
          </strong>
        );

      case "italic":
        return (
          <em key={key} className="italic">
            {renderInlineTokens(
              token.children,
              `${key}-i`,
              onNavigateWikiLink
            )}
          </em>
        );

      case "link": {
        const safeUrl = sanitizeLinkUrl(token.url);
        if (!safeUrl) {
          return <Fragment key={key}>{token.label}</Fragment>;
        }
        if (safeUrl.startsWith("/") && !safeUrl.startsWith("//")) {
          return (
            <Link
              key={key}
              href={safeUrl}
              className="md-link font-medium underline underline-offset-4 transition"
            >
              {token.label}
            </Link>
          );
        }
        return (
          <a
            key={key}
            href={safeUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="md-link inline-flex items-center gap-1 font-medium underline underline-offset-4 transition"
          >
            <span>{token.label}</span>
            <ExternalLink size={12} className="inline shrink-0 opacity-75" />
          </a>
        );
      }

      case "wikilink": {
        const label = token.alias ? token.alias : token.target;
        return (
          <button
            key={key}
            type="button"
            onClick={() => onNavigateWikiLink?.(token.target)}
            title={`Open note "${token.target}"`}
            className="md-wikilink mx-0.5 inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[0.85em] font-semibold transition"
          >
            <Link2 size={12} className="shrink-0" />
            <span>{label}</span>
          </button>
        );
      }
    }
  });
}
