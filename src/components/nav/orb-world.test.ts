import { afterEach, describe, expect, it, vi } from "vitest";
import { SLING_DEFAULTS, newBody } from "./head-slingshot";
import type { Body } from "./head-slingshot";
import {
  advanceOrbs,
  orbCount,
  registerOrb,
  resetOrbWorld,
  resolveContact,
} from "./orb-world";
import type { Disc, WorldEntry } from "./orb-world";

afterEach(resetOrbWorld);

const disc = (over: Partial<Disc> = {}): Disc => ({
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  radius: 18,
  invMass: 1,
  ...over,
});

describe("resolveContact", () => {
  it("separates an overlap and conserves momentum along the normal", () => {
    const a = disc({ x: 0, vx: 600 });
    const b = disc({ x: 30, vx: -200 });
    const before = a.vx + b.vx;
    const hit = resolveContact(a, b, 0.72, 26);

    expect(hit).not.toBeNull();
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeCloseTo(36, 6);
    expect(a.vx + b.vx).toBeCloseTo(before, 6);
    // Equal masses, e = 0.72: relative velocity reverses at 0.72 of its size.
    expect(b.vx - a.vx).toBeCloseTo(0.72 * 800, 6);
    expect(hit?.speed).toBeCloseTo(800, 6);
  });

  it("ignores bodies that do not overlap, and a pair that cannot move", () => {
    expect(resolveContact(disc(), disc({ x: 40 }), 0.7)).toBeNull();
    expect(
      resolveContact(disc({ invMass: 0 }), disc({ x: 10, invMass: 0 }), 0.7),
    ).toBeNull();
  });

  it("does not bounce a slow touch (under the cutoff)", () => {
    const a = disc({ vx: 10 });
    const b = disc({ x: 30 });

    resolveContact(a, b, 0.72, 26);

    expect(a.vx).toBeCloseTo(b.vx, 6);
  });

  it("treats a held (immovable) body as a wall that pushes the other", () => {
    const held = disc({ x: 0, invMass: 0 });
    const flying = disc({ x: 30, vx: -500 });

    resolveContact(held, flying, 0.72, 26);

    expect(held.x).toBe(0);
    expect(held.vx).toBe(0);
    expect(flying.x).toBeCloseTo(36, 6);
    expect(flying.vx).toBeCloseTo(0.72 * 500, 6);
  });
});

type Phase = { v: string };

function entryFor(
  id: string,
  body: Body,
  over: Partial<WorldEntry> = {},
  phase: Phase = { v: "flight" },
) {
  const wake = vi.fn(() => {
    phase.v = "flight";
  });
  const entry: WorldEntry = {
    id,
    body,
    cfg: SLING_DEFAULTS,
    bounds: () => ({ width: 400, height: 300 }),
    origin: () => ({ x: 0, y: 0 }),
    active: () => true,
    immovable: () => false,
    integrates: () => phase.v === "flight",
    wake,
    asleep: false,
    ...over,
  };

  return { entry, wake };
}

