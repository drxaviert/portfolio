import { describe, expect, it } from "vitest";
import {
  SLING_DEFAULTS as cfg,
  launchVelocity,
  pullOffset,
  rubber,
  stepFlight,
  stepReturn,
} from "./head-slingshot";
import type { Body } from "./head-slingshot";

const fresh = (over: Partial<Body> = {}): Body => ({
  x: 100,
  y: 100,
  vx: 0,
  vy: 0,
  angle: 0,
  omega: 0,
  grounded: false,
  ...over,
});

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

  it("never leaves the viewport, even with a huge dt, and comes to rest", () => {
    const bounds = { width: 600, height: 400 };
    const body = fresh({ vx: 3200, vy: -3200 });
    let rest = false;

    for (let i = 0; i < 60 * 30 && !rest; i++) {
      rest = stepFlight(body, bounds, i % 7 === 0 ? 0.5 : 1 / 60, cfg);
      expect(body.x).toBeGreaterThanOrEqual(cfg.radius - 1e-6);
      expect(body.x).toBeLessThanOrEqual(bounds.width - cfg.radius + 1e-6);
      expect(body.y).toBeGreaterThanOrEqual(cfg.radius - 1e-6);
      expect(body.y).toBeLessThanOrEqual(bounds.height - cfg.radius + 1e-6);
    }

    expect(rest).toBe(true);
    expect(body.y).toBeCloseTo(bounds.height - cfg.radius, 3);
  });

  it("a shrinking viewport re-clamps the head", () => {
    const body = fresh({ x: 900, y: 700, grounded: true });

    stepFlight(body, { width: 300, height: 200 }, 1 / 60, cfg);

    expect(body.x).toBeLessThanOrEqual(300 - cfg.radius);
    expect(body.y).toBeLessThanOrEqual(200 - cfg.radius);
  });

  it("the return spring settles on the slot", () => {
    const body = fresh({ x: 500, y: 300, angle: 2 });
    let done = false;

    for (let i = 0; i < 60 * 10 && !done; i++) {
      done = stepReturn(body, { x: 20, y: 20 }, 1 / 60, cfg);
    }

    expect(done).toBe(true);
  });
});
