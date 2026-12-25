import { describe, expect, it, vi } from "vitest";
import {
  GLIDE_EASE,
  GLIDE_MIN_MS,
  glideDeltas,
  glideMs,
  playGlide,
} from "./row-glide";
import { FILTER_TIMING } from "./work-filter";

describe("glideDeltas", () => {
  it("starts a surviving row where it was on screen", () => {
    const before = new Map([
      ["a", 300],
      ["b", 400],
    ]);
    const after = new Map([
      ["a", 100],
      ["b", 200],
    ]);
    expect([...glideDeltas(before, after)]).toEqual([
      ["a", 200],
      ["b", 200],
    ]);
  });

  it("glides down when a row mounts above", () => {
    expect(
      glideDeltas(new Map([["a", 100]]), new Map([["a", 300]])).get("a"),
    ).toBe(-200);
  });

  it("skips arrivals, leavers and sub-pixel moves", () => {
    const before = new Map([
      ["gone", 10],
      ["same", 50],
    ]);
    const after = new Map([
      ["new", 10],
      ["same", 50.2],
    ]);
    expect(glideDeltas(before, after).size).toBe(0);
  });
});

describe("playGlide", () => {
  it("animates translate only, on the row-geometry clock", () => {
    const animate = vi.fn(() => ({ cancel() {} }));
    const row = { animate } as unknown as HTMLElement;
    playGlide(row, 120, FILTER_TIMING.glideMs);
    expect(animate).toHaveBeenCalledWith(
      [{ translate: "0 120px" }, { translate: "0 0" }],
      { duration: FILTER_TIMING.glideMs, easing: GLIDE_EASE },
    );
  });

  it("does nothing where the Web Animations API is missing", () => {
    expect(playGlide({} as HTMLElement, 5, 600)).toBeNull();
  });

  it("gives a short move its share of the length, never under the floor", () => {
    expect(glideMs(96, 600)).toBe(600);
    expect(glideMs(-300, 600)).toBe(600);
    expect(glideMs(48, 600)).toBe(300);
    expect(glideMs(4, 600)).toBe(GLIDE_MIN_MS);
  });
});