describe("advanceOrbs", () => {
  it("exchanges momentum between two flying bodies, and registers cleanly", () => {
    const a = newBody({ x: 100, y: 100, vx: 800 });
    const b = newBody({ x: 160, y: 100, vx: -800 });
    const off = [
      registerOrb(entryFor("a", a).entry),
      registerOrb(entryFor("b", b).entry),
    ];

    expect(orbCount()).toBe(2);
    advanceOrbs(1, 1 / 60);

    expect(a.vx).toBeLessThan(0);
    expect(b.vx).toBeGreaterThan(0);
    expect(Math.hypot(b.x - a.x, b.y - a.y)).toBeGreaterThanOrEqual(35.9);
    off.forEach((f) => f());
    expect(orbCount()).toBe(0);
  });

  it("does not tunnel at the speed cap", () => {
    const a = newBody({ x: 50, y: 150, vx: SLING_DEFAULTS.maxSpeed });
    const b = newBody({ x: 250, y: 150 });

    registerOrb(entryFor("a", a).entry);
    registerOrb(entryFor("b", b, {}, { v: "rest" }).entry);
    advanceOrbs(1, 1 / 30);

    expect(a.x).toBeLessThan(b.x);
  });

  it("wakes a sleeping body on impact and squashes both", () => {
    const flying = newBody({ x: 60, y: 280, vx: 900 });
    const sleeper = newBody({ x: 100, y: 280 });
    const s = entryFor("s", sleeper, {}, { v: "rest" });

    registerOrb(entryFor("f", flying).entry);
    registerOrb(s.entry);
    advanceOrbs(1, 1 / 60);

    expect(s.wake).toHaveBeenCalled();
    expect(sleeper.vx).toBeGreaterThan(0);
    expect(Math.hypot(sleeper.ip, sleeper.iq)).toBeGreaterThan(0);
    expect(Math.hypot(flying.ip, flying.iq)).toBeGreaterThan(0);
  });

  it("a held body does not move and is not woken", () => {
    const held = newBody({ x: 100, y: 100 });
    const flying = newBody({ x: 150, y: 100, vx: -900 });
    const h = entryFor("h", held, { immovable: () => true }, { v: "drag" });

    registerOrb(h.entry);
    registerOrb(entryFor("f", flying).entry);
    advanceOrbs(1, 1 / 60);

    expect(held.x).toBe(100);
    expect(held.vx).toBe(0);
    expect(h.wake).not.toHaveBeenCalled();
    expect(flying.vx).toBeGreaterThan(0);
  });

  it("clamps each body to its own stage bounds", () => {
    const a = newBody({ x: 20, y: 40, vx: -2000 });
    const b = newBody({ x: 190, y: 50, vx: 2000 });
    const small = () => ({ width: 200, height: 100 });

    registerOrb(entryFor("a", a, { bounds: small }).entry);
    advanceOrbs(1, 1 / 30);
    expect(a.x).toBeGreaterThanOrEqual(18);
    expect(a.vx).toBeGreaterThan(0);

    resetOrbWorld();
    registerOrb(entryFor("b", b, { bounds: small }).entry);
    advanceOrbs(2, 1 / 30);
    expect(b.x).toBeLessThanOrEqual(200 - 18);
  });

  it("skips bodies that are not active (the head at home in the nav)", () => {
    const home = newBody({ x: 100, y: 100 });
    const flying = newBody({ x: 110, y: 100, vx: -500 });

    registerOrb(entryFor("home", home, { active: () => false }).entry);
    registerOrb(entryFor("f", flying).entry);
    advanceOrbs(1, 1 / 60);

    expect(home.vx).toBe(0);
    expect(flying.vx).toBeLessThan(0);
  });

  it("uses each entry's origin (the stage sits elsewhere in the viewport)", () => {
    // Stage at viewport x=300; its body at local x=20 is at viewport 320.
    const stage = newBody({ x: 20, y: 100 });
    const nav = newBody({ x: 290, y: 100, vx: 600 });

    registerOrb(
      entryFor(
        "stage",
        stage,
        { origin: () => ({ x: 300, y: 0 }) },
        { v: "rest" },
      ).entry,
    );
    registerOrb(
      entryFor("nav", nav, { bounds: () => ({ width: 1000, height: 300 }) })
        .entry,
    );
    advanceOrbs(1, 1 / 60);

    expect(stage.vx).toBeGreaterThan(0);
    expect(nav.vx).toBeLessThan(600);
  });

  it("converts a zoomed stage (scale < 1) to viewport px and back", () => {
    // Stage painted at 0.5: local x=40 is viewport 20 + 40 * 0.5 = 40; radius 9.
    const stage = newBody({ x: 40, y: 100 });
    const nav = newBody({ x: 20, y: 50, vx: 600 });

    registerOrb(
      entryFor(
        "stage",
        stage,
        { origin: () => ({ x: 20, y: 0, scale: 0.5 }) },
        { v: "rest" },
      ).entry,
    );
    registerOrb(entryFor("nav", nav).entry);
    nav.y = 50;
    stage.y = 50 / 0.5;
    advanceOrbs(1, 1 / 60);

    expect(stage.vx).toBeGreaterThan(0);
    // Back in local px: the stage body moved by less than the viewport push.
    expect(stage.vx).toBeLessThan(600 / 0.5);
  });

  it("is a no-op when advanced twice with the same frame stamp", () => {
    const a = newBody({ x: 100, y: 100, vx: 100 });

    registerOrb(entryFor("a", a).entry);
    advanceOrbs(5, 1 / 60);

    const x = a.x;

    advanceOrbs(5, 1 / 60);
    expect(a.x).toBe(x);
  });
});
