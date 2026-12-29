import { describe, expect, it, vi } from "vitest";
import {
  GLIDE_EASE,
  GLIDE_MIN_MS,
  glideDeltas,
  glideMs,
  playGlide,
  ROW_GLIDE_ID,
} from "./row-glide";
import { FILTER_TIMING } from "./work-filter";

const at = (y: number, x = 0) => ({ x, y });

describe("glideDeltas", () => {
  it("starts a surviving row where it was on screen", () => {
    const before = new Map([
      ["a", at(300)],
      ["b", at(400)],
    ]);
    const after = new Map([
      ["a", at(100)],
      ["b", at(200)],
    ]);
    expect([...glideDeltas(before, after)]).toEqual([
      ["a", at(200)],
      ["b", at(200)],
    ]);
  });

  it("carries a tile across to its new column", () => {
    expect(
      glideDeltas(
        new Map([["a", at(280, 0)]]),
        new Map([["a", at(0, 700)]]),
      ).get("a"),
    ).toEqual({ x: -700, y: 280 });
  });

  it("glides down when a row mounts above", () => {
    expect(
      glideDeltas(new Map([["a", at(100)]]), new Map([["a", at(300)]])).get(
        "a",
      ),
    ).toEqual(at(-200));
  });

  it("skips arrivals, leavers and sub-pixel moves", () => {
    const before = new Map([
      ["gone", at(10)],
      ["same", at(50)],
    ]);
    const after = new Map([
      ["new", at(10)],
      ["same", at(50.2)],
    ]);
    expect(glideDeltas(before, after).size).toBe(0);
  });
});

describe("playGlide", () => {
  it("animates translate only, on the row-geometry clock", () => {
    const animate = vi.fn(() => ({ cancel() {} }));
    const row = { animate } as unknown as HTMLElement;
    playGlide(row, at(120, -40), FILTER_TIMING.glideMs);
    expect(animate).toHaveBeenCalledWith(
      [{ translate: "-40px 120px" }, { translate: "0 0" }],
      {
        id: ROW_GLIDE_ID,
        duration: FILTER_TIMING.glideMs,
        easing: GLIDE_EASE,
      },
    );
  });

  it("does nothing where the Web Animations API is missing", () => {
    expect(playGlide({} as HTMLElement, at(5), 600)).toBeNull();
  });

  it("gives a short move its share of the length, never under the floor", () => {
    expect(glideMs(at(96), 600)).toBe(600);
    expect(glideMs(at(-300, 100), 600)).toBe(600);
    expect(glideMs(at(0, 48), 600)).toBe(300);
    expect(glideMs(at(4), 600)).toBe(GLIDE_MIN_MS);
  });
});
