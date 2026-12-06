import { describe, expect, it } from "vitest";
import {
  GAP,
  RETARGET_BEZIER,
  bezierSpec,
  easeSpec,
  planStep,
  restEntities,
  retargetSpec,
  sampleEntities,
  stepDuration,
} from "./carousel-math";
import { leftMaskKeyframes } from "./edge-blur";
import type { Geometry } from "./carousel-math";
import { DEFAULT_SETTINGS } from "./carousel-settings";

/**
 * A click mid-glide (pf-3x9.65). The interrupted run must carry on from where
 * the cards are drawn AND at the speed they are moving: the retarget starts
 * from the drawn pose, so only the curve can break continuity. A curve whose
 * opening speed differs from the speed the card had when it was interrupted
 * reads as a jerk (a hitch on the first frames after the click).
 */
const G: Geometry = {
  slots: [
    { x: 0, w: 753 },
    { x: 765, w: 180 },
    { x: 957, w: 83 },
    { x: 1052, w: 84 },
  ],
  rowWidth: 1136,
  gap: GAP,
};
const N = 18;
const s = DEFAULT_SETTINGS;
const D = stepDuration(s.duration, 1);
const first = easeSpec(s.ease, s.custom);

/** px/ms of the featured card's left edge, by a one-ms difference. */
function speed(
  entities: ReturnType<typeof restEntities>,
  item: number,
  at: number,
  duration: number,
  ease: (t: number) => number,
) {
  const a = sampleEntities(entities, at, duration, ease).find(
    (e) => e.item === item && !e.ghost,
  );
  const b = sampleEntities(entities, at + 1, duration, ease).find(
    (e) => e.item === item && !e.ghost,
  );
  return (b!.from.x - a!.from.x) * 1;
}

describe("a click mid-glide", () => {
  for (const at of [60, 120, 200, 320, 480]) {
    it(`continues at the speed it was going (interrupted ${at} ms in)`, () => {
      const run = planStep(G, N, 0, 1, restEntities(G, N, 0), null).planned;
      const drawn = sampleEntities(run, at, D, first.fn);
      const item = 1; // the card growing into the wide slot, the one that moves most
      const before = speed(run, item, at, D, first.fn);

      const next = planStep(G, N, 1, 1, drawn, null).planned;
      const e = next.find((x) => x.item === item && !x.ghost)!;
      const spec = retargetSpec(before, e.to.x - e.from.x, D);
      const after = speed(next, item, 0, D, spec.fn);

      // Same direction, and within a quarter of the speed it had.
      expect(Math.sign(after)).toBe(Math.sign(before));
      expect(Math.abs(after - before)).toBeLessThanOrEqual(
        Math.abs(before) * 0.25 + 0.02,
      );
      // The curve still lands and never runs backwards.
      expect(spec.fn(0)).toBeCloseTo(0, 5);
      expect(spec.fn(1)).toBeCloseTo(1, 3);
    });
  }

  it("the old fixed retarget curve did not match (documents the jerk)", () => {
    const run = planStep(G, N, 0, 1, restEntities(G, N, 0), null).planned;
    const at = 200;
    const drawn = sampleEntities(run, at, D, first.fn);
    const before = speed(run, 1, at, D, first.fn);
    const next = planStep(G, N, 1, 1, drawn, null).planned;
    const after = speed(next, 1, 0, D, bezierSpec(RETARGET_BEZIER).fn);
    expect(Math.abs(after - before)).toBeGreaterThan(Math.abs(before) * 0.25);
  });
});

describe("the left-edge mask", () => {
  const at =
    (entities: ReturnType<typeof planStep>["planned"]) => (p: number) =>
      sampleEntities(entities, p * D, D, first.fn).map((e) => e.from);
  const rm = (frames: { offset: number; "--car-rm": number }[], t: number) =>
    frames.find((f) => Math.abs(f.offset - t) < 1e-6)!["--car-rm"];

  it("does not melt a card that has all but arrived at the left slot", () => {
    // Step back: the new main comes in from past the left edge.
    const run = planStep(G, N, 0, -1, restEntities(G, N, 0), null).planned;
    const frames = leftMaskKeyframes(at(run), s.edgeWidth);
    const main = sampleEntities(run, 0.5 * D, D, first.fn)
      .filter((e) => e.from.x < 0 && e.from.x + e.from.w > 0)
      .map((e) => -e.from.x);
    // Whatever is still over the edge at half time is under 28px, so the mask is
    // never stronger than that overhang; it is clear by the end.
    expect(rm(frames, 0.5)).toBeLessThanOrEqual(
      Math.min(1, Math.max(...main, 0) / s.edgeWidth) + 1e-9,
    );
    expect(rm(frames, 1)).toBe(0);
  });

  it("still fades the card that leaves through the left end", () => {
    const run = planStep(G, N, 0, 1, restEntities(G, N, 0), null).planned;
    const frames = leftMaskKeyframes(at(run), s.edgeWidth);
    expect(Math.max(...frames.map((f) => f["--car-rm"]))).toBe(1);
    expect(rm(frames, 0)).toBe(0);
  });
});

describe("retargetSpec edge cases", () => {
  it("never yields a NaN curve (zero speed, zero duration, reversal, no travel)", () => {
    for (const [v, t, d] of [
      [0, 300, 400],
      [0.5, 300, 0],
      [0, 0, 0],
      [-0.5, 300, 400],
      [Number.NaN, 300, 400],
    ] as const) {
      const spec = retargetSpec(v, t, d);
      expect(spec.css).not.toMatch(/NaN/);
      expect(Number.isFinite(spec.fn(0.5))).toBe(true);
    }
  });
});
