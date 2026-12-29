import { describe, expect, it } from "vitest";
import {
  SLING_DEFAULTS,
  newBody,
  shapeAxis,
  shapeMatrix,
  spinGate,
  stretchFraction,
  stretchRefSpeed,
  stepFlight,
  stepShape,
} from "./head-slingshot";

/** These pin the shape maths at full strength; the shipped default is 0.4. */
const cfg = { ...SLING_DEFAULTS, deformStrength: 1 };
const BOUNDS = { width: 600, height: 400 };
const DT = 1 / 60;
const det = (m: number[]) => m[0] * m[3] - m[1] * m[2];

/** Scale of the matrix along a world-space direction. */
const along = (m: number[], theta: number) => {
  const x = Math.cos(theta);
  const y = Math.sin(theta);

  return Math.hypot(m[0] * x + m[2] * y, m[1] * x + m[3] * y);
};

describe("no auto return", () => {
  it("has no return timer or flight cap in the config", () => {
    for (const key of ["returnDelay", "maxFlightMs", "calmSpeed"]) {
      expect(key in cfg).toBe(false);
    }
  });

  it("a head put to sleep stays exactly where it lies, however long you wait", () => {
    const body = newBody({ x: 200, y: 60, vx: 700, vy: -200 });
    let asleep = false;

    for (let i = 0; i < 60 * 120 && !asleep; i++) {
      asleep = stepFlight(body, BOUNDS, DT, cfg);
    }

    expect(asleep).toBe(true);

    const { x, y } = body;

    for (let i = 0; i < 60 * 60; i++) stepFlight(body, BOUNDS, DT, cfg);
    expect(body.x).toBeCloseTo(x, 3);
    expect(body.y).toBeCloseTo(y, 3);
    expect(body.y).toBeCloseTo(BOUNDS.height - cfg.radius, 3);
  });

  it("a resting head re-clamps when the viewport shrinks (host wakes it on resize)", () => {
    const body = newBody({ x: 500, y: 380, grounded: true });

    stepFlight(body, { width: 300, height: 200 }, DT, cfg);

    expect(body.x).toBeLessThanOrEqual(300 - cfg.radius);
    expect(body.y).toBeLessThanOrEqual(200 - cfg.radius);
  });
});

