import { useMemo } from "react";
import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";

type ChatMarkdownProps = {
  content: string;
  onCopyCode: (code: string) => void;
};

type Block =
  | { type: "code"; language: string; content: string }
  | { type: "heading"; level: number; content: string }
  | { type: "list"; ordered: boolean; items: string[] }
  | { type: "quote"; content: string }
  | { type: "paragraph"; content: string }
  | { type: "rule" }
  | { type: "table"; headers: string[]; rows: string[][] };

function parseBlocks(source: string): Block[] {
  const lines = source.replace(/\r\n?/g, "\n").split("\n");
  const lineAt = (lineIndex: number) => lines[lineIndex] ?? "";
  const blocks: Block[] = [];
  let index = 0;

  while (index < lines.length) {
    const line = lineAt(index);
    if (!line.trim()) {
      index += 1;
      continue;
    }

    const fence = line.match(/^\s*\`{3,}\s*([\w+-]*)\s*$/);
    if (fence) {
      const language = fence[1] ?? "";
      index += 1;
      const code: string[] = [];
      while (index < lines.length && !/^\s*\`{3,}\s*$/.test(lineAt(index))) {
        code.push(lineAt(index));
        index += 1;
      }
      if (index < lines.length) index += 1;
      blocks.push({ type: "code", language, content: code.join("\n") });
      continue;
    }

    const heading = line.match(/^\s{0,3}(#{1,6})\s+(.+?)\s*#*\s*$/);
    if (heading) {
      blocks.push({ type: "heading", level: (heading[1] ?? "").length, content: heading[2] ?? "" });
      index += 1;
      continue;
    }

    if (/^\s{0,3}([-*_])(?:\s*\1){2,}\s*$/.test(line)) {
      blocks.push({ type: "rule" });
      index += 1;
      continue;
    }


    if (index + 1 < lines.length && line.includes("|") && isTableSeparator(lineAt(index + 1))) {
      const headers = splitTableRow(line);
      index += 2;
      const rows: string[][] = [];
      while (index < lines.length && lineAt(index).includes("|") && lineAt(index).trim()) {
        rows.push(splitTableRow(lineAt(index)));
        index += 1;
      }
      blocks.push({ type: "table", headers, rows });
      continue;
    }

    if (/^\s*>/.test(line)) {
      const quote: string[] = [];
      while (index < lines.length && /^\s*>/.test(lineAt(index))) {
        quote.push(lineAt(index).replace(/^\s*>\s?/, ""));
        index += 1;
      }
      blocks.push({ type: "quote", content: quote.join("\n") });
      continue;
    }

    const listMatch = line.match(/^\s{0,3}([-+*]|\d+[.)])\s+(.+)$/);
    if (listMatch) {
      const ordered = /^\d/.test(listMatch[1] ?? "");
      const items: string[] = [];
      while (index < lines.length) {
        const item = lineAt(index).match(/^\s{0,3}([-+*]|\d+[.)])\s+(.+)$/);
        if (!item || /^\d/.test(item[1] ?? "") !== ordered) break;
        items.push(item[2] ?? "");
        index += 1;
      }
      blocks.push({ type: "list", ordered, items });
      continue;
    }

    const paragraph: string[] = [];
    while (index < lines.length && lineAt(index).trim()) {
      const currentLine = lineAt(index);
      if (paragraph.length && (
        /^\s*\`{3,}/.test(currentLine) ||
        /^\s{0,3}#{1,6}\s/.test(currentLine) ||
        /^\s*>/.test(currentLine) ||
        (currentLine.includes("|") && index + 1 < lines.length && isTableSeparator(lineAt(index + 1))) ||
        /^\s{0,3}([-+*]|\d+[.)])\s+/.test(currentLine)
      )) break;
      paragraph.push(currentLine);
      index += 1;
    }
    blocks.push({ type: "paragraph", content: paragraph.join("\n") });
  }

  return blocks;
}


function splitTableRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split(/(?<!\\)\|/).map((cell) => cell.replace(/\\\|/g, "|").trim());
}

function isTableSeparator(line: string): boolean {
  const cells = splitTableRow(line);
  return cells.length > 1 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

const CODE_KEYWORDS = new Set((
  "const let var function return if else for while do switch case break continue " +
  "class extends implements interface type enum import from export default as async await " +
  "try catch finally throw new this null undefined true false typeof instanceof " +
  "def lambda pass raise with yield in not and or None True False " +
  "fn pub use mod struct impl trait mut self match loop ref crate super " +
  "package func go defer chan select map range print echo cd exit"
).split(/\s+/));

function highlightCode(source: string, language: string) {
  const lang = language.toLowerCase();
  const tokens = /(\/\*[\s\S]*?\*\/|\/\/[^\n]*|#[^\n]*|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|\`(?:\\.|[^\`\\])*\`|\b\d+(?:\.\d+)?\b|[A-Za-z_$][\w$]*)/g;
  const nodes = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let tokenIndex = 0;

  while ((match = tokens.exec(source))) {
    if (match.index > lastIndex) nodes.push(source.slice(lastIndex, match.index));
    const token = match[0];
    const next = source.slice(tokens.lastIndex).match(/^\s*(.)/)?.[1];
    let className = "";
    if (/^(\/\/|\/\*|#)/.test(token)) className = "text-muted-foreground italic";
    else if (/^["'\`]/.test(token)) className = "text-emerald-500";
    else if (/^\d/.test(token)) className = "text-amber-500";
    else if (CODE_KEYWORDS.has(token)) className = "text-violet-500 font-medium";
    else if (next === "(") className = "text-sky-500";
    if (lang === "json" && /^[A-Za-z_$]/.test(token) && next === ":") className = "text-sky-500";
    nodes.push(className ? <span key={tokenIndex++} className={className}>{token}</span> : token);
    lastIndex = tokens.lastIndex;
  }

  if (lastIndex < source.length) nodes.push(source.slice(lastIndex));
  return nodes;
}

function safeHref(value: string): string | null {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:" ? url.href : null;
  } catch {
    return null;
  }
}

function renderInline(source: string, keyPrefix: string) {
  const token = /(\`[^\`]+\`|\*\*[^*]+\*\*|__[^_]+__|\*[^*\n]+\*|_[^_\n]+_|\[[^\]]+\]\([^)]+\))/g;
  const nodes = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = token.exec(source))) {
    if (match.index > lastIndex) nodes.push(source.slice(lastIndex, match.index));
    const value = match[0];
    const nodeKey = `${keyPrefix}-${key++}`;

    if (value.startsWith("`")) {
      nodes.push(<code key={nodeKey} className="rounded bg-muted px-1.5 py-0.5 font-mono text-[0.9em]">{value.slice(1, -1)}</code>);
    } else if (value.startsWith("**") || value.startsWith("__")) {
      nodes.push(<strong key={nodeKey}>{value.slice(2, -2)}</strong>);
    } else if (value.startsWith("*") || value.startsWith("_")) {
      nodes.push(<em key={nodeKey}>{value.slice(1, -1)}</em>);
    } else {
      const link = value.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      const href = link?.[2] ? safeHref(link[2].trim()) : null;
      nodes.push(href
        ? <a key={nodeKey} href={href} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-4">{link?.[1] ?? value}</a>
        : value);
    }
    lastIndex = token.lastIndex;
  }

  if (lastIndex < source.length) nodes.push(source.slice(lastIndex));
  return nodes;
}

