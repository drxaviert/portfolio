import { describe, expect, it } from "vitest";
import {
  FLIGHT_TEMPO,
  SLING_DEFAULTS as cfg,
  classifyPress,
  launchSpin,
  launchVelocity,
  newBody,
  pullOffset,
  rubber,
  stepFlight,
  stepReturn,
} from "./head-slingshot";
import type { SlingConfig } from "./head-slingshot";

const BOUNDS = { width: 600, height: 400 };
const DT = 1 / 60;

describe("head slingshot physics", () => {
  it("rubber is 1:1 to maxPull then asymptotes", () => {
    expect(rubber(100, cfg)).toBe(100);
    expect(rubber(cfg.maxPull + 1000, cfg)).toBeLessThan(
      cfg.maxPull + cfg.rubberSoft,
    );
    expect(rubber(cfg.maxPull + 50, cfg)).toBeGreaterThan(cfg.maxPull);
  });

  it("launch is locked: 150px down is 2400px/s straight up (pf-5lp.54, .76)", () => {
    const v = launchVelocity(pullOffset({ x: 0, y: 150 }, cfg), cfg)!;

    expect(v.x).toBeCloseTo(0, 6);
    expect(v.y).toBeCloseTo(-2400, 6);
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
    const body = newBody({
      x: 100,
      y: 100,
      vx: cfg.maxSpeed,
      vy: -cfg.maxSpeed,
    });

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

      // The only cut is the sleep threshold (plus one frame of friction).
      if (body.vx === 0) {
        expect(prev).toBeLessThan(cfg.sleepSpeed + cfg.rollFriction * DT + 0.1);
      }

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
    expect(
      (cfg.bounceCutoff * cfg.bounceCutoff) / (2 * cfg.gravity),
    ).toBeLessThan(0.5);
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

describe("flight tempo (pf-5lp.76)", () => {
  // The tuning the tempo is relative to: same path, slower clock.
  const v1: SlingConfig = {
    ...cfg,
    launchPower: 12,
    maxSpeed: 3200,
    gravity: 1800,
    airDamping: 0.15,
    floorDamping: 0.45,
    rollFriction: 70,
    bounceCutoff: 26,
  };
  const PHONE = { width: 412, height: 915 };
  const DESKTOP = { width: 1440, height: 900 };

  function fly(
    run: SlingConfig,
    raw: { x: number; y: number },
    bounds: { width: number; height: number },
    hz: number,
  ) {
    const from = { x: 192, y: bounds.height - 60 };
    const v = launchVelocity(pullOffset(raw, run), run)!;
    const body = newBody({
      ...from,
      vx: v.x,
      vy: v.y,
      omega: launchSpin(v, run),
    });
    let top = body.y;
    let landed = 0;
    let t = 0;

    while (t < 20) {
      const down = body.vy > 0;
      const asleep = stepFlight(body, bounds, 1 / hz, run);

      t += 1 / hz;
      top = Math.min(top, body.y);
      if (!landed && down && body.vy <= 0) landed = t;
      if (asleep) break;
    }

    return { rise: from.y - top, landed, settled: t };
  }

  it.each([
    ["weak", { x: -28, y: 28 }],
    ["medium", { x: -64, y: 64 }],
    ["full", { x: -106, y: 106 }],
    ["straight up", { x: 0, y: 150 }],
    ["past the band", { x: -300, y: 300 }],
  ])("a %s pull keeps its reach and lands a tempo sooner", (_, raw) => {
    for (const bounds of [PHONE, DESKTOP]) {
      const before = fly(v1, raw, bounds, 240);
      const after = fly(cfg, raw, bounds, 240);

      expect(Math.abs(after.rise - before.rise)).toBeLessThan(4);
      expect(before.landed / after.landed).toBeCloseTo(FLIGHT_TEMPO, 1);
      expect(before.settled / after.settled).toBeGreaterThan(1.25);
    }
  });

  it("the speed cap never clips a real pull, however far it is dragged", () => {
    const longest = cfg.maxPull + cfg.rubberSoft;

    expect(longest * cfg.launchPower).toBeLessThan(cfg.maxSpeed);
  });

  it("flies the same at every refresh rate", () => {
    const ref = fly(cfg, { x: -106, y: 106 }, DESKTOP, 240);

    for (const hz of [30, 60, 90, 120, 144, 165]) {
      const run = fly(cfg, { x: -106, y: 106 }, DESKTOP, hz);

      expect(Math.abs(run.rise - ref.rise)).toBeLessThan(4);
      expect(Math.abs(run.landed - ref.landed)).toBeLessThan(0.05);
      expect(Math.abs(run.settled - ref.settled)).toBeLessThan(0.15);
    }
  });
});

describe("shipped deform strength", () => {
  it("defaults to 0.4x", () => {
    expect(cfg.deformStrength).toBe(0.4);
  });
});

describe("classifyPress (tap vs drag, home and away)", () => {
  const start = { x: 100, y: 100 };

  it("is a tap under the threshold, a jitter included", () => {
    expect(classifyPress(start, start, cfg)).toBe("tap");
    expect(classifyPress(start, { x: 103, y: 103 }, cfg)).toBe("tap");
  });

  it("is a drag at and past the threshold, in any direction", () => {
    expect(classifyPress(start, { x: 105, y: 100 }, cfg)).toBe("drag");
    expect(classifyPress(start, { x: 100, y: 40 }, cfg)).toBe("drag");
  });

  it("reads the shared config, not a constant", () => {
    const wide = { dragThreshold: 20 };

    expect(classifyPress(start, { x: 112, y: 100 }, wide)).toBe("tap");
    expect(classifyPress(start, { x: 120, y: 100 }, wide)).toBe("drag");
  });
});
