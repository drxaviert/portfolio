import { describe, expect, it } from "vitest";
import {
  carryWidths,
  type FocusRow,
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

describe("pointedAt", () => {
  it("never changes its mind about a pointer that stays", () => {
    for (const it of rows) {
      for (let x = 0; x < 1024; x += 1) {
        for (const from of [null, ...it.cells.keys()]) {
          const first = pointedAt(it, from, x);
          expect(first).not.toBeNull();
          expect(pointedAt(it, first, x)).toBe(first);
        }
      }
    }
  });

  it("means nothing outside the row", () => {
    expect(pointedAt(row(3), null, -20)).toBeNull();
    expect(pointedAt(row(3), 2, 1050)).toBeNull();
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
