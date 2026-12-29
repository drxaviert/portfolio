import { describe, expect, it } from "vitest";
import { heightLeaving } from "./index-lines";

describe("heightLeaving", () => {
  it("is the leaving rows' own heights in a list", () => {
    expect(
      heightLeaving([
        { top: 0, height: 80, leaving: false },
        { top: 80, height: 100, leaving: true },
        { top: 180, height: 90, leaving: true },
      ]),
    ).toBe(190);
  });

  it("is the lines the staying tiles no longer need in a grid", () => {
    const tiles = (leaving: number[]) =>
      Array.from({ length: 8 }, (_, i) => ({
        top: Math.floor(i / 3) * 280,
        height: 240,
        leaving: leaving.includes(i),
      }));

    expect(heightLeaving(tiles([0]))).toBe(0);
    expect(heightLeaving(tiles([0, 4]))).toBe(280);
    expect(heightLeaving(tiles([1, 2, 3, 4, 5, 6, 7]))).toBe(560);
  });

  it("is nothing for an empty index", () => {
    expect(heightLeaving([])).toBe(0);
  });
});
