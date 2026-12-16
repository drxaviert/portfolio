import { describe, expect, it } from "vitest";
import {
  SLING_DEFAULTS as cfg,
  isCalm,
  launchVelocity,
  newBody,
  pullOffset,
  rubber,
  shapeMatrix,
  stepFlight,
  stepReturn,
  stepSquash,
} from "./head-slingshot";

const BOUNDS = { width: 600, height: 400 };
const DT = 1 / 60;
const det = (m: number[]) => m[0] * m[3] - m[1] * m[2];

/** Scale of the matrix along a world-space direction. */
const along = (m: number[], theta: number) => {
  const x = Math.cos(theta);
  const y = Math.sin(theta);

  return Math.hypot(m[0] * x + m[2] * y, m[1] * x + m[3] * y);
};

describe("head slingshot physics", () => {
  it("rubber is 1:1 to maxPull then asymptotes", () => {
    expect(rubber(100, cfg)).toBe(100);
    expect(rubber(cfg.maxPull + 1000, cfg)).toBeLessThan(
      cfg.maxPull + cfg.rubberSoft,
    );
    expect(rubber(cfg.maxPull + 50, cfg)).toBeGreaterThan(cfg.maxPull);
  });

  it("a tiny pull cancels; a real pull fires the opposite way, proportionally", () => {
    expect(launchVelocity({ x: 5, y: 0 }, cfg)).toBeNull();

    const a = launchVelocity({ x: -50, y: 0 }, cfg)!;
    const b = launchVelocity({ x: -100, y: 0 }, cfg)!;

    expect(a.x).toBeGreaterThan(0);
    expect(b.x / a.x).toBeCloseTo(2, 5);
  });

  it("pullOffset keeps direction", () => {
    const o = pullOffset({ x: 300, y: 400 }, cfg);

    expect(o.y / o.x).toBeCloseTo(4 / 3, 5);
  });

  it("never leaves the viewport, even with a huge dt", () => {
    const body = newBody({ x: 100, y: 100, vx: 3200, vy: -3200 });

    for (let i = 0; i < 60 * 30; i++) {
      stepFlight(body, BOUNDS, i % 7 === 0 ? 0.5 : DT, cfg);
      expect(body.x).toBeGreaterThanOrEqual(cfg.radius - 1e-6);
      expect(body.x).toBeLessThanOrEqual(BOUNDS.width - cfg.radius + 1e-6);
      expect(body.y).toBeGreaterThanOrEqual(cfg.radius - 1e-6);
      expect(body.y).toBeLessThanOrEqual(BOUNDS.height - cfg.radius + 1e-6);
    }
  });

  it("a shrinking viewport re-clamps the head", () => {
    const body = newBody({ x: 900, y: 700, grounded: true });

    stepFlight(body, { width: 300, height: 200 }, DT, cfg);

    expect(body.x).toBeLessThanOrEqual(300 - cfg.radius);
    expect(body.y).toBeLessThanOrEqual(200 - cfg.radius);
  });

  it("roll decays smoothly with no velocity snap, and spin follows vx / r", () => {
    const floor = BOUNDS.height - cfg.radius;
    const wide = { width: 1e6, height: BOUNDS.height };
    const body = newBody({ x: 50, y: floor, vx: 600, vy: 0, grounded: true });
    let prev = body.vx;
    let steps = 0;

    // Settle the spin lock first, then watch the whole decay.
    for (let i = 0; i < 30; i++) stepFlight(body, wide, DT, cfg);
    prev = body.vx;

    while (Math.abs(body.vx) > 0 && steps++ < 60 * 120) {
      stepFlight(body, wide, DT, cfg);

      // Per-frame speed change stays small: friction only, never a jump to 0.
      // Allowed drop: viscous + constant friction for one frame, plus a hair.
      const maxDrop =
        prev * (1 - Math.exp(-cfg.floorDamping * DT)) +
        cfg.rollFriction * DT +
        prev * (1 - Math.exp(-cfg.airDamping * DT)) +
        1e-6;

      if (body.vx !== 0) {
        expect(prev - body.vx).toBeLessThanOrEqual(maxDrop + 0.5);
        expect(body.vx).toBeGreaterThan(0);
      }

      // The only cut is the sleep threshold, under 2px/s.
      if (body.vx === 0) expect(prev).toBeLessThan(cfg.sleepSpeed + 1);

      expect(body.omega).toBeCloseTo((body.vx / cfg.radius) * cfg.spin, 0);
      prev = body.vx;
    }

    expect(body.vx).toBeGreaterThanOrEqual(0);
  });

  it("bounces shrink geometrically down to a sub-pixel cutoff", () => {
    const floor = BOUNDS.height - cfg.radius;
    const body = newBody({ x: 300, y: 50, vx: 0, vy: 0 });
    const peaks: number[] = [];
    let lastVy = 0;

    for (let i = 0; i < 60 * 20; i++) {
      stepFlight(body, BOUNDS, DT, cfg);
      if (lastVy < 0 && body.vy >= 0) peaks.push(floor - body.y);
      lastVy = body.vy;
    }

    expect(peaks.length).toBeGreaterThan(3);
    for (let i = 1; i < peaks.length; i++) {
      expect(peaks[i]).toBeLessThan(peaks[i - 1]);
    }
    // The last visible bounce is already tiny: the cutoff cannot be seen.
    expect((cfg.bounceCutoff * cfg.bounceCutoff) / (2 * cfg.gravity)).toBeLessThan(0.5);
  });

  it("calm is on the floor and slow; the return starts from the motion it has", () => {
    const body = newBody({ x: 300, y: 380, vx: 60, grounded: true });

    expect(isCalm(body, cfg)).toBe(true);

    body.omega = 3;
    stepReturn(body, { x: 20, y: 20 }, DT, cfg);

    // Velocity and spin were carried into the spring, not zeroed first.
    expect(Math.hypot(body.vx, body.vy)).toBeGreaterThan(1);
    expect(body.vx).toBeLessThan(60 + 1000);
  });

  it("the return spring settles on the slot", () => {
    const body = newBody({ x: 500, y: 300, angle: 2, vx: 200 });
    let done = false;

    for (let i = 0; i < 60 * 10 && !done; i++) {
      done = stepReturn(body, { x: 20, y: 20 }, DT, cfg);
    }

    expect(done).toBe(true);
  });
});

