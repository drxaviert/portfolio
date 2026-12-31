import { describe, expect, it } from "vitest";
import {
  breakLines,
  DEFAULT_LIMITS,
  type Line,
  type Word,
} from "../even-rag/break-lines";
import {
  breakBeforeTightLinks,
  linkSizes,
  linesBetween,
  type PartedWord,
  type TightLinks,
} from "./tight-links";

const TIGHT: TightLinks = {
  size: 1.35,
  weight: 100,
  minGap: 0.7,
  minSize: 1.15,
};
const FONT = 16;
const CHAR = 8;
const SPACE = 4;

/** Words 8px a character; a link is written [like this], in several words or one. */
function set(text: string): { words: PartedWord[]; links: Element[] } {
  const words: PartedWord[] = [];
  const links: Element[] = [];
  let link: Element | null = null;
  for (const raw of text.split(" ")) {
    const parts: PartedWord["parts"] = [];
    for (const piece of raw.match(/\[|\]|[^[\]]+/g) ?? []) {
      if (piece === "[") links.push((link = document.createElement("a")));
      else if (piece === "]") link = null;
      else {
        const width = piece.length * CHAR;
        parts.push({ width, chars: piece.length, heavier: 0, link });
      }
    }
    const chars = parts.reduce((sum, part) => sum + part.chars, 0);
    words.push({
      text: raw.replace(/[[\]]/g, ""),
      width: chars * CHAR,
      chars,
      space: SPACE,
      parts,
      heavierSpace: 0,
    });
  }
  return { words, links };
}

const run = (text: string, column: number, tight = TIGHT) => {
  const { words, links } = set(text);
  const setLines = (some: Word[]) =>
    breakLines(some, column, FONT, DEFAULT_LIMITS);
  const chosen = breakBeforeTightLinks(words, column, FONT, tight, setLines);
  const plain = linesBetween(words, [], column, setLines)!;
  const sizes = (lines: Line[]) => {
    const all = linkSizes(words, lines, column, FONT, tight);
    return links.map((link) => all.get(link)!);
  };
  return {
    ...chosen,
    alone: setLines(words),
    before: sizes(plain),
    after: sizes(chosen.lines ?? plain),
    heads: (chosen.lines ?? plain).map((_, i, all) =>
      i ? words[all[i - 1].end + 1].text : words[0].text,
    ),
  };
};

describe("breakBeforeTightLinks", () => {
  // 22 characters and 3 spaces: 188px.
  const MAIL = "Say hello at [me@mail.com].";

  it("gives a link at the end of a full line a line of its own", () => {
    const { before, after, heads, breaks } = run(MAIL, 194);
    expect(before[0]).toBeLessThan(1.15);
    expect(breaks).toEqual([3]);
    expect(heads).toEqual(["Say", "me@mail.com."]);
    expect(after[0]).toBe(1.35);
  });

  it("leaves the paragraph exactly as it was when every link has room", () => {
    const { lines, breaks, alone } = run(MAIL, 400);
    expect(breaks).toEqual([]);
    expect(lines).toEqual(alone);
  });

  it("goes by the smallest size it is given", () => {
    const { before } = run(MAIL, 204);
    expect(before[0]).toBeGreaterThan(1.15);
    expect(before[0]).toBeLessThan(1.35);
    expect(run(MAIL, 204).breaks).toEqual([]);
    expect(run(MAIL, 204, { ...TIGHT, minSize: 1.34 }).breaks).toEqual([3]);
  });

  it("does not move a link that would be no larger on a new line", () => {
    // The link fills the column whichever line it is on.
    const { breaks } = run("At [abcdefghijklmnopqrstuvwxy].", 212);
    expect(breaks).toEqual([]);
  });

  it("never lets a line past the column, for every column width", () => {
    const text =
      "Previously I freelanced and worked at [Good Form Studio], [Bruce Mau Design], and [HUMANCONTACT]. Say hello at [me@mail.com].";
    for (let column = 150; column <= 700; column += 7) {
      const { lines, before, after, breaks } = run(text, column);
      for (const line of lines ?? []) {
        expect(line.width).toBeLessThanOrEqual(column + 1e-6);
      }
      if (!breaks.length) expect(after).toEqual(before);
    }
  });
});
