"use client";

/**
 * A paragraph whose right edge is evened out (pf-h2p.51). The server sends the
 * plain paragraph; on the client it is measured and re-rendered by React with
 * one span per line run (carrying that line's spacing) and an empty break span
 * between lines. The words and spaces stay as they were, and every element
 * (links) is the same single DOM node before and after.
 * Procedure and limits: docs/design-system/typography.md, "Even rag".
 */

import {
  cloneElement,
  Fragment,
  isValidElement,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { registerResizeStep } from "@/lib/resize-step";
import {
  breakLines,
  DEFAULT_LIMITS,
  type Line,
  type Word,
} from "./break-lines";
import "./even-rag.css";

/** Inline elements the component knows how to split the text inside. */
const INLINE = new Set(["a", "abbr", "b", "code", "em", "i", "span", "strong"]);

type InlineElement = ReactElement<{ children?: ReactNode }>;

function supported(node: ReactNode): boolean {
  if (node == null || typeof node === "boolean") return true;
  if (typeof node === "string" || typeof node === "number") return true;
  if (Array.isArray(node)) return node.every(supported);
  return (
    isValidElement(node) &&
    typeof node.type === "string" &&
    INLINE.has(node.type) &&
    supported((node as InlineElement).props.children)
  );
}

type Layout = {
  /** Character offsets at which lines 2 and on begin. */
  starts: number[];
  lines: Line[];
  /** The children it was measured from; a stale layout is not drawn. */
  source: ReactNode;
  signature: string;
};

/**
 * Rebuilds the children around the breaks. With no layout the output is the
 * same keyed shape holding the plain strings, so React keeps every element's
 * DOM node when a layout arrives, changes or goes.
 */
function renderLines(children: ReactNode, layout: Layout | null): ReactNode {
  let offset = 0;
  let line = 0;

  const breakHere = (key: string) => {
    if (!layout || layout.starts[line] !== offset) return null;
    line++;
    return <span key={key} className="even-rag-br" aria-hidden="true" />;
  };

  const run = (text: string, key: string) => {
    const set = layout!.lines[line];
    return (
      <span
        key={key}
        style={{
          letterSpacing: set.tracking
            ? `${set.tracking.toFixed(5)}em`
            : undefined,
          wordSpacing: set.wordSpacing
            ? `${set.wordSpacing.toFixed(5)}em`
            : undefined,
        }}
      >
        {text}
      </span>
    );
  };

  const walk = (node: ReactNode): ReactNode => {
    const nodes = Array.isArray(node) ? node : [node];
    return nodes.map((child, index) => {
      if (typeof child === "string" || typeof child === "number") {
        const text = String(child);
        const from = offset;
        const parts: ReactNode[] = [];
        if (!layout) {
          offset += text.length;
          parts.push(text);
        } else {
          while (offset < from + text.length) {
            parts.push(breakHere(`b${offset}`));
            const next = layout.starts[line] ?? Infinity;
            const end = Math.min(next, from + text.length);
            parts.push(
              run(text.slice(offset - from, end - from), `r${offset}`),
            );
            offset = end;
          }
        }
        return <Fragment key={`t${index}`}>{parts}</Fragment>;
      }
      if (Array.isArray(child)) {
        return <Fragment key={`g${index}`}>{walk(child)}</Fragment>;
      }
      if (!isValidElement(child)) return null;
      const element = child as InlineElement;
      // A line that starts with an element breaks before it, not inside it.
      return (
        <Fragment key={`e${index}`}>
          {breakHere("b")}
          {cloneElement(element, { key: "el" }, walk(element.props.children))}
        </Fragment>
      );
    });
  };

  return walk(children);
}

/** The paragraph's words with their widths, from a canvas in unzoomed px. */
function measureWords(
  paragraph: HTMLElement,
  context: CanvasRenderingContext2D,
): { words: Word[]; starts: number[] } {
  const words: Word[] = [];
  const starts: number[] = [];
  const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
  let offset = 0;
  let open = false;
  let parent: Element | null = null;
  let font = "";

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.nodeValue ?? "";
    if (node.parentElement !== parent) {
      parent = node.parentElement!;
      const style = getComputedStyle(parent);
      font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    }
    context.font = font;
    // Only collapsible white space is a break point; a no-break space is not.
    for (const piece of text.match(/[ \t\n\r]+|[^ \t\n\r]+/g) ?? []) {
      if (/^[ \t\n\r]/.test(piece)) {
        if (open)
          words[words.length - 1].space = context.measureText(" ").width;
        open = false;
      } else {
        if (!open) {
          words.push({ text: "", width: 0, chars: 0, space: 0 });
          starts.push(offset);
          open = true;
        }
        const word = words[words.length - 1];
        word.text += piece;
        word.width += context.measureText(piece).width;
        word.chars += [...piece].length;
      }
      offset += piece.length;
    }
  }
  return { words, starts };
}

