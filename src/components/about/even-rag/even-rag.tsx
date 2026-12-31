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
  Children,
  cloneElement,
  Fragment,
  isValidElement,
  useContext,
  useLayoutEffect,
  useRef,
  useState,
  type ReactElement,
  type ReactNode,
} from "react";
import { flushSync } from "react-dom";
import { registerResizeStep } from "@/lib/resize-step";
import {
  breakBeforeTightLinks,
  linesBetween,
  TightLinksContext,
  type PartedWord,
  type TightLinks,
} from "../link-swell/tight-links";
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

/**
 * `Children.toArray` throughout, not `Array.isArray`: a server component's
 * element can reach the client as a lazy reference, and toArray unwraps it.
 */
function supported(node: ReactNode): boolean {
  return Children.toArray(node).every(
    (child) =>
      typeof child !== "object" ||
      (isValidElement(child) &&
        typeof child.type === "string" &&
        INLINE.has(child.type) &&
        supported((child as InlineElement).props.children)),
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
    return Children.toArray(node).map((child, index) => {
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
  /** The wght to also measure link text at, for how far it can open. */
  heavy = 0,
): { words: PartedWord[]; starts: number[] } {
  const words: PartedWord[] = [];
  const starts: number[] = [];
  const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT);
  let offset = 0;
  let open = false;
  let parent: Element | null = null;
  let font = "";
  let heavyFont = "";
  let link: Element | null = null;
  const widthOf = (text: string) => context.measureText(text).width;
  const heavierBy = (text: string, width: number) => {
    if (!heavy || !link) return 0;
    context.font = heavyFont;
    const heavier = widthOf(text) - width;
    context.font = font;
    return heavier;
  };

  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.nodeValue ?? "";
    if (node.parentElement !== parent) {
      parent = node.parentElement!;
      const style = getComputedStyle(parent);
      font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
      heavyFont = `${style.fontStyle} ${heavy} ${style.fontSize} ${style.fontFamily}`;
      link = parent.closest("a");
    }
    context.font = font;
    // Only collapsible white space is a break point; a no-break space is not.
    for (const piece of text.match(/[ \t\n\r]+|[^ \t\n\r]+/g) ?? []) {
      if (/^[ \t\n\r]/.test(piece)) {
        if (open) {
          const word = words[words.length - 1];
          word.space = widthOf(" ");
          word.heavierSpace = heavierBy(" ", word.space);
        }
        open = false;
      } else {
        if (!open) {
          words.push({
            text: "",
            width: 0,
            chars: 0,
            space: 0,
            parts: [],
            heavierSpace: 0,
          });
          starts.push(offset);
          open = true;
        }
        const word = words[words.length - 1];
        word.text += piece;
        const width = widthOf(piece);
        const chars = [...piece].length;
        word.width += width;
        word.chars += chars;
        word.parts.push({
          width,
          chars,
          heavier: heavierBy(piece, width),
          link,
        });
      }
      offset += piece.length;
    }
  }
  return { words, starts };
}

/** Whether any of the element can be seen: nothing above it hides it. */
function visible(element: Element): boolean {
  for (let el: Element | null = element; el; el = el.parentElement) {
    const style = getComputedStyle(el);
    if (style.visibility === "hidden" || parseFloat(style.opacity) < 0.01)
      return false;
  }
  return true;
}

/** The text the paragraph will hold, as `textContent` reads it. */
function plainText(node: ReactNode): string {
  return Children.toArray(node)
    .map((child) =>
      typeof child === "object"
        ? plainText((child as InlineElement).props.children)
        : String(child),
    )
    .join("");
}

/**
 * Whether these words are on screen as a plain paragraph right now. Asked while
 * a new one first renders: then it is the server's HTML, which React either
 * hydrates or (inside the drawer) throws away and renders again.
 */
function onScreenAsPlain(text: string): boolean {
  if (typeof document === "undefined") return false;
  return Array.from(document.querySelectorAll("p:not([data-even-rag])")).some(
    (p) => p.textContent === text && visible(p),
  );
}

/** Extra room tried, in turn, when the browser wraps a line we thought fit. */
const SAFETY = [DEFAULT_LIMITS.safety, 5, 10];

/**
 * The paragraph's lines, or null to leave it as the browser sets it. With `tight`,
 * links with too little room to open may start a new line; `breaks` holds the
 * paragraph to ones already chosen.
 */
function chooseLines(
  words: PartedWord[],
  column: number,
  fontSize: number,
  safety: number,
  tight: TightLinks | null,
  breaks: number[] | null,
): { lines: Line[] | null; breaks: number[] } {
  const setLines = (run: Word[]) =>
    breakLines(run, column, fontSize, { ...DEFAULT_LIMITS, safety });
  if (!tight) return { lines: setLines(words), breaks: [] };
  if (!breaks)
    return breakBeforeTightLinks(words, column, fontSize, tight, setLines);
  return {
    lines: breaks.length
      ? linesBetween(words, breaks, column, setLines)
      : setLines(words),
    breaks,
  };
}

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
  const tight = useContext(TightLinksContext);
  const tightWas = useRef(tight);
  /** The words a tight link has been given a new line at. */
  const breaks = useRef<number[]>([]);
  const usable = supported(children);
  const [replacesPlain] = useState(
    () => usable && onScreenAsPlain(plainText(children)),
  );

  useLayoutEffect(() => {
    const paragraph = ref.current;
    const context = usable
      ? document.createElement("canvas").getContext("2d")
      : null;
    if (!paragraph || !context) return;

    /* Visible text never re-breaks by itself. A paragraph already on screen as
       plain text (server HTML, a slow script, a late font) stays plain until
       its column changes width or it is mounted again. */
    let mounting = true;
    let held = false;
    // Someone turned the rule on or off (dev only): that is asked for.
    let asked = tightWas.current !== tight;
    tightWas.current = tight;
    let lastColumn = 0;

    const read = () => {
      // Computed width and canvas widths are both free of the --fit zoom.
      const style = getComputedStyle(paragraph);
      const column = parseFloat(style.width);
      if (!column) return undefined;
      const resized = lastColumn > 0 && Math.abs(column - lastColumn) > 0.5;
      lastColumn = column;
      if (resized) held = false;
      else if (held) return undefined;
      const { words, starts } = measureWords(paragraph, context, tight?.weight);
      const total = words.reduce((sum, word) => sum + word.width, 0);
      const signature = `${column}|${total.toFixed(2)}|${starts.join()}`;
      if (signature === measured.current) return undefined;
      // A new paragraph's first pass runs before it is painted; it may still
      // be taking the place of plain text the reader has seen.
      held =
        !resized &&
        !asked &&
        (replacesPlain || !mounting) &&
        !paragraph.hasAttribute("data-even-rag") &&
        visible(paragraph);
      if (held) return undefined;
      measured.current = signature;
      attempt.current = 0;
      // A new line makes the paragraph taller, so in front of a reader it is only
      // decided again when the column changes. A late font can still change how
      // many lines the text on either side of it takes: not to ship as it is.
      const decide =
        !tight || mounting || resized || asked || !visible(paragraph);
      asked = false;
      const chosen = chooseLines(
        words,
        column,
        parseFloat(style.fontSize),
        SAFETY[0],
        tight,
        decide ? null : breaks.current,
      );
      breaks.current = chosen.breaks;
      const { lines } = chosen;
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
    mounting = false;
    if (first) setLayout(toLayout(first));

    return () => {
      step.destroy();
      measured.current = "";
    };
  }, [usable, children, replacesPlain, tight]);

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
        : chooseLines(
            words,
            parseFloat(style.width),
            parseFloat(style.fontSize),
            safety,
            tight,
            breaks.current,
          ).lines;
    setLayout(
      lines && {
        lines,
        starts: lines.slice(0, -1).map((l) => starts[l.end + 1]),
        source: layout.source,
        signature: layout.signature,
      },
    );
  }, [layout, tight]);

  if (!usable) return <p className={className}>{children}</p>;

  return (
    <p ref={ref} className={className} data-even-rag={layout ? "" : undefined}>
      {renderLines(children, layout)}
    </p>
  );
}
