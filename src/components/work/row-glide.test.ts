import { describe, expect, it, vi } from "vitest";
import {
  GLIDE_EASE,
  GLIDE_MIN_MS,
  glideDeltas,
  glideMs,
  playGlide,
  playResize,
  resizeScale,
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

describe("a tile that changes size", () => {
  const spy = () => {
    const animate = vi.fn(() => ({ cancel() {} }));
    return { animate, el: { animate } as unknown as HTMLElement };
  };

  it("scales only a picture that had and has a size, and a different one", () => {
    expect(resizeScale(357, 235)).toBeCloseTo(1.519, 3);
    expect(resizeScale(235, 235.5)).toBe(1);
    expect(resizeScale(0, 235)).toBe(1);
    expect(resizeScale(357, 0)).toBe(1);
  });

  it("carries the caption under the picture's edge, unscaled, on one clock", () => {
    const [row, picture, title] = [spy(), spy(), spy()];
    playGlide(row.el, at(10), 600, true);
    playResize(picture.el, [title.el], 1.5, 200, 600);

    expect(picture.animate).toHaveBeenCalledWith(
      [{ scale: "1.5" }, { scale: "1" }],
      { id: ROW_GLIDE_ID, duration: 600, easing: GLIDE_EASE },
    );
    expect(title.animate).toHaveBeenCalledWith(
      [{ translate: "0 100px" }, { translate: "0 0" }],
      expect.objectContaining({ duration: 600 }),
    );
    // A short move would take less; the picture's scale would then come apart.
    expect(row.animate).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ duration: 600 }),
    );
  });
});
