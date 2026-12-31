import { describe, expect, it } from "vitest";
import {
  fitSize,
  solveLine,
  type LineGeometry,
  type LineItem,
  type SolveOptions,
  type Swell,
} from "./solve-line";

const OPTIONS: SolveOptions = { weight: 300, tracking: 0, minGap: 0.7 };
const SIZE = 1.35;

/** "at" "Good Form" "," "and" "Docebo" ".", letters 9px, spaces 4px. */
function line(max = 800): LineGeometry {
  const items: LineItem[] = [];
  let left = 0;
  const word = (width: number) => {
    items.push({ left, width, letter: false });
    left += width;
  };
  const link = (letters: number) => {
    for (let i = 0; i < letters; i++) {
      items.push({ left, width: 9, heavier: 0.9, letter: true });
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
  return { items, max };
}
const FIRST = [1, 9] as const;
const SECOND = [12, 17] as const;
const END = 199;
/** What the line's three spaces can give: 4px each, down to 70%. */
const SPACES = 3 * 4 * 0.3;

type Part = readonly [number, number];
/** Links part-way open, each to its own size. */
const swells = (parts: { part: Part; open: number; size?: number }[]) =>
  line().items.map((_, i): Swell | null => {
    const at = parts.find(({ part }) => i >= part[0] && i <= part[1]);
    return at ? { open: at.open, size: at.size ?? SIZE } : null;
  });
const open = (part: Part, by = 1, size = SIZE) =>
  swells([{ part, open: by, size }]);

const drawn = (
  geometry: LineGeometry,
  s: (Swell | null)[],
  options = OPTIONS,
) => {
  const pose = solveLine(geometry, s, options);
  return geometry.items.map((item, i) => ({
    left: item.left + pose.shift[i],
    right: item.left + pose.shift[i] + pose.width[i],
  }));
};

/** Any state two links can be in, in and out of step with each other. */
const states = [0, 0.05, 0.3, 0.6, 0.95, 1, 1.02].flatMap((a) =>
  [0, 0.05, 0.5, 1].map((b) =>
    swells([
      { part: FIRST, open: a },
      { part: SECOND, open: b },
    ]),
  ),
);
const columns = [END, END + 0.4, END + 6, END + 25, END + 60, END + 300];

describe("solveLine", () => {
  it("is exactly at rest when nothing is open", () => {
    for (const s of [open(FIRST, 0), line().items.map(() => null)]) {
      const pose = solveLine(line(), s, OPTIONS);
      expect(pose.shift.every((v) => v === 0)).toBe(true);
      expect(pose.scale.every((v) => v === 1)).toBe(true);
      expect(pose.weight.every((v) => v === 0)).toBe(true);
    }
  });

  it("draws an open link at one size and weight, first letter to last", () => {
    const pose = solveLine(line(), open(FIRST), OPTIONS);
    for (let i = FIRST[0]; i <= FIRST[1]; i++) {
      expect(pose.scale[i]).toBeCloseTo(SIZE, 6);
      expect(pose.weight[i]).toBe(300);
    }
    expect(pose.scale[0]).toBe(1);
    expect(pose.scale[SECOND[0]]).toBe(1);
  });

  it("never leaves the column, however full the line and whatever is open", () => {
    for (const max of columns) {
      for (const s of states) {
        const boxes = drawn(line(max), s);
        expect(boxes[0].left).toBe(0);
        for (const box of boxes) {
          expect(box.left).toBeGreaterThanOrEqual(0);
          expect(box.right).toBeLessThanOrEqual(max + 0.02);
        }
      }
    }
  });

  it("never overlaps, and keeps every space readable", () => {
    for (const max of columns) {
      const { items } = line(max);
      for (const s of states) {
        const boxes = drawn(line(max), s);
        for (let i = 1; i < boxes.length; i++) {
          const now = boxes[i].left - boxes[i - 1].right;
          const rest = items[i].left - items[i - 1].left - items[i - 1].width;
          expect(now).toBeGreaterThanOrEqual(rest * OPTIONS.minGap - 1e-2);
          if (!rest) expect(now).toBeCloseTo(0, 6);
        }
      }
    }
  });

  it("grows into the line's empty end first, and leaves the spaces alone", () => {
    const boxes = drawn(line(), open(FIRST));
    const rest = line().items;
    expect(boxes[0].left).toBe(0);
    expect(boxes[1].left).toBe(rest[1].left);
    expect(boxes[11].left - boxes[10].right).toBeCloseTo(4, 6);
    expect(boxes.at(-1)!.right).toBeGreaterThan(END + 25);
  });

  it("then tightens the spaces, all of them alike", () => {
    const need = drawn(line(), open(FIRST)).at(-1)!.right - END;
    const boxes = drawn(line(END + need - SPACES / 2), open(FIRST));
    const gaps = [
      boxes[1].left - boxes[0].right,
      boxes[11].left - boxes[10].right,
      boxes[12].left - boxes[11].right,
    ];
    for (const gap of gaps) expect(gap).toBeCloseTo(4 * 0.85, 4);
    expect(boxes.at(-1)!.right).toBeCloseTo(END + need - SPACES / 2, 4);
  });

  it("covers the place a link rested in, so it cannot lose the cursor", () => {
    const { items } = line();
    for (const max of columns) {
      const size = fitSize(line(max), ...FIRST, SIZE, OPTIONS);
      if (size < 1) continue;
      for (const by of [0.1, 0.5, 1]) {
        const boxes = drawn(line(max), open(FIRST, by, size));
        expect(boxes[FIRST[0]].left).toBeLessThanOrEqual(items[1].left);
        expect(boxes[FIRST[1]].right).toBeGreaterThanOrEqual(
          items[9].left + 9 - 1e-6,
        );
      }
    }
  });

  it("moves without a jump as a link opens on a full line", () => {
    const size = fitSize(line(END + 25), ...FIRST, SIZE, OPTIONS);
    let last = drawn(line(END + 25), open(FIRST, 0, size));
    for (let by = 0; by <= 1; by += 0.01) {
      const boxes = drawn(line(END + 25), open(FIRST, by, size));
      boxes.forEach(({ left }, i) => {
        expect(Math.abs(left - last[i].left)).toBeLessThan(3);
      });
      last = boxes;
    }
  });
});

describe("tracking", () => {
  /** The same line, set 0.5px a letter loose or tight to even its edge. */
  const spaced = (spacing: number): LineGeometry => {
    let left = 0;
    let last = 0;
    const items = line().items.map((item) => {
      left += item.left - last;
      last = item.left + item.width;
      const width = item.width + (item.letter ? spacing : 0);
      const moved = {
        ...item,
        left,
        width,
        spacing: item.letter ? spacing : 0,
      };
      left += width;
      return moved;
    });
    return { items, max: 800 };
  };
  const tight = { ...OPTIONS, tracking: -0.32 };

  it("lets go of the line's own spacing: open, every line is set alike", () => {
    const widths = [-0.5, 0, 0.5].map(
      (spacing) => solveLine(spaced(spacing), open(FIRST), tight).width[3],
    );
    // 9px, 0.9 more at the weight, 0.32 less in tracking, all at 1.35x.
    for (const width of widths) {
      expect(width).toBeCloseTo((9 + 0.9 - 0.32) * 1.35, 6);
    }
  });

  it("starts from the resting width exactly", () => {
    for (const spacing of [-0.5, 0.5]) {
      const rest = spaced(spacing);
      const pose = solveLine(rest, open(FIRST, 0.0001), tight);
      expect(pose.width[3]).toBeCloseTo(rest.items[3].width, 2);
    }
  });

  it("counts the room it frees", () => {
    const full = line(END + 15);
    expect(fitSize(full, ...FIRST, 2, tight)).toBeGreaterThan(
      fitSize(full, ...FIRST, 2, OPTIONS),
    );
    const size = fitSize(full, ...FIRST, 2, tight);
    const boxes = drawn(full, open(FIRST, 1, size), tight);
    expect(boxes.at(-1)!.right).toBeCloseTo(END + 15, 2);
  });
});

describe("fitSize", () => {
  it("is the size asked for where there is room", () => {
    expect(fitSize(line(), ...FIRST, SIZE, OPTIONS)).toBe(SIZE);
  });

  it("gives up size, never weight, where there is not", () => {
    const tight = line(END + 15);
    const size = fitSize(tight, ...FIRST, SIZE, OPTIONS);
    // 81px of letters, 8.1 more in bold, in 81 + 15 + what the spaces give.
    expect(size).toBeCloseTo((81 + 15 + SPACES) / (81 + 8.1), 6);
    const pose = solveLine(tight, open(FIRST, 1, size), OPTIONS);
    expect(pose.weight[3]).toBe(300);
    expect(pose.scale[3]).toBeCloseTo(size, 6);
  });
});
