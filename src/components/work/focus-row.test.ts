import { describe, expect, it } from "vitest";
import {
  carryWidths,
  type FocusRow,
  grownWindow,
  pointedAt,
  rateFor,
  spring,
  startsOf,
  windowsOf,
} from "./focus-row";

const GROW = 16 / 9 / (7 / 5);
const row = (count: number, width = 1024, gap = 12): FocusRow => {
  const cell = (width - (count - 1) * gap) / count;
  return {
    top: 0,
    bottom: 300,
    cells: Array(count).fill(cell),
    pictures: Array(count).fill(count === 1 ? cell : cell * GROW),
    gap,
  };
};
const total = (widths: readonly number[]) => widths.reduce((a, b) => a + b, 0);
const rows = [row(2), row(3)];

describe("windowsOf", () => {
  it("opens one to its whole picture inside the same width", () => {
    for (const it of rows) {
      it.cells.forEach((cell, open) => {
        const widths = windowsOf(it, open);
        expect(widths[open]).toBeCloseTo(it.pictures[open]);
        expect(total(widths)).toBeCloseTo(total(it.cells));
        widths.forEach((width, n) => {
          if (n !== open) expect(width).toBeLessThan(cell);
        });
      });
      expect(windowsOf(it, null)).toEqual(it.cells);
    }
  });

  it("leaves a row of one alone", () => {
    expect(windowsOf(row(1), 0)).toEqual(row(1).cells);
  });
});

describe("grownWindow", () => {
  const picture = { width: 640, height: 360 };
  /** The outline and the picture's box, from the window's corner. */
  const painted = (w: number, left: number, x: number, y: number) => {
    const it = grownWindow(picture, w, left, { x, y });
    return {
      ...it,
      sides: [it.x + it.start * it.scale, it.x + it.end * it.scale],
      ends: [it.y, it.y + picture.height * it.scale],
    };
  };

  it("is the plain window for a card that has not grown", () => {
    expect(grownWindow(picture, 504, 68, { x: 0, y: 0 })).toEqual({
      x: -68,
      y: -0,
      scale: 1,
      start: 68,
      end: 572,
    });
  });

  it("moves each edge out by its own length, whatever the window shows", () => {
    for (const [w, left] of [
      [640, 0],
      [504, 0],
      [504, 68],
      [504, 136],
      [360, 252],
    ]) {
      const { sides, ends, start, end } = painted(w, left, 2.5, 5);
      expect(sides[0]).toBeCloseTo(-2.5);
      expect(sides[1]).toBeCloseTo(w + 2.5);
      expect(ends[0]).toBeCloseTo(-5);
      expect(ends[1]).toBeCloseTo(365);
      // The picture covers it, to the last corner.
      expect(start).toBeGreaterThanOrEqual(0);
      expect(end).toBeLessThanOrEqual(picture.width);
    }
  });

  it("survives a frame that has no size", () => {
    const none = { width: 0, height: 0 };
    expect(grownWindow(none, 0, 0, { x: 2.5, y: 5 }).scale).toBe(1);
  });
});

