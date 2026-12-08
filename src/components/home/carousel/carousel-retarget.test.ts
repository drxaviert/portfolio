import { describe, expect, it } from "vitest";
import {
  RETARGET_MAX_RATE,
  leadRate,
  leftMaskKeys,
  retargetEase,
  retargetSpec,
} from "./carousel-math";
import type { Ease, Entity } from "./carousel-math";

const linear: Ease = (t) => Math.min(Math.max(t, 0), 1);

const card = (
  item: number,
  from: { x: number; w: number },
  to: { x: number; w: number },
): Entity => ({ item, ghost: false, from, to });

describe("retargetEase (pf-3x9.65)", () => {
  it("runs from 0 to 1 and never overshoots, whatever speed it opens at", () => {
    for (const rate of [-3, 0, 0.5, 1, 3, RETARGET_MAX_RATE, 40]) {
      const ease = retargetEase(rate);
      expect(ease(0)).toBe(0);
      expect(ease(1)).toBe(1);

      let last = 0;
      for (let i = 1; i <= 200; i++) {
        const y = ease(i / 200);
        expect(y).toBeGreaterThanOrEqual(last - 1e-9);
        expect(y).toBeLessThanOrEqual(1 + 1e-9);
        last = y;
      }
    }
  });

  it("opens at the speed it is handed: no velocity jump at the click", () => {
    const h = 1e-4;
    for (const rate of [0, 0.4, 1, 2.5, RETARGET_MAX_RATE]) {
      const slope = retargetEase(rate)(h) / h;
      // The end is rescaled to land exactly on 1 (about 0.5% of travel).
      expect(slope).toBeGreaterThan(rate * 0.97);
      expect(slope).toBeLessThan(rate * 1.03 + 0.02);
    }
  });

  it("builds up smoothly from a standstill instead of opening at speed", () => {
    // The old fixed quint-out opened at ~4.5 travel per run.
    expect(retargetEase(0)(0.001) / 0.001).toBeLessThan(0.1);
    // ...and ends calmer than the old curve's peak.
    const ease = retargetEase(0);
    let peak = 0;
    for (let i = 1; i <= 400; i++) {
      peak = Math.max(peak, (ease(i / 400) - ease((i - 1) / 400)) * 400);
    }
    expect(peak).toBeLessThan(3.5);
  });

  it("is CSS linear() so the compositor runs the exact curve", () => {
    expect(retargetSpec(1.2).css.startsWith("linear(")).toBe(true);
  });
});

describe("leadRate", () => {
  const running = {
    entities: [card(0, { x: 0, w: 700 }, { x: -800, w: 700 })],
    elapsed: 300,
    duration: 900,
    ease: linear,
  };

  it("is 0 at rest and after the run", () => {
    const planned = [card(0, { x: 0, w: 700 }, { x: -800, w: 90 })];
    expect(leadRate(null, planned, 900, 1200)).toBe(0);
    expect(leadRate({ ...running, elapsed: 900 }, planned, 900, 1200)).toBe(0);
  });

  it("is the drawn speed over the travel left, per new run-duration", () => {
    // Drawn at x = -800/3, heading to -1000, at 800/900 px/ms.
    const planned = [card(0, { x: -800 / 3, w: 700 }, { x: -1000, w: 700 })];
    const rate = leadRate(running, planned, 900, 1200);
    const travel = 1000 - 800 / 3;
    expect(rate).toBeCloseTo(((800 / 900) * 900) / travel, 2);
  });

  it("gives 0 for a card turned round, and ignores cards out of sight", () => {
    const back = [card(0, { x: -800 / 3, w: 400 }, { x: 0, w: 700 })];
    expect(leadRate(running, back, 900, 1200)).toBe(0);

    const parked = [card(0, { x: 1300, w: 90 }, { x: 1400, w: 90 })];
    expect(leadRate(running, parked, 900, 1200)).toBe(0);
  });
});

describe("leftMaskKeys", () => {
  it("is 0 while every card sits inside the column", () => {
    const keys = leftMaskKeys(
      [card(0, { x: 0, w: 700 }, { x: 0, w: 700 })],
      28,
    );
    expect(keys.every((k) => k.value === 0)).toBe(true);
  });

  it("follows a leaving card out and is full a fade width past the edge", () => {
    const keys = leftMaskKeys(
      [card(0, { x: 0, w: 700 }, { x: -800, w: 90 })],
      28,
    );
    expect(keys[0].value).toBe(0);
    expect(Math.max(...keys.map((k) => k.value))).toBe(1);
    // Gone from the column at the end: nothing left to hide.
    expect(keys[keys.length - 1].value).toBe(0);
  });

  it("is off again as the arriving card gets home (no dimming it on arrival)", () => {
    // A card arriving from the left, 96px out, to rest at 0.
    const keys = leftMaskKeys(
      [card(1, { x: -96, w: 700 }, { x: 0, w: 700 })],
      28,
    );
    expect(keys[0].value).toBe(1);
    expect(keys[keys.length - 1].value).toBe(0);
    // Never on once the card is inside the column.
    for (const k of keys) {
      const x = -96 + 96 * k.offset;
      if (x >= 0) expect(k.value).toBe(0);
    }
  });

  it("does not hold on for the last sliver of a card that has all but left", () => {
    // Leaver's right edge is 4px inside the column; the arriving card is behind it.
    const keys = leftMaskKeys(
      [
        card(0, { x: -696, w: 700 }, { x: -696, w: 700 }),
        card(1, { x: 16, w: 700 }, { x: 16, w: 700 }),
      ],
      28,
    );
    expect(Math.max(...keys.map((k) => k.value))).toBeLessThan(0.3);
  });

  it("keys the exact crossings, so an easing-in tail is not left to the sample spacing", () => {
    const keys = leftMaskKeys(
      [card(1, { x: -96, w: 700 }, { x: 0, w: 700 })],
      28,
    );
    const offsets = keys.map((k) => k.offset);
    expect(offsets.some((o) => Math.abs(o - (1 - 28 / 96)) < 1e-9)).toBe(true);
    expect(offsets).toEqual([...offsets].sort((a, b) => a - b));
  });
});
