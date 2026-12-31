import { describe, expect, it } from "vitest";
import {
  fitSwell,
  gapBefore,
  solveLine,
  type LineGeometry,
  type LineItem,
  type SolveOptions,
} from "./solve-line";

const OPTIONS: SolveOptions = {
  size: 1.35,
  weight: 100,
  minGap: 0.7,
  fade: 128,
};

/** "at" "Good Form" "," "and" "Docebo" ".", letters 9px, spaces 4px. */
function line(min = -200, max = 800): LineGeometry {
  const items: LineItem[] = [];
  let left = 0;
  const word = (width: number) => {
    items.push({ left, width, letter: false });
    left += width;
  };
  const link = (letters: number) => {
    for (let i = 0; i < letters; i++) {
      items.push({ left, width: 9, heavier: 0.4, letter: true });
      left += 9;
    }
  };
  word(16);
  left += 4;
  link(9);
  word(4);
  left += 4;
  word(28);
  left += 4;
  link(6);
  word(4);
  return { items, min, max };
}
const FIRST = [1, 9] as const;
const SECOND = [12, 17] as const;
const END = 199;

/** Every letter of a link open, the others shut. */
const open = ([from, to]: readonly [number, number], by = 1) =>
  line().items.map((_, i) => (i >= from && i <= to ? by : 0));

const drawn = (
  geometry: LineGeometry,
  swell: number[],
  x: number,
  offset = 0,
  options = OPTIONS,
) => {
  const pose = solveLine(geometry, swell, { x, offset }, options);
  return geometry.items.map((item, i) => ({
    left: item.left + pose.shift[i],
    right: item.left + pose.shift[i] + pose.width[i],
    scale: pose.scale[i],
  }));
};

/** Every place in the first link the cursor can come in on. */
const entries = Array.from({ length: 81 }, (_, i) => 20 + i);

describe("solveLine", () => {
  it("is exactly at rest when nothing is open", () => {
    const pose = solveLine(
      line(),
      open(FIRST, 0),
      { x: 60, offset: 0 },
      OPTIONS,
    );
    expect(pose.shift.every((v) => v === 0)).toBe(true);
    expect(pose.scale.every((v) => v === 1)).toBe(true);
    expect(pose.weight.every((v) => v === 0)).toBe(true);
  });

  it("draws an open link at one size and weight, first letter to last", () => {
    const pose = solveLine(line(), open(FIRST), { x: 60, offset: 0 }, OPTIONS);
    for (let i = FIRST[0]; i <= FIRST[1]; i++) {
      expect(pose.scale[i]).toBeCloseTo(1.35, 6);
      expect(pose.weight[i]).toBe(100);
    }
    expect(pose.scale[0]).toBe(1);
    expect(pose.scale[SECOND[0]]).toBe(1);
  });

  it.each([
    ["the default", OPTIONS],
    ["the sliders' maximum", { ...OPTIONS, size: 1.8, weight: 300 }],
  ])("never overlaps, and keeps the spaces open, at %s", (_, options) => {
    const rest = line();
    for (const by of [0.1, 0.5, 1]) {
      for (const x of entries) {
        const boxes = drawn(rest, open(FIRST, by), x, 0, options);
        for (let i = 1; i < boxes.length; i++) {
          const now = boxes[i].left - boxes[i - 1].right;
          const before = gapBefore(rest.items, i);
          expect(now).toBeGreaterThanOrEqual(before * options.minGap - 1e-6);
          if (!before) expect(now).toBeCloseTo(0, 6);
        }
      }
    }
  });

  it("keeps the anchored letter where it is told to, both sides pushed out", () => {
    const boxes = drawn(line(), open(FIRST), 60.5);
    // 60.5 is the middle of the link's fifth letter.
    expect((boxes[5].left + boxes[5].right) / 2).toBeCloseTo(60.5, 6);
    expect(boxes[1].left).toBeLessThan(20);
    expect(boxes[9].right).toBeGreaterThan(101);
    expect(boxes[0].left).toBeLessThan(0);
    expect(boxes[11].left).toBeGreaterThan(109);

    const moved = drawn(line(), open(FIRST), 60.5, 12);
    expect((moved[5].left + moved[5].right) / 2).toBeCloseTo(72.5, 6);
  });

  it("covers the place it rested in, wherever the cursor came in", () => {
    for (const geometry of [line(), line(0, END + 60), line(-60, END)]) {
      for (const x of entries) {
        const boxes = drawn(geometry, open(FIRST), x);
        expect(boxes[FIRST[0]].left).toBeLessThanOrEqual(20 + 1e-6);
        expect(boxes[FIRST[1]].right).toBeGreaterThanOrEqual(101 - 1e-6);
      }
    }
  });

  it("sends the push to the other side when one is full", () => {
    // No margin on the left: the line's start cannot move out.
    const pinned = drawn(line(0, 800), open(FIRST), 98);
    const free = drawn(line(), open(FIRST), 98);
    expect(pinned[0].left).toBeGreaterThanOrEqual(-1e-6);
    expect(pinned[9].right).toBeGreaterThan(free[9].right + 5);
    expect(pinned[5].scale).toBeCloseTo(1.35, 6);
  });

  it("stays inside the line's limits, however little room there is", () => {
    for (const [min, max] of [
      [0, END],
      [-4, END + 4],
      [0, END + 200],
      [-200, END],
    ]) {
      for (const swell of [
        open(FIRST),
        open(SECOND),
        line().items.map(() => 1),
      ]) {
        for (const x of [...entries, 125, 150]) {
          for (const offset of [-15, 0, 15]) {
            const boxes = drawn(line(min, max), swell, x, offset);
            expect(boxes[0].left).toBeGreaterThanOrEqual(min - 1e-6);
            expect(boxes.at(-1)!.right).toBeLessThanOrEqual(max + 1e-6);
          }
        }
      }
    }
  });
});

describe("fitSwell", () => {
  it("is the full size where there is room for it", () => {
    expect(fitSwell(line(), ...FIRST, OPTIONS)).toBe(1);
  });

  it("is the largest size that fits where there is not", () => {
    const tight = line(-4, END + 4);
    const fit = fitSwell(tight, ...FIRST, OPTIONS);
    expect(fit).toBeGreaterThan(0.2);
    expect(fit).toBeLessThan(0.6);
    // Used as the target, it is what is drawn: nothing is scaled back again.
    const pose = solveLine(
      tight,
      open(FIRST, fit),
      { x: 60, offset: 0 },
      OPTIONS,
    );
    expect(pose.scale[3]).toBeCloseTo(1 + 0.35 * fit, 6);
  });

  it("is nothing in a full line of one link", () => {
    const items = Array.from({ length: 10 }, (_, i) => ({
      left: i * 9,
      width: 9,
      letter: true,
    }));
    expect(fitSwell({ items, min: 0, max: 90 }, 0, 9, OPTIONS)).toBeLessThan(
      0.001,
    );
  });
});