describe("pointedAt", () => {
  const frame = 1 / 60;
  /** One frame of a row that is heading for `open`. */
  const step = (
    it: FocusRow,
    open: number | null,
    widths: number[],
    speeds: number[],
  ) => {
    const to = windowsOf(it, open);
    const rate = rateFor(open === null ? 400 : 300);
    const next = widths.map((w, n) => spring(w, speeds[n], to[n], frame, rate));
    return [next.map(([w]) => w), next.map(([, v]) => v)] as const;
  };

  it("is the tile that is seen there, on every pixel of a row at rest", () => {
    for (const it of rows) {
      for (const open of [null, ...it.cells.keys()]) {
        const widths = windowsOf(it, open);
        const starts = startsOf(widths, it.gap);
        starts.forEach((start, n) => {
          for (const x of [start, start + widths[n] / 2, start + widths[n] - 1])
            expect(pointedAt(it, open, widths, x, 0)).toBe(n);
        });
      }
    }
  });

  it("settles in one change under a still or trembling pointer, whatever the row was doing", () => {
    for (const it of rows) {
      for (let x = 6; x < 1018; x += 4) {
        for (const before of [null, ...it.cells.keys()]) {
          for (const then of [null, ...it.cells.keys()]) {
            // Interrupted twice, a few frames in, and then the pointer lands.
            let widths = [...it.cells];
            let speeds = widths.map(() => 0);
            for (let n = 0; n < 6; n += 1)
              [widths, speeds] = step(it, before, widths, speeds).map((a) => [
                ...a,
              ]);
            for (let n = 0; n < 4; n += 1)
              [widths, speeds] = step(it, then, widths, speeds).map((a) => [
                ...a,
              ]);

            let open = then;
            let from: number | null = null;
            let changes = 0;
            for (let n = 0; n < 40; n += 1) {
              const at = x + [0, 5, -5, 2, -3][n % 5];
              const found = pointedAt(it, open, widths, at, from);
              if (found !== open) {
                open = found;
                from = at;
                changes += 1;
              }
              [widths, speeds] = step(it, open, widths, speeds).map((a) => [
                ...a,
              ]);
            }
            expect(changes, `${x} ${before} ${then}`).toBeLessThan(2);
            expect(pointedAt(it, null, widths, x, null)).toBe(open);
          }
        }
      }
    }
  });

  it("hands over at the edge the pointer sees itself cross, mid-move", () => {
    const it = row(2);
    // The second has only begun to open: its edge is still near the middle.
    const [widths] = step(it, 1, [...it.cells], [0, 0]);
    const edge = startsOf(widths, it.gap)[1];
    expect(pointedAt(it, 1, widths, edge - 20, edge + 10)).toBe(0);
    // The same place, but the edge is what moved.
    expect(pointedAt(it, 1, widths, edge - 20, edge - 20)).toBe(1);
    expect(pointedAt(it, 1, widths, edge - 20, edge - 60)).toBe(1);
  });

  it("means nothing outside the row, and holds an open tile a gap longer", () => {
    const it = row(3);
    expect(pointedAt(it, null, it.cells, -8, null)).toBeNull();
    const open = windowsOf(it, 0);
    expect(pointedAt(it, 0, open, -8, 0)).toBe(0);
    expect(pointedAt(it, 0, open, -20, 0)).toBeNull();
    expect(pointedAt(it, 2, windowsOf(it, 2), 1050, 1000)).toBeNull();
  });
});

describe("spring", () => {
  it("keeps the row's width through any interruption, without overshoot", () => {
    for (const it of rows) {
      let widths = [...it.cells];
      let speeds = widths.map(() => 0);
      for (const [open, steps] of [
        [0, 9],
        [1, 5],
        [null, 3],
        [it.cells.length - 1, 200],
      ] as const) {
        const to = windowsOf(it, open);
        const rate = rateFor(open === null ? 400 : 300);
        for (let n = 0; n < steps; n += 1) {
          const next = widths.map((w, k) =>
            spring(w, speeds[k], to[k], n % 3 ? 1 / 60 : 0.05, rate),
          );
          widths = next.map(([w]) => w);
          speeds = next.map(([, v]) => v);
          expect(total(widths)).toBeCloseTo(total(it.cells));
          widths.forEach((w) => expect(w).toBeLessThan(it.pictures[0] + 0.01));
        }
      }
      windowsOf(it, it.cells.length - 1).forEach((w, n) =>
        expect(widths[n]).toBeCloseTo(w, 1),
      );
    }
  });
});

describe("rateFor", () => {
  /** Share of the way done after `ms`, in frames of 1/120s. */
  const after = (ms: number, rate: number) => {
    let [value, velocity] = [0, 0];
    for (let n = 0; n < Math.round(ms / (1000 / 120)); n += 1) {
      [value, velocity] = spring(value, velocity, 1, 1 / 120, rate);
    }
    return value;
  };

  it.each([300, 400])("is there, bar 1%%, after %ims", (ms) => {
    expect(after(ms, rateFor(ms))).toBeCloseTo(0.99, 3);
    expect(after(ms / 4, rateFor(ms))).toBeCloseTo(0.5, 1);
  });

  it("takes any duration a token could hold", () => {
    expect(Number.isFinite(rateFor(0))).toBe(true);
  });
});

describe("carryWidths", () => {
  const { cells } = row(2);

  it("gives a new tile what the known one leaves", () => {
    const widths = carryWidths(cells, [642, null]);
    expect(widths[0]).toBe(642);
    expect(total(widths)).toBeCloseTo(total(cells));
  });

  it("fills the row when tiles meet from different rows", () => {
    expect(total(carryWidths(cells, [642, 506]))).toBeCloseTo(total(cells));
    expect(carryWidths(cells, [null, null])).toEqual(cells);
  });

  it("lets a tile that is now alone open from where it was", () => {
    expect(carryWidths([642], [506])).toEqual([506]);
    expect(carryWidths([642], [null])).toEqual([642]);
  });
});

it("starts each window one gap after the last", () => {
  expect(startsOf([100, 50, 10], 12)).toEqual([0, 112, 174]);
});