/** Extra room tried, in turn, when the browser wraps a line we thought fit. */
const SAFETY = [DEFAULT_LIMITS.safety, 5, 10];

export function EvenRag({
  className,
  children,
}: {
  className?: string;
  children: ReactNode;
}) {
  const ref = useRef<HTMLParagraphElement>(null);
  const [stored, setLayout] = useState<Layout | null>(null);
  const layout = stored?.source === children ? stored : null;
  const attempt = useRef(0);
  const measured = useRef("");
  const usable = supported(children);

  useLayoutEffect(() => {
    const paragraph = ref.current;
    const context = usable
      ? document.createElement("canvas").getContext("2d")
      : null;
    if (!paragraph || !context) return;

    const read = () => {
      // Computed width and canvas widths are both free of the --fit zoom.
      const style = getComputedStyle(paragraph);
      const column = parseFloat(style.width);
      if (!column) return undefined;
      const { words, starts } = measureWords(paragraph, context);
      const total = words.reduce((sum, word) => sum + word.width, 0);
      const signature = `${column}|${total.toFixed(2)}|${starts.join()}`;
      if (signature === measured.current) return undefined;
      measured.current = signature;
      attempt.current = 0;
      const lines = breakLines(words, column, parseFloat(style.fontSize), {
        ...DEFAULT_LIMITS,
        safety: SAFETY[0],
      });
      return { lines, words, starts, column, signature };
    };
    const toLayout = (next: NonNullable<ReturnType<typeof read>>) =>
      next.lines && {
        lines: next.lines,
        starts: next.lines.slice(0, -1).map((l) => next.starts[l.end + 1]),
        source: children,
        signature: next.signature,
      };

    const step = registerResizeStep({
      targets: [paragraph],
      read,
      // Committed in the same frame, so no frame shows the old breaks.
      write: (next) => flushSync(() => setLayout(toLayout(next))),
    });
    // The first measure is applied here, before the first paint.
    const first = read();
    if (first) setLayout(toLayout(first));

    return () => {
      step.destroy();
      measured.current = "";
    };
  }, [usable, children]);

  // The browser has the last word: if it wrapped anywhere we did not, allow
  // more room, and after that leave the paragraph plain.
  useLayoutEffect(() => {
    const paragraph = ref.current;
    if (!paragraph || !layout) return;
    const lineHeight = parseFloat(getComputedStyle(paragraph).lineHeight);
    const count = Math.round(paragraph.clientHeight / lineHeight);
    if (!count || count === layout.lines.length) return;
    const safety = SAFETY[++attempt.current];
    const context = document.createElement("canvas").getContext("2d")!;
    const { words, starts } = measureWords(paragraph, context);
    const style = getComputedStyle(paragraph);
    const lines =
      safety === undefined
        ? null
        : breakLines(
            words,
            parseFloat(style.width),
            parseFloat(style.fontSize),
            {
              ...DEFAULT_LIMITS,
              safety,
            },
          );
    setLayout(
      lines && {
        lines,
        starts: lines.slice(0, -1).map((l) => starts[l.end + 1]),
        source: layout.source,
        signature: layout.signature,
      },
    );
  }, [layout]);

  if (!usable) return <p className={className}>{children}</p>;

  return (
    <p ref={ref} className={className} data-even-rag={layout ? "" : undefined}>
      {renderLines(children, layout)}
    </p>
  );
}