describe("squash and stretch", () => {
  it("every shape keeps volume (det 1)", () => {
    for (const stretch of [0, 0.3, 1]) {
      for (const sq of [0, 0.05, cfg.squashAmount]) {
        const body = newBody({ sq, sqAngle: 0.7 });

        expect(det(shapeMatrix(body, 1.2, stretch, cfg))).toBeCloseTo(1, 9);
      }
    }
  });

  it("stretch along the axis is capped at 1 + stretchAmount, across it at the inverse", () => {
    const body = newBody();
    const m = shapeMatrix(body, 0.4, 5, cfg); // over-driven input

    expect(along(m, 0.4)).toBeCloseTo(1 + cfg.stretchAmount, 6);
    expect(along(m, 0.4 + Math.PI / 2)).toBeCloseTo(1 / (1 + cfg.stretchAmount), 6);
  });

  it("squash along the normal is capped at 1 - squashAmount", () => {
    const body = newBody({ sq: 99, sqAngle: 0 });
    const m = shapeMatrix(body, 0, 0, cfg);

    expect(along(m, 0)).toBeCloseTo(1 - cfg.squashAmount, 6);
    expect(along(m, Math.PI / 2)).toBeCloseTo(1 / (1 - cfg.squashAmount), 6);
  });

  it("amount 0 is the identity", () => {
    const off = { ...cfg, stretchAmount: 0, squashAmount: 0 };
    const m = shapeMatrix(newBody({ sq: 0.3, sqAngle: 1 }), 2, 1, off);

    expect(m[0]).toBeCloseTo(1, 9);
    expect(m[3]).toBeCloseTo(1, 9);
    expect(Math.abs(m[1])).toBeLessThan(1e-9);
  });

  it("an impact squashes along the wall normal, scaled by speed, then recovers fast", () => {
    const floor = BOUNDS.height - cfg.radius;
    const soft = newBody({ x: 300, y: floor - 1, vy: 400 });
    const hard = newBody({ x: 300, y: floor - 1, vy: 1600 });

    stepFlight(soft, BOUNDS, DT, cfg);
    stepFlight(hard, BOUNDS, DT, cfg);

    expect(hard.sq).toBeGreaterThan(soft.sq);
    expect(hard.sq).toBeLessThanOrEqual(cfg.squashAmount);
    expect(Math.abs(Math.sin(hard.sqAngle))).toBeCloseTo(1, 6); // floor normal is vertical

    let frames = 0;

    while (hard.sq > 0.01 * cfg.squashAmount && frames < 60) {
      stepSquash(hard, DT, cfg);
      frames++;
    }

    expect(frames * DT).toBeLessThan(0.45);
  });
});
