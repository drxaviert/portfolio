import { describe, expect, it } from "vitest";
import {
  breakLines,
  DEFAULT_LIMITS,
  type Line,
  type Word,
} from "./break-lines";

/* 8px per character at a 16px font. */
const words = (text: string): Word[] =>
  text.split(" ").map((w) => ({
    text: w,
    width: w.length * 8,
    chars: w.length,
    space: 4,
  }));

const TEXT =
  "Lately, I have been leaning back into creative coding and web work. Off the clock, I am probably creating interactive experiences, breaking hardware, or queuing up another ambient song.";

const set = (lines: Line[], list: Word[]) =>
  lines.map((l, i) =>
    list
      .slice(i ? lines[i - 1].end + 1 : 0, l.end + 1)
      .map((w) => w.text)
      .join(" "),
  );

/** Width of a line at the spacing it was given. */
function width(line: Line, list: Word[], from: number) {
  const run = list.slice(from, line.end + 1);
  const chars = run.reduce((n, w) => n + w.chars, run.length - 1);
  return (
    run.reduce((n, w, i) => n + w.width + (i ? run[i - 1].space : 0), 0) +
    chars * line.tracking * 16 +
    (run.length - 1) * line.wordSpacing * 16
  );
}

describe("breakLines", () => {
  const list = words(TEXT);

  it("keeps every word and never passes the column or the limits", () => {
    for (let column = 130; column <= 700; column += 7) {
      const lines = breakLines(list, column, 16);
      if (!lines) continue;
      expect(set(lines, list).join(" ")).toBe(TEXT);
      lines.forEach((line, i) => {
        const w = width(line, list, i ? lines[i - 1].end + 1 : 0);
        expect(w).toBeCloseTo(line.width, 6);
        expect(w).toBeLessThanOrEqual(column - DEFAULT_LIMITS.safety + 1e-6);
        expect(Math.abs(line.tracking)).toBeLessThanOrEqual(0.01 + 1e-9);
        expect(Math.abs(line.wordSpacing)).toBeLessThanOrEqual(
          (0.05 * 4) / 16 + 1e-9,
        );
      });
    }
  });

  it("is more even than first-fit", () => {
    const spread = (values: number[]) => {
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      return Math.sqrt(
        values.reduce((a, b) => a + (b - mean) ** 2, 0) / values.length,
      );
    };
    const greedy = (column: number) => {
      const widths: number[] = [];
      let x = 0;
      for (const w of list) {
        const next = x ? x + 4 + w.width : w.width;
        if (x && next > column) {
          widths.push(x);
          x = w.width;
        } else x = next;
      }
      return widths;
    };
    let ours = 0;
    let theirs = 0;
    for (let column = 280; column <= 600; column += 10) {
      const lines = breakLines(list, column, 16)!;
      ours += spread(lines.slice(0, -1).map((l) => l.width));
      theirs += spread(greedy(column));
    }
    expect(ours).toBeLessThan(theirs * 0.6);
  });

  it("does not leave a lone 'a' or 'I' at a line end when it can move", () => {
    // First-fit puts "a" at the end of line one here (column 116).
    const short = words("before noon a quick brown walk");
    const lines = breakLines(short, 116, 16)!;
    for (const line of set(lines, short).slice(0, -1))
      expect(line).not.toMatch(/ a$/);
  });

  it("leaves short paragraphs and oversized words alone", () => {
    expect(breakLines(words("One short line."), 500, 16)).toBeNull();
    expect(
      breakLines(words("see chao@dattran.design now"), 100, 16),
    ).toBeNull();
    expect(breakLines([], 500, 16)).toBeNull();
  });

  it("does not add lines over first-fit", () => {
    const lines = breakLines(list, 500, 16)!;
    expect(lines.length).toBeLessThanOrEqual(3);
  });
});

describe("room held after a word (link-room.tsx)", () => {
  const HOLD = 60;
  const holding = (at: number) =>
    words(TEXT).map((w, i) => (i === at ? { ...w, hold: HOLD } : w));

  it("is free on the word's own line, at every column width", () => {
    for (const at of [3, 11, 20, words(TEXT).length - 1]) {
      const list = holding(at);
      for (let column = 180; column <= 700; column += 7) {
        const lines = breakLines(list, column, 16);
        if (!lines) continue;
        const line = lines.findIndex(({ end }) => end >= at);
        const from = line ? lines[line - 1].end + 1 : 0;
        const upTo = { ...lines[line], end: at };
        expect(width(upTo, list, from) + HOLD).toBeLessThanOrEqual(column);
      }
    }
  });

  it("breaks a paragraph that fits on one line but not with its room", () => {
    const list = words("Say hello at me@mail.com.");
    const last = list.length - 1;
    expect(breakLines(list, 210, 16)).toBeNull();
    list[last].hold = HOLD;
    expect(breakLines(list, 210, 16)).toHaveLength(2);
    expect(breakLines(list, 260, 16)).toBeNull();
  });
});
