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
  min: number;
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

/**
 * How far a block's lines may reach on each side: into the free margin, up to
 * `spill`, and stopping `clear` short of what ends it. That is whatever stands
 * beside the host, or the edge of the box that clips the page.
 */
export function freeSpan(
  block: HTMLElement,
  host: HTMLElement,
  frame: Frame,
  spill: number,
  clear: number,
): { min: number; max: number } {
  const box = block.getBoundingClientRect();
  let left = -Infinity;
  let right = Infinity;
  for (const other of host.parentElement?.children ?? []) {
    const rect = other.getBoundingClientRect();
    if (other === host || !rect.width || !rect.height) continue;
    if (rect.bottom <= box.top || rect.top >= box.bottom) continue;
    if (rect.right <= box.left) left = Math.max(left, rect.right);
    if (rect.left >= box.right) right = Math.min(right, rect.left);
  }
  for (let el = host.parentElement; el; el = el.parentElement) {
    if (getComputedStyle(el).overflowX === "visible") continue;
    const start = el.getBoundingClientRect().left + el.clientLeft * frame.zoom;
    left = Math.max(left, start);
    right = Math.min(right, start + el.clientWidth * frame.zoom);
    break;
  }
  const em = parseFloat(getComputedStyle(block).fontSize);
  const free = (space: number) =>
    Math.min(spill * em, Math.max(0, space / frame.zoom - clear * em));
  return {
    min: (box.left - frame.left) / frame.zoom - free(box.left - left),
    max: (box.right - frame.left) / frame.zoom + free(right - box.right),
  };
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
  peakWeight: number,
  { min, max }: { min: number; max: number },
): MeasuredBlock {
  const range = document.createRange();
  const context = document.createElement("canvas").getContext("2d");
  const advances = new Map<string, number>();
  const heavier = (text: string, style: CSSStyleDeclaration) => {
    if (!context || !peakWeight) return 0;
    const base = parseFloat(style.fontWeight) || 400;
    const key = `${base} ${text}`;
    let extra = advances.get(key);
    if (extra === undefined) {
      context.font = fontOf(style, base);
      const rest = context.measureText(text).width;
      context.font = fontOf(style, base + peakWeight);
      extra = context.measureText(text).width - rest;
      advances.set(key, extra);
    }
    return extra;
  };

  const lines: MeasuredLine[] = [];
  const blockStyle = getComputedStyle(block);
  const fontSize = parseFloat(blockStyle.fontSize);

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
      line = { items: [], top, bottom: top + height, min, max };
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
  const corner = block.getBoundingClientRect();
  return {
    fontSize,
    left: (corner.left - frame.left) / frame.zoom,
    top: (corner.top - frame.top) / frame.zoom,
    lines: lines.filter((line) => line.items.some((item) => item.letter)),
  };
}