describe("squash and stretch", () => {
  /** Run the shape spring to steady state for a velocity. */
  const settled = (vx: number, vy: number) => {
    const body = newBody({ x: 300, y: 100, vx, vy });

    for (let i = 0; i < 120; i++) stepShape(body, DT, cfg);

    return body;
  };

  it("every shape keeps volume (det 1) and stays under the cap", () => {
    for (const [vx, vy] of [
      [0, 0],
      [300, 0],
      [900, -700],
      [-3000, 3000],
    ]) {
      const m = shapeMatrix(settled(vx, vy), cfg);

      expect(det(m)).toBeCloseTo(1, 9);
      expect(
        Math.max(along(m, 0), along(m, 1), along(m, 2), along(m, 3)),
      ).toBeLessThanOrEqual(1.3 + 1e-6);
    }
  });

  it("the stretch axis follows the velocity angle, in every direction", () => {
    for (let deg = -170; deg <= 180; deg += 30) {
      const theta = (deg * Math.PI) / 180;
      const body = settled(Math.cos(theta) * 900, Math.sin(theta) * 900);
      const { axis } = shapeAxis(body);
      const m = shapeMatrix(body, cfg);
      const diff = Math.abs(
        Math.atan2(Math.sin(axis - theta), Math.cos(axis - theta)),
      );

      // The axis has no direction: equal to theta modulo PI.
      expect(Math.min(diff, Math.PI - diff)).toBeLessThan(0.02);
      expect(along(m, theta)).toBeGreaterThan(along(m, theta + Math.PI / 2));
      expect(along(m, theta)).toBeGreaterThan(1.1);
    }
  });

  it("the axis turns with the velocity through an arc (no held or snapped axis)", () => {
    const body = newBody({ x: 300, y: 100 });
    let prev = 0;

    for (let i = 0; i <= 90; i++) {
      const theta = (i * 2 * Math.PI) / 180;

      body.vx = Math.cos(theta) * 900;
      body.vy = Math.sin(theta) * 900;
      stepShape(body, DT, cfg);

      const { axis } = shapeAxis(body);
      // The axis has no direction, so compare modulo PI.
      const wrapped =
        Math.atan2(Math.sin(2 * (axis - prev)), Math.cos(2 * (axis - prev))) /
        2;

      if (i > 10) expect(Math.abs(wrapped)).toBeLessThan(0.2);
      prev = axis;
    }

    // 180 degrees of travel ends on the same (direction-less) axis it began with.
    expect(Math.abs(Math.sin(prev))).toBeLessThan(0.35);
  });

  it("the reference speed is derived from maxPull x launchPower, so it follows the knobs", () => {
    expect(stretchRefSpeed(cfg)).toBe(cfg.maxPull * cfg.launchPower);
    expect(stretchRefSpeed({ ...cfg, launchPower: 6 })).toBe(cfg.maxPull * 6);
    expect(stretchFraction(0, cfg)).toBe(0);
    expect(stretchFraction(stretchRefSpeed(cfg), cfg)).toBe(1);
  });

  it("stretch rises monotonically with speed and is not saturated at mid speeds", () => {
    const ref = stretchRefSpeed(cfg);
    const speeds = [0, 0.1, 0.2, 0.35, 0.5, 0.65, 0.8, 1].map((f) => f * ref);
    const ms = speeds.map((s) => shapeAxis(settled(s, 0)).m);

    for (let i = 1; i < ms.length; i++)
      expect(ms[i]).toBeGreaterThan(ms[i - 1]);

    // Mid speed is well short of the cap, and the top half still moves a lot.
    const cap = Math.log(1 + cfg.stretchAmount);

    expect(ms[4]).toBeLessThan(cap * 0.8);
    expect(ms[7] - ms[4]).toBeGreaterThan(cap * 0.25);
    expect(ms[7]).toBeCloseTo(cap, 3);
    // Near round at low speed.
    expect(ms[1]).toBeLessThan(cap * 0.2);
  });

  it("the stretch tracks speed within a couple of frames (no smoothing-away)", () => {
    const body = newBody({ x: 300, y: 100, vx: stretchRefSpeed(cfg) });
    const target = Math.log(1 + cfg.stretchAmount);

    for (let i = 0; i < 2; i++) stepShape(body, DT, cfg);
    expect(shapeAxis(body).m).toBeGreaterThan(target * 0.7);

    // And lets go as quickly when the head slows (e.g. at the apex of an arc).
    body.vx = 200;
    for (let i = 0; i < 2; i++) stepShape(body, DT, cfg);
    expect(shapeAxis(body).m).toBeLessThan(target * 0.5);
  });

  it("the impact wobble lives on the soft spring: flat at impact, relaxes with overshoot", () => {
    const body = newBody({ x: 300, y: 380, vx: 0, vy: 1500 });

    stepFlight(body, BOUNDS, 1 / 240, cfg);

    const flat = shapeAxis(body).m;

    expect(flat).toBeGreaterThan(0.1);
    expect(Math.hypot(body.ip, body.iq)).toBeGreaterThan(0.05);

    let crossed = false;
    let prevIp = body.ip;

    for (let i = 0; i < 90; i++) {
      stepShape(body, DT, cfg);
      if (Math.sign(body.ip) !== Math.sign(prevIp) && body.ip !== 0)
        crossed = true;
      prevIp = body.ip;
    }

    expect(crossed).toBe(true); // underdamped
    expect(Math.hypot(body.ip, body.iq)).toBeLessThan(0.02); // and settles
  });

  it("an impact flattens along the wall normal, scaled by speed", () => {
    const floor = BOUNDS.height - cfg.radius;
    const soft = newBody({ x: 300, y: floor - 1, vx: 0, vy: 400 });
    const hard = newBody({ x: 300, y: floor - 1, vx: 300, vy: 1600 });

    stepFlight(soft, BOUNDS, 1 / 240, cfg);
    stepFlight(hard, BOUNDS, 1 / 240, cfg);

    expect(shapeAxis(hard).m).toBeGreaterThan(shapeAxis(soft).m);

    const m = shapeMatrix(hard, cfg);

    // Flat against the floor: shorter along the vertical normal, wider across.
    expect(along(m, Math.PI / 2)).toBeLessThan(1);
    expect(along(m, 0)).toBeGreaterThan(1);
    expect(along(m, Math.PI / 2)).toBeGreaterThanOrEqual(
      1 - cfg.squashAmount - 1e-6,
    );
  });

  it("rolling on the floor flattens slightly at the contact", () => {
    const body = newBody({
      x: 300,
      y: BOUNDS.height - cfg.radius,
      vx: 5,
      grounded: true,
    });

    for (let i = 0; i < 90; i++) stepShape(body, DT, cfg);

    const m = shapeMatrix(body, cfg);

    expect(along(m, 0)).toBeGreaterThan(1);
    expect(along(m, Math.PI / 2)).toBeLessThan(1);
    expect(along(m, 0)).toBeLessThan(1.1);
  });

  it("master strength: 0x is a round head, 2x roughly doubles mid-speed deformation, volume kept", () => {
    const mid = stretchRefSpeed(cfg) * 0.5;
    const at = (deformStrength: number) => {
      const c = { ...cfg, deformStrength };
      const body = newBody({ x: 300, y: 100, vx: mid });

      for (let i = 0; i < 120; i++) stepShape(body, DT, c);

      return { m: shapeMatrix(body, c), e: shapeAxis(body).m };
    };
    const zero = at(0).m;

    expect(zero[0]).toBeCloseTo(1, 9);
    expect(zero[3]).toBeCloseTo(1, 9);
    expect(Math.abs(zero[1])).toBeLessThan(1e-9);

    const one = at(1).e;
    const two = at(2).e;

    expect(two / one).toBeGreaterThan(1.7);
    expect(two / one).toBeLessThan(2.3);

    for (const k of [0, 0.5, 1, 1.5, 2, 2.5]) {
      expect(det(at(k).m)).toBeCloseTo(1, 9);
    }

    // The cap scales with strength but stays sane (<= 1.75 along the axis).
    const hot = { ...cfg, deformStrength: 2.5 };
    const fast = newBody({ x: 300, y: 100, vx: 5000 });

    for (let i = 0; i < 120; i++) stepShape(fast, DT, hot);
    expect(along(shapeMatrix(fast, hot), 0)).toBeLessThanOrEqual(1.75 + 1e-6);
    expect(along(shapeMatrix(fast, hot), 0)).toBeGreaterThan(1.5);
  });

  it("amount 0 is the identity", () => {
    const off = { ...cfg, stretchAmount: 0, squashAmount: 0, rollFlatten: 0 };
    const body = newBody({ vx: 900, vy: 300 });

    for (let i = 0; i < 60; i++) stepShape(body, DT, off);

    const m = shapeMatrix(body, off);

    expect(m[0]).toBeCloseTo(1, 6);
    expect(m[3]).toBeCloseTo(1, 6);
  });
});

