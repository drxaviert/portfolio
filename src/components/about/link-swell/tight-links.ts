import { createContext } from "react";
import type { Line, Word } from "../even-rag/break-lines";
import type { LinkSwellConfig } from "./config";
import { fitSize, type LineItem } from "./solve-line";

/** What decides whether a link is tight, and where it would start instead. */
export type TightLinks = Pick<
  LinkSwellConfig,
  "size" | "weight" | "minGap" | "minSize"
>;

/**
 * How a paragraph (EvenRag) learns that links with too little room are to start a
 * new line. Null, the default: it breaks its lines as it always has.
 */
export const TightLinksContext = createContext<TightLinks | null>(null);

/** A run of characters inside a word: part of one link, or of none. */
export type WordPart = {
  width: number;
  chars: number;
  /** Extra width at the weight links open to. */
  heavier: number;
  link: Element | null;
};
export type PartedWord = Word & {
  parts: WordPart[];
  /** The space after it at that weight, over the space at rest. */
  heavierSpace: number;
};

/** The first word of each link, in reading order. */
function linkStarts(words: PartedWord[]): Map<Element, number> {
  const starts = new Map<Element, number>();
  words.forEach((word, i) => {
    for (const { link } of word.parts) {
      if (link && !starts.has(link)) starts.set(link, i);
    }
  });
  return starts;
}

/** The size each link opens to on these lines (solve-line.ts). */
export function linkSizes(
  words: PartedWord[],
  lines: Line[],
  column: number,
  fontSize: number,
  { size, weight, minGap }: TightLinks,
): Map<Element, number> {
  const sizes = new Map<Element, number>();
  let from = 0;

  for (const { end, tracking, wordSpacing } of lines) {
    const items: LineItem[] = [];
    const spans = new Map<Element, { first: number; last: number }>();
    let left = 0;
    const add = (width: number, heavier: number, link: Element | null) => {
      if (link) {
        const span = spans.get(link);
        if (span) span.last = items.length;
        else spans.set(link, { first: items.length, last: items.length });
      }
      items.push({ left, width, heavier, letter: link !== null });
      left += width;
    };
    for (let i = from; i <= end; i++) {
      const { parts, space, heavierSpace } = words[i];
      for (const part of parts) {
        const width = part.width + part.chars * tracking * fontSize;
        add(width, part.heavier, part.link);
      }
      if (i === end) break;
      const gap = space + (tracking + wordSpacing) * fontSize;
      // A space inside a link is one of its letters; any other can give.
      const link = parts[parts.length - 1].link;
      if (link && words[i + 1].parts[0].link === link) {
        add(gap, heavierSpace, link);
      } else left += gap;
    }
    from = end + 1;

    for (const [link, { first, last }] of spans) {
      const fits = fitSize({ items, max: column }, first, last, size, {
        weight,
        minGap,
      });
      sizes.set(link, Math.min(fits, sizes.get(link) ?? size));
    }
  }
  return sizes;
}

/**
 * Breaks the paragraph so that no link opens below `minSize` for want of room: one
 * that would starts a new line, if it opens larger there. Links are taken in
 * reading order, since moving one moves those after it.
 */
export function breakBeforeTightLinks(
  words: PartedWord[],
  column: number,
  fontSize: number,
  tight: TightLinks,
  /** Breaks a run of words into lines, or into none when they fit on one. */
  setLines: (words: Word[]) => Line[] | null,
): { lines: Line[] | null; breaks: number[] } {
  const starts = linkStarts(words);
  const sizesOf = (lines: Line[]) =>
    linkSizes(words, lines, column, fontSize, tight);
  let breaks: number[] = [];
  let lines = linesBetween(words, breaks, column, setLines);
  if (!lines) return { lines: null, breaks };

  for (const [link, start] of starts) {
    const now = sizesOf(lines).get(link) ?? tight.size;
    const heads = [0, ...lines.map(({ end }) => end + 1)];
    if (now >= tight.minSize || heads.includes(start)) continue;
    const tried = [...breaks, start].sort((a, b) => a - b);
    const next = linesBetween(words, tried, column, setLines);
    if (!next || (sizesOf(next).get(link) ?? 0) <= now) continue;
    lines = next;
    breaks = tried;
  }
  return { lines: breaks.length ? lines : setLines(words), breaks };
}

/** Sets each run of words between breaks by itself, as one list of lines. */
export function linesBetween(
  words: Word[],
  breaks: number[],
  column: number,
  setLines: (words: Word[]) => Line[] | null,
): Line[] | null {
  const lines: Line[] = [];
  const edges = [0, ...breaks, words.length];
  for (let i = 1; i < edges.length; i++) {
    const run = words.slice(edges[i - 1], edges[i]);
    const width = run.reduce(
      (sum, word, k) =>
        sum + word.width + (k < run.length - 1 ? word.space : 0),
      0,
    );
    const several = setLines(run);
    // None, and yet too long for one: there is no legal way to set it.
    if (!several && width > column) return null;
    const set = several ?? [
      { end: run.length - 1, tracking: 0, wordSpacing: 0, width },
    ];
    for (const line of set) {
      lines.push({ ...line, end: line.end + edges[i - 1] });
    }
  }
  return lines;
}
