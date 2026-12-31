import type { LineItem } from "./solve-line";

/** One drawn piece of a line, and where its characters are in the DOM. */
export type MeasuredItem = LineItem & {
  text: string;
  top: number;
  height: number;
  link: HTMLElement | null;
  letterSpacing: string;
  node: Text;
  start: number;
  end: number;
};

export type MeasuredLine = {
  items: MeasuredItem[];
  top: number;
  bottom: number;
  /** The text column's right edge. */
  max: number;
};

export type MeasuredBlock = {
  fontSize: number;
  /** The block's own corner. */
  left: number;
  top: number;
  /** Lines that hold any part of a link; the others are never touched. */
  lines: MeasuredLine[];
};

/** Kept clear at the column's edge (px), for what glyph widths round to. */
const HAIR = 0.2;

/** Where a rect is in the layer's own px, whatever the page's zoom. */
export type Frame = { left: number; top: number; zoom: number };

function graphemes(text: string): string[] {
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    return Array.from(
      new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text),
      (part) => part.segment,
    );
  }
  return Array.from(text);
}

/** The letter-spacing in a letter's width, and for a space the word-spacing. */
function spacingOf(text: string, style: CSSStyleDeclaration): number {
  const px = (value: string) => parseFloat(value) || 0;
  return px(style.letterSpacing) + (text.trim() ? 0 : px(style.wordSpacing));
}

function fontOf(style: CSSStyleDeclaration, weight: number): string {
  return `${style.fontStyle} ${weight} ${style.fontSize} ${style.fontFamily}`;
}

/**
 * Reads where every letter of the links, and every word around them, rests.
 * Ranges, so nothing is inserted into the text to measure it.
 */
export function measureBlock(
  block: HTMLElement,
  selector: string,
  frame: Frame,
  /** The wght the links open to. */
  weight: number,
): MeasuredBlock {
  const range = document.createRange();
  const context = document.createElement("canvas").getContext("2d");
  const advances = new Map<string, number>();
  const heavier = (text: string, style: CSSStyleDeclaration) => {
    const base = parseFloat(style.fontWeight) || 400;
    if (!context || weight <= base) return 0;
    const key = `${base} ${text}`;
    let extra = advances.get(key);
    if (extra === undefined) {
      context.font = fontOf(style, base);
      const rest = context.measureText(text).width;
      context.font = fontOf(style, weight);
      extra = context.measureText(text).width - rest;
      advances.set(key, extra);
    }
    return extra;
  };

  const lines: MeasuredLine[] = [];
  const blockStyle = getComputedStyle(block);
  const fontSize = parseFloat(blockStyle.fontSize);
  const corner = block.getBoundingClientRect();
  const max =
    (corner.right - frame.left) / frame.zoom -
    parseFloat(blockStyle.paddingRight) -
    parseFloat(blockStyle.borderRightWidth) -
    HAIR;

  const add = (
    node: Text,
    start: number,
    end: number,
    link: HTMLElement | null,
    style: CSSStyleDeclaration,
  ) => {
    range.setStart(node, start);
    range.setEnd(node, end);
    const rects = Array.from(range.getClientRects()).filter((r) => r.width);
    if (!rects.length) return;
    const text = node.data.slice(start, end);
    // A word broken over two lines is placed character by character.
    if (rects.some((r) => Math.abs(r.top - rects[0].top) > r.height / 2)) {
      const parts = graphemes(text);
      if (parts.length > 1) {
        let at = start;
        for (const part of parts) {
          add(node, at, at + part.length, link, style);
          at += part.length;
        }
        return;
      }
    }
    const rect = rects[0];
    const top = (rect.top - frame.top) / frame.zoom;
    const height = rect.height / frame.zoom;
    const item: MeasuredItem = {
      left: (rect.left - frame.left) / frame.zoom,
      width: (rects[rects.length - 1].right - rect.left) / frame.zoom,
      heavier: link ? heavier(text, style) : 0,
      spacing: link ? spacingOf(text, style) : 0,
      letter: link !== null,
      text,
      top,
      height,
      link,
      letterSpacing: style.letterSpacing,
      node,
      start,
      end,
    };
    let line = lines.find((l) => Math.abs(l.top - top) < height / 2);
    if (!line) {
      line = { items: [], top, bottom: top + height, max };
      lines.push(line);
    }
    line.items.push(item);
    line.bottom = Math.max(line.bottom, top + height);
  };

  const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  for (let next = walker.nextNode(); next; next = walker.nextNode()) {
    const node = next as Text;
    const parent = node.parentElement!;
    const link = parent.closest<HTMLElement>(selector);
    const style = getComputedStyle(parent);
    let at = 0;
    const pieces = link
      ? graphemes(node.data)
      : (node.data.match(/[ \t\n\r]+|[^ \t\n\r]+/g) ?? []);
    for (const piece of pieces) {
      if (link || /[^ \t\n\r]/.test(piece)) {
        add(node, at, at + piece.length, link, style);
      }
      at += piece.length;
    }
  }

  for (const line of lines) {
    line.items.sort((a, b) => a.left - b.left);
    // The space a link wraps at hangs past the line's end, with no underline.
    while (line.items.length && !line.items.at(-1)!.text.trim()) {
      line.items.pop();
    }
  }
  return {
    fontSize,
    left: (corner.left - frame.left) / frame.zoom,
    top: (corner.top - frame.top) / frame.zoom,
    lines: lines.filter((line) => line.items.some((item) => item.letter)),
  };
}