describe("round while spinning (pf-5lp.54)", () => {
  const run = (body: ReturnType<typeof newBody>, frames = 120) => {
    for (let i = 0; i < frames; i++) stepShape(body, DT, cfg);

    return body;
  };

  it("a spinning head at speed has the identity speed stretch", () => {
    const body = run(
      newBody({
        x: 300,
        y: 100,
        vx: stretchRefSpeed(cfg),
        vy: -300,
        omega: 20,
      }),
    );

    expect(Math.hypot(body.p, body.q)).toBeLessThan(1e-9);
    for (const [i, v] of shapeMatrix(body, cfg).entries()) {
      expect(v).toBeCloseTo(i === 0 || i === 3 ? 1 : 0, 6);
    }
  });

  it("a non-spinning fast head still stretches", () => {
    const body = run(newBody({ x: 300, y: 100, vx: stretchRefSpeed(cfg) }));

    expect(shapeAxis(body).m).toBeGreaterThan(
      Math.log(1 + cfg.stretchAmount) * 0.9,
    );
  });

  it("a spinning roller does not flatten; a non-spinning one does", () => {
    const floor = BOUNDS.height - cfg.radius;
    const spin = run(
      newBody({
        x: 300,
        y: floor,
        vx: 300,
        grounded: true,
        omega: 300 / cfg.radius,
      }),
    );
    const still = run(
      newBody({ x: 300, y: floor, vx: 300, grounded: true, omega: 0 }),
    );

    expect(Math.hypot(spin.p, spin.q)).toBeLessThan(1e-9);
    expect(shapeAxis(still).m).toBeGreaterThan(0.01);
  });

  it("impact squash still lands on a spinning head, along the wall normal", () => {
    const floor = BOUNDS.height - cfg.radius;
    const body = newBody({
      x: 300,
      y: floor - 1,
      vx: 300,
      vy: 1600,
      omega: 25,
    });

    stepFlight(body, BOUNDS, 1 / 240, cfg);

    const m = shapeMatrix(body, cfg);

    expect(along(m, Math.PI / 2)).toBeLessThan(0.9);
    expect(along(m, 0)).toBeGreaterThan(1);
  });

  it("the gate is smooth: no jump across the ramp, 1 below start, 0 above full", () => {
    expect(spinGate(0, cfg)).toBe(1);
    expect(spinGate(cfg.spinStart, cfg)).toBe(1);
    expect(spinGate(cfg.spinFull, cfg)).toBe(0);
    expect(spinGate(-cfg.spinFull * 3, cfg)).toBe(0);

    let prev = spinGate(0, cfg);
    let maxStep = 0;

    for (let w = 0; w <= cfg.spinFull + 2; w += 0.01) {
      const g = spinGate(w, cfg);

      expect(g).toBeLessThanOrEqual(prev + 1e-12); // monotone
      maxStep = Math.max(maxStep, prev - g);
      prev = g;
    }

    expect(maxStep).toBeLessThan(0.01);
  });

  it("spin starting mid-flight eases the stretch out through the spring (no pop)", () => {
    const body = run(newBody({ x: 300, y: 100, vx: stretchRefSpeed(cfg) }));
    let last = shapeAxis(body).m;
    let worst = 0;

    for (let i = 0; i < 120; i++) {
      body.omega = Math.min(i * 0.2, cfg.spinFull + 2);
      stepShape(body, DT, cfg);

      const m = shapeAxis(body).m;

      worst = Math.max(worst, Math.abs(m - last));
      last = m;
    }

    expect(worst).toBeLessThan(0.02);
    expect(last).toBeLessThan(1e-6);
  });
});
