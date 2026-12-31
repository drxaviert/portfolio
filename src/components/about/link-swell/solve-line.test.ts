import { describe, expect, it } from "vitest";
import {
  falloff,
  solveLine,
  type LineGeometry,
  type LineItem,
  type SolveOptions,
} from "./solve-line";

const OPTIONS: SolveOptions = {
  peak: 1.35,
  weight: 100,
  minGap: 0.6,
  radius: 48,
  push: 128,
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

const drawn = (geometry: LineGeometry, x: number, options = OPTIONS) => {
  const pose = solveLine(geometry, { x, strength: 1 }, options);
  return geometry.items.map((item, i) => ({
    left: item.left + pose.shift[i],
    right: item.left + pose.shift[i] + pose.width[i],
  }));
};

/** Every place the cursor can be, a bit past both ends. */
const sweep = Array.from({ length: 600 }, (_, i) => i * 0.5 - 60);

describe("falloff", () => {
  it("is full under the cursor, gone at the radius, the same on both sides", () => {
    expect(falloff(0, 48)).toBe(1);
    expect(falloff(48, 48)).toBe(0);
    expect(falloff(500, 48)).toBe(0);
    expect(falloff(-20, 48)).toBe(falloff(20, 48));
  });
});

describe("solveLine", () => {
  it("is exactly at rest when flat or out of reach", () => {
    const rest = line();
    for (const lens of [
      { x: 60, strength: 0 },
      { x: -400, strength: 1 },
    ]) {
      const pose = solveLine(rest, lens, OPTIONS);
      expect(pose.shift.every((v) => v === 0)).toBe(true);
      expect(pose.scale.every((v) => v === 1)).toBe(true);
      expect(pose.weight.every((v) => v === 0)).toBe(true);
    }
  });

  it("reaches the peak on the letter under the cursor", () => {
    const pose = solveLine(line(), { x: 60.5, strength: 1 }, OPTIONS);
    expect(Math.max(...pose.scale)).toBeCloseTo(1.35, 2);
    expect(Math.max(...pose.weight)).toBe(100);
  });

  it.each([
    ["the default", OPTIONS],
    ["the sliders' maximum", { ...OPTIONS, peak: 1.8, weight: 300, push: 8 }],
  ])("never overlaps, and keeps the spaces open, at %s", (_, options) => {
    const rest = line();
    for (const x of sweep) {
      const boxes = drawn(rest, x, options);
      for (let i = 1; i < boxes.length; i++) {
        const before =
          rest.items[i].left - rest.items[i - 1].left - rest.items[i - 1].width;
        const now = boxes[i].left - boxes[i - 1].right;
        expect(now).toBeGreaterThanOrEqual(before * options.minGap - 1e-6);
        // Letters, and a full stop on a link, stay joined.
        if (before === 0) expect(now).toBeCloseTo(0, 6);
      }
    }
  });

  it("leaves what is under the cursor under it", () => {
    const rest = line();
    for (const x of sweep) {
      const i = rest.items.findIndex(
        (item) => item.left <= x && x < item.left + item.width,
      );
      if (i < 0) continue;
      const box = drawn(rest, x)[i];
      expect(box.left).toBeLessThanOrEqual(x + 1e-6);
      expect(box.right).toBeGreaterThanOrEqual(x - 1e-6);
    }
  });

  it("moves without a jump as the cursor crosses every edge", () => {
    for (const rest of [line(), line(-4, 170), line(0, 148)]) {
      let last: { left: number }[] | null = null;
      for (const x of sweep) {
        const boxes = drawn(rest, x);
        last?.forEach(({ left }, i) => {
          expect(Math.abs(boxes[i].left - left)).toBeLessThan(1);
        });
        last = boxes;
      }
    }
  });

  it("fades the push out along the line", () => {
    const rest = line();
    const { shift } = solveLine(rest, { x: 60, strength: 1 }, OPTIONS);
    const comma = shift[10];
    const and = shift[11];
    const docebo = shift[12];
    expect(comma).toBeGreaterThan(and);
    expect(and).toBeGreaterThan(docebo);
    expect(docebo).toBeGreaterThan(0);
    expect(shift[0]).toBeLessThan(0);
  });

  it("stays inside the line's limits, shrinking the swell when it must", () => {
    const end = line().items.at(-1)!;
    const right = end.left + end.width;
    for (const [min, max] of [
      [0, right],
      [-8, right + 8],
      [0, right + 200],
      [-200, right],
    ]) {
      for (const x of sweep) {
        const boxes = drawn(line(min, max), x);
        expect(boxes[0].left).toBeGreaterThanOrEqual(min - 1e-6);
        expect(boxes.at(-1)!.right).toBeLessThanOrEqual(max + 1e-6);
      }
    }
  });

  it("has nowhere to grow in a full line of one link", () => {
    const items = Array.from({ length: 10 }, (_, i) => ({
      left: i * 9,
      width: 9,
      letter: true,
    }));
    const pose = solveLine(
      { items, min: 0, max: 90 },
      { x: 45, strength: 1 },
      OPTIONS,
    );
    expect(pose.scale.every((v) => v === 1)).toBe(true);
  });
});
