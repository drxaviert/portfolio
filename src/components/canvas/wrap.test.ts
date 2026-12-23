import { describe, expect, it } from "vitest";
import {
  centrePlaneScroll,
  mod,
  nearestPeriodic,
  planePosition,
  wrapCoordinate,
} from "./wrap";

describe("mod", () => {
  it("wraps negative values to a positive offset", () => {
    expect(mod(5, 3)).toBe(2);
    expect(mod(-5, 3)).toBe(1);
    expect(mod(-3, 3)).toBe(0);
    expect(mod(0, 3)).toBe(0);
  });

  it("is zero for a zero or non-finite period", () => {
    expect(mod(5, 0)).toBe(0);
    expect(mod(Number.NaN, 10)).toBe(0);
  });
});

describe("per-plane wrap", () => {
  const halfPeriod = 1458;

  it("folds a coordinate into the centred range", () => {
    expect(wrapCoordinate(0, halfPeriod)).toBe(0);
    expect(wrapCoordinate(halfPeriod - 0.001, halfPeriod)).toBeCloseTo(
      halfPeriod - 0.001,
      6,
    );
    expect(wrapCoordinate(halfPeriod + 0.001, halfPeriod)).toBeCloseTo(
      -halfPeriod + 0.001,
      6,
    );
    expect(wrapCoordinate(-halfPeriod, halfPeriod)).toBe(-halfPeriod);
  });

  it("jumps exactly one period at the seam", () => {
    const before = wrapCoordinate(halfPeriod - 0.001, halfPeriod);
    const after = wrapCoordinate(halfPeriod + 0.001, halfPeriod);

    expect(after - before).toBeCloseTo(-halfPeriod * 2 + 0.002, 6);
  });

  it("never pops inside the viewport at the seam", () => {
    // 1440x900 viewport, 300x300 plane, the real grid's half-period.
    const viewportHalf = 720;
    const planeHalf = 150;

    for (const seam of [-halfPeriod, halfPeriod]) {
      const centre = wrapCoordinate(seam, halfPeriod);

      expect(Math.abs(centre) - planeHalf).toBeGreaterThan(viewportHalf);
    }

    // Just before the seam the plane is already entirely off screen too, so
    // the fold is invisible, not a pop.
    const before = planePosition(0, halfPeriod - 0.5, halfPeriod);

    expect(Math.abs(before) - planeHalf).toBeGreaterThan(viewportHalf);
  });

  it("adds the scroll offset until the fold", () => {
    expect(planePosition(100, 200, halfPeriod)).toBe(300);
    expect(planePosition(100, -250, halfPeriod)).toBe(-150);
  });

  it("picks the nearest period when centring a plane", () => {
    expect(nearestPeriodic(100, 1500, 2916)).toBe(100);
    expect(nearestPeriodic(100, 2800, 2916)).toBe(3016);
    expect(nearestPeriodic(-100, -2800, 2916)).toBe(-3016);
  });
});

describe("centrePlaneScroll", () => {
  // The real 1440x900 grid: 19 columns of a 238px pitch and 11 rows of 300px.
  const halfX = 2457;
  const halfY = 1620;
  const base = { x: 936, y: 1215 };

  it("centres the canonical copy at the first-load scroll", () => {
    expect(centrePlaneScroll(base.x, 0, halfX)).toBe(-base.x);
    expect(centrePlaneScroll(base.y, 0, halfY)).toBe(-base.y);
  });

  it("centres the same tile at the copy nearest the current scroll", () => {
    // Panned a full period away and clicked a tile at the viewport centre. The
    // old target `-base` flew the grid back to the first-load scroll; the
    // nearest copy is only the tile's offset away.
    const scrollX = 3999.8;
    const scrollY = 1999.9;
    const targetX = centrePlaneScroll(base.x, scrollX, halfX);
    const targetY = centrePlaneScroll(base.y, scrollY, halfY);

    expect(targetX).toBe(-base.x + halfX * 2);
    expect(targetY).toBe(-base.y + halfY * 2);
    expect(Math.abs(targetX - scrollX)).toBeLessThan(40);
    expect(Math.abs(targetY - scrollY)).toBeLessThan(40);
    expect(planePosition(base.x, targetX, halfX)).toBeCloseTo(0, 9);
    expect(planePosition(base.y, targetY, halfY)).toBeCloseTo(0, 9);
  });

  it("never travels more than half a period from any scroll", () => {
    for (const scroll of [-9000, -5000, -1, 0, 1, 2500, 5000, 9000]) {
      const target = centrePlaneScroll(base.x, scroll, halfX);

      expect(Math.abs(target - scroll)).toBeLessThanOrEqual(halfX);
      expect(planePosition(base.x, target, halfX)).toBeCloseTo(0, 9);
    }
  });

  it("falls back to the canonical target without a period", () => {
    expect(centrePlaneScroll(120, 5000, 0)).toBe(-120);
  });
});
