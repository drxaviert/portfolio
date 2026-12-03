import { describe, expect, it } from "vitest";
import { distribute, parseAspect } from "./masonry";

describe("distribute", () => {
  it("puts each item in the shortest column, leftmost on a tie", () => {
    // heights: 1, 2, 1, 1 -> col0:[0,3], col1:[1], col2:[2]
    expect(distribute([1, 0.5, 1, 1], 3)).toEqual([[0, 3], [1], [2]]);
  });

  it("keeps reading order inside every column", () => {
    const stacks = distribute(Array(9).fill(1), 3);
    expect(stacks).toEqual([
      [0, 3, 6],
      [1, 4, 7],
      [2, 5, 8],
    ]);
  });

  it("puts everything in one column when there is one", () => {
    expect(distribute([1, 2, 3], 1)).toEqual([[0, 1, 2]]);
  });

  it("leaves trailing columns empty when there are fewer items", () => {
    expect(distribute([1], 3)).toEqual([[0], [], []]);
  });
});

describe("parseAspect", () => {
  it("reads w / h, a bare number, and rejects nonsense", () => {
    expect(parseAspect("4 / 5")).toBeCloseTo(0.8);
    expect(parseAspect("1.5")).toBe(1.5);
    expect(parseAspect("x")).toBeNull();
  });
});
