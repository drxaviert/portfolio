import { describe, expect, it } from "vitest";
import { rowLengths, tileRows } from "./tile-rows";

describe("tileRows", () => {
  it.each([
    [0, []],
    [1, [1]],
    [2, [2]],
    [3, [3]],
    [4, [2, 2]],
    [5, [2, 3]],
    [6, [3, 3]],
    [7, [2, 3, 2]],
    [8, [3, 2, 3]],
    [19, [2, 3, 2, 3, 2, 3, 2, 2]],
    [20, [2, 3, 2, 3, 2, 3, 2, 3]],
    [21, [3, 2, 3, 2, 3, 2, 3, 3]],
  ])("lays out %i items", (count, rows) => {
    expect(tileRows(count)).toEqual(rows);
  });

  it("fills every row and repeats a kind at most once, at the end", () => {
    for (let count = 2; count <= 120; count += 1) {
      const rows = tileRows(count);
      expect(rows.reduce((a, b) => a + b, 0)).toBe(count);
      expect(rows.every((row) => row === 2 || row === 3)).toBe(true);
      rows.slice(1, -1).forEach((row, n) => expect(row).not.toBe(rows[n]));
    }
  });

  it("tells each item its row's length", () => {
    expect(rowLengths(5)).toEqual([2, 2, 3, 3, 3]);
    expect(rowLengths(1)).toEqual([1]);
  });
});
