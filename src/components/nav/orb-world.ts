/*
 * The orb world: a tiny registry of every physics body that is out in the
 * world (the nav head while it is away, the stressball on the play page), and
 * the one place orb-orb collisions are resolved.
 *
 * Each body keeps its own bounds and its own coordinate space (the nav head is
 * in viewport px, the stage orb in stage px); an entry's `origin()` says where
 * its (0, 0) sits in the viewport, re-read every advance, so scrolling or a
 * moving stage needs no event. The world runs the awake bodies together in the
 * same fixed substeps (cfg.step, 1/240 s) as the single-body flight, with the
 * pair test after every substep, so a launch at the speed cap (cfg.maxSpeed,
 * about 4270 px/s) moves 18 px a step against a 36 px diameter and cannot
 * tunnel. A body that is held or reduced
 * is immovable (infinite mass): it pushes the other and never moves. Nothing
 * here owns a timer: the hosts' rAF loops call `advance`, and when every body
 * sleeps no loop runs.
 */

import {
  SLING_DEFAULTS,
  clampDt,
  flightStep,
  impact,
  stepShape,
} from "./head-slingshot";
import type { Body, Bounds, SlingConfig, Vec } from "./head-slingshot";

/** A body in viewport coordinates for one contact test. */
export type Disc = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  /** 1 / mass; 0 is immovable (held, reduced motion). */
  invMass: number;
};

export type Hit = {
  /** Contact normal, from a to b. */
  nx: number;
  ny: number;
  /** Closing speed along the normal (px/s) before the impulse. */
  speed: number;
};

/**
 * Resolve one circle-circle overlap in place: a positional correction split by
 * inverse mass, then (if they were closing) an impulse along the contact
 * normal with `restitution` (0 under `cutoff`, so a resting touch does not
 * jitter). Momentum is conserved along the normal; an immovable disc just
 * pushes the other. Returns null when they do not overlap or cannot move.
 */
export function resolveContact(
  a: Disc,
  b: Disc,
  restitution: number,
  cutoff = 0,
): Hit | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const reach = a.radius + b.radius;
  const dist2 = dx * dx + dy * dy;

  if (dist2 >= reach * reach) return null;

  const invSum = a.invMass + b.invMass;

  if (invSum <= 0) return null;

  const dist = Math.sqrt(dist2);
  // Exactly stacked: pick an axis rather than divide by zero.
  const nx = dist > 1e-9 ? dx / dist : 1;
  const ny = dist > 1e-9 ? dy / dist : 0;
  const push = reach - dist;

  a.x -= nx * push * (a.invMass / invSum);
  a.y -= ny * push * (a.invMass / invSum);
  b.x += nx * push * (b.invMass / invSum);
  b.y += ny * push * (b.invMass / invSum);

  const closing = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;

  if (closing <= 0) return { nx, ny, speed: 0 };

  const e = closing < cutoff ? 0 : restitution;
  const j = ((1 + e) * closing) / invSum;

  a.vx -= j * a.invMass * nx;
  a.vy -= j * a.invMass * ny;
  b.vx += j * b.invMass * nx;
  b.vy += j * b.invMass * ny;

  return { nx, ny, speed: closing };
}

export type WorldEntry = {
  id: string;
  /** The body, in this entry's own coordinates. */
  body: Body;
  cfg: SlingConfig;
  /** Walls this body lives inside, in its own coordinates. Read every substep. */
  bounds: () => Bounds;
  /**
   * Where this body's (0, 0) is in the viewport, and how many viewport px one
   * of its px paints as (CSS zoom; default 1). Read once an advance.
   */
  origin: () => Vec & { scale?: number };
  /** 1 by default; a held or reduced body is made immovable by `immovable`. */
  mass?: number;
  /** Takes part in collisions right now (false: at home in the nav, or returning). */
  active: () => boolean;
  /** Held by the pointer, or reduced motion: acts as an infinite mass. */
  immovable: () => boolean;
  /** The host's phase is flight: the world steps this body. */
  integrates: () => boolean;
  /** Called on a hit by a body that is not integrating: put it in flight. */
  wake: () => void;
  /** Called on every hit, after the shape squash: the host may react. */
  hit?: (hit: Hit) => void;
  /** Set by `advance`: the last substep left this body asleep. */
  asleep: boolean;
};

