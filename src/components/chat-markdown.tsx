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
  | { type: "rule" };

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
        /^\s{0,3}([-+*]|\d+[.)])\s+/.test(currentLine)
      )) break;
      paragraph.push(currentLine);
      index += 1;
    }
    blocks.push({ type: "paragraph", content: paragraph.join("\n") });
  }

  return blocks;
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
              <pre className="max-w-full overflow-x-auto p-4 text-xs leading-6"><code>{block.content}</code></pre>
            </section>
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