export function ChatMarkdown({ content, onCopyCode }: ChatMarkdownProps) {
  const blocks = useMemo(() => parseBlocks(content), [content]);

  return (
    <div className="chat-markdown min-w-0 space-y-3 break-words text-[14px] leading-7 sm:text-[15px]">
      {blocks.map((block, index) => {
        const key = `block-${index}`;
        if (block.type === "code") {
          return (
            <section key={key} className="overflow-hidden rounded-xl border border-border/70 bg-muted/50">
              <div className="flex items-center justify-between border-b border-border/70 px-3 py-1.5">
                <span className="text-[11px] text-muted-foreground">{block.language || "Code"}</span>
                <Button type="button" onClick={() => onCopyCode(block.content)} variant="ghost" size="icon" className="size-7" aria-label="Copier le bloc de code">
                  <Copy className="size-3.5" />
                </Button>
              </div>
              <pre className="max-w-full overflow-x-auto p-4 text-xs leading-6"><code>{highlightCode(block.content, block.language)}</code></pre>
            </section>
          );
        }

        if (block.type === "table") {
          return (
            <div key={key} className="max-w-full overflow-x-auto rounded-lg border border-border/70">
              <table className="w-full border-collapse text-left text-sm">
                <thead className="bg-muted/60">
                  <tr>{block.headers.map((cell, cellIndex) => <th key={cellIndex} className="border-b border-border/70 px-3 py-2 font-semibold">{renderInline(cell, key + "-head-" + cellIndex)}</th>)}</tr>
                </thead>
                <tbody>
                  {block.rows.map((row, rowIndex) => (
                    <tr key={rowIndex} className="even:bg-muted/30">
                      {block.headers.map((_, cellIndex) => <td key={cellIndex} className="border-b border-border/50 px-3 py-2 align-top">{renderInline(row[cellIndex] ?? "", key + "-" + rowIndex + "-" + cellIndex)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        if (block.type === "heading") {
          const className = "font-semibold tracking-tight";
          const children = renderInline(block.content, key);
          if (block.level <= 2) return <h4 key={key} className={className + " text-lg"}>{children}</h4>;
          return <h5 key={key} className={className + " text-base"}>{children}</h5>;
        }
        if (block.type === "list") {
          const Tag = block.ordered ? "ol" : "ul";
          return <Tag key={key} className={block.ordered ? "list-decimal space-y-1 pl-6" : "list-disc space-y-1 pl-6"}>{block.items.map((item, itemIndex) => <li key={itemIndex}>{renderInline(item, `${key}-${itemIndex}`)}</li>)}</Tag>;
        }
        if (block.type === "quote") {
          return <blockquote key={key} className="border-l-2 border-primary/40 pl-4 text-muted-foreground">{renderInline(block.content, key)}</blockquote>;
        }
        if (block.type === "rule") return <hr key={key} className="border-border/70" />;
        return <p key={key} className="whitespace-pre-wrap">{renderInline(block.content, key)}</p>;
      })}
    </div>
  );
}