const entries: WorldEntry[] = [];
let lastFrame = Number.NaN;

/** Add a body to the world; the returned function removes it. */
export function registerOrb(entry: WorldEntry): () => void {
  entries.push(entry);

  return () => {
    const i = entries.indexOf(entry);

    if (i >= 0) entries.splice(i, 1);
  };
}

/** How many bodies are registered (tests, debugging). */
export function orbCount(): number {
  return entries.length;
}

/** Forget every body and the frame stamp (tests). */
export function resetOrbWorld(): void {
  entries.length = 0;
  lastFrame = Number.NaN;
}

type Origin = Vec & { scale?: number };

const disc = (e: WorldEntry, o: Origin): Disc => ({
  x: e.body.x * (o.scale ?? 1) + o.x,
  y: e.body.y * (o.scale ?? 1) + o.y,
  vx: e.body.vx * (o.scale ?? 1),
  vy: e.body.vy * (o.scale ?? 1),
  radius: e.cfg.radius * (o.scale ?? 1),
  invMass: e.immovable() ? 0 : 1 / Math.max(e.mass ?? 1, 1e-6),
});

/**
 * Advance every integrating body by `dt` and resolve their contacts, in the
 * same fixed substeps as `stepFlight`. Called by each awake host's loop with
 * the rAF timestamp as `frame`; the first call of a frame does the work, the
 * rest are no-ops, so any number of loops can share one step. Alone, a body
 * moves exactly as `stepFlight` would move it.
 */
export function advanceOrbs(frame: number, dt: number): void {
  if (frame === lastFrame) return;
  lastFrame = frame;

  const live = entries.filter((e) => e.active());
  const origins = live.map((e) => e.origin());
  const cfg = live[0]?.cfg ?? SLING_DEFAULTS;
  let remaining = clampDt(dt, cfg);

  while (remaining > 1e-6) {
    const slice = Math.min(cfg.step, remaining);

    for (const e of live) {
      if (!e.integrates()) continue;

      e.asleep = flightStep(e.body, e.bounds(), slice, e.cfg);
      stepShape(e.body, slice, e.cfg);
    }

    for (let i = 0; i < live.length; i++) {
      for (let j = i + 1; j < live.length; j++) {
        const a = live[i];
        const b = live[j];
        const oa = origins[i];
        const ob = origins[j];
        const da = disc(a, oa);
        const db = disc(b, ob);
        const hit = resolveContact(
          da,
          db,
          Math.min(a.cfg.restitution, b.cfg.restitution),
          Math.max(a.cfg.bounceCutoff, b.cfg.bounceCutoff),
        );

        if (!hit) continue;

        const sa = oa.scale ?? 1;
        const sb = ob.scale ?? 1;

        a.body.x = (da.x - oa.x) / sa;
        a.body.y = (da.y - oa.y) / sa;
        a.body.vx = da.vx / sa;
        a.body.vy = da.vy / sa;
        b.body.x = (db.x - ob.x) / sb;
        b.body.y = (db.y - ob.y) / sb;
        b.body.vx = db.vx / sb;
        b.body.vy = db.vy / sb;

        // A slow touch (a pile at rest) neither squashes nor wakes anything.
        if (hit.speed < a.cfg.sleepSpeed) continue;

        for (const [e, d] of [
          [a, da],
          [b, db],
        ] as const) {
          if (d.invMass === 0) continue;

          e.body.grounded = false;
          e.asleep = false;
          impact(e.body, hit.nx, hit.ny, hit.speed, e.cfg);
          if (!e.integrates()) e.wake();
          e.hit?.(hit);
        }
      }
    }

    remaining -= slice;
  }

  for (const e of live) {
    if (e.integrates() && e.asleep) {
      // Under sleepSpeed: the loop may stop, as in stepFlight.
      e.body.vx = 0;
      e.body.omega = 0;
    }
  }
}
