import { describe, expect, it } from "vitest";
import {
  coverBox,
  mixView,
  morphKeyframes,
  picturePose,
  type Box,
  type View,
} from "./zoom-pose";

const box = (left: number, top: number, width: number, height: number) => ({
  left,
  top,
  width,
  height,
});

describe("coverBox", () => {
  it("is the box itself when the picture has its shape", () => {
    expect(
      coverBox(box(10, 20, 160, 90), { width: 1600, height: 900 }),
    ).toEqual(box(10, 20, 160, 90));
  });

  it("reaches past a taller box on both sides, or on the side away from the focal point", () => {
    const layer = box(0, 0, 160, 99);

    expect(coverBox(layer, { width: 1600, height: 900 })).toEqual(
      box(-8, 0, 176, 99),
    );
    expect(
      coverBox(layer, { width: 1600, height: 900, focal: { x: 0, y: 50 } }),
    ).toEqual(box(0, 0, 176, 99));
  });
});

describe("picturePose", () => {
  const frame = box(100, 200, 160, 90);

  it("has nothing to undo when the picture fills its frame", () => {
    expect(picturePose(frame, box(100, 200.04, 160.05, 90))).toBeNull();
    expect(picturePose(box(0, 0, 0, 0), frame)).toBeNull();
  });

  it("lays the picture where the drifting layer has it, in shares of the frame", () => {
    expect(picturePose(frame, box(92, 195.5, 176, 99))).toBe(
      "translate(-5%, -5%) scale(1.1, 1.1)",
    );
  });
});

describe("morphKeyframes", () => {
  const SCREEN = { width: 1440, height: 900 };
  /** A picture of this shape as the lightbox fits it. */
  const fitted = (ratio: number): Box => {
    const width = Math.min(SCREEN.width * 0.92, SCREEN.height * 0.9 * ratio);
    const height = width / ratio;
    return box(
      (SCREEN.width - width) / 2,
      (SCREEN.height - height) / 2,
      width,
      height,
    );
  };
  const whole = (rest: Box): View => ({
    frame: rest,
    picture: rest,
    radius: 12,
  });
  const shape = (ratio: number) => ({ width: ratio * 1000, height: 1000 });
  const numbers = (text: unknown) =>
    [...String(text).matchAll(/-?[\d.]+/g)].map(Number);

  /** What the browser draws at `share`: straight between two keyframes. */
  function drawn(rest: Box, frames: Keyframe[], share: number) {
    const next = Math.max(
      1,
      frames.findIndex((frame) => frame.offset! >= share),
    );
    const [a, b] = [frames[next - 1], frames[next]];
    const part = (share - a.offset!) / (b.offset! - a.offset!);
    const at = (key: string) => {
      const from = numbers(a[key]);
      return numbers(b[key]).map((v, i) => from[i] + (v - from[i]) * part);
    };
    const [x, y, scale] = at("transform");
    const [top, right, bottom, left, radius] = at("clipPath");

    return {
      scale,
      radius: radius * scale,
      left: rest.left + x + left * scale,
      top: rest.top + y + top * scale,
      right: rest.left + x + (rest.width - right) * scale,
      bottom: rest.top + y + (rest.height - bottom) * scale,
    };
  }

  /** How far apart the edges of the two layers get, in px, and their corners. */
  function apart(from: number, to: number) {
    const [a, b] = [fitted(from), fitted(to)];
    const start = whole(a);
    const end = whole(b);
    const leaving = morphKeyframes(a, start, {
      ...end,
      picture: coverBox(b, shape(from)),
    });
    const coming = morphKeyframes(
      b,
      { ...start, picture: coverBox(a, shape(to)) },
      end,
    );
    let edges = 0;
    let corner = 0;
    for (let share = 0; share <= 1; share += 0.0025) {
      const one = drawn(a, leaving, share);
      const two = drawn(b, coming, share);
      const want = mixView(start, end, share).frame;
      for (const layer of [one, two]) {
        edges = Math.max(
          edges,
          Math.abs(layer.left - want.left),
          Math.abs(layer.top - want.top),
          Math.abs(layer.right - want.left - want.width),
          Math.abs(layer.bottom - want.top - want.height),
        );
        corner = Math.max(corner, Math.abs(layer.radius - 12));
      }
    }
    return { edges, corner };
  }

  it("starts and ends on the whole picture, at its own size", () => {
    const [a, b] = [fitted(0.8), fitted(2.39)];
    const frames = morphKeyframes(
      b,
      { ...whole(a), picture: coverBox(a, shape(2.39)) },
      whole(b),
    );
    expect(frames[0].offset).toBe(0);
    expect(frames.at(-1)).toMatchObject({
      offset: 1,
      transform: "translate(0px, 0px) scale(1)",
      clipPath: "inset(0px 0px 0px 0px round 12px)",
    });
  });

  it("draws one frame with both layers, its corners never scaled", () => {
    // The widest and the tallest piece on the site, and what lies between.
    for (const [from, to] of [
      [0.667, 2.39],
      [2.39, 0.667],
      [1.78, 1],
      [0.8, 0.801],
      [1, 1],
    ]) {
      const { edges, corner } = apart(from, to);
      expect(edges, `${from} to ${to}`).toBeLessThan(0.1);
      expect(corner).toBeLessThan(0.02);
    }
    for (const [from, to] of [
      [10, 0.8],
      [0.8, 10],
    ]) {
      expect(apart(from, to).edges, `${from} to ${to}`).toBeLessThan(0.34);
    }
  });

  it("scales a picture the same on both axes, and always covers the frame", () => {
    const from: View = {
      frame: box(10, 20, 300, 500),
      picture: coverBox(box(10, 20, 300, 500), shape(1.5)),
      radius: 12,
    };
    const to = whole(fitted(1.5));
    for (let share = 0; share <= 1; share += 0.05) {
      const { frame, picture } = mixView(from, to, share);
      expect(picture.width / picture.height).toBeCloseTo(1.5, 6);
      expect(picture.left).toBeLessThanOrEqual(frame.left + 1e-6);
      expect(picture.top).toBeLessThanOrEqual(frame.top + 1e-6);
      expect(picture.left + picture.width).toBeGreaterThanOrEqual(
        frame.left + frame.width - 1e-6,
      );
      expect(picture.top + picture.height).toBeGreaterThanOrEqual(
        frame.top + frame.height - 1e-6,
      );
    }
  });
});
