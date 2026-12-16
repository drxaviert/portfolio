/*
 * Slingshot physics for the nav head, as pure functions over plain objects.
 * No DOM, no React, no timers: the host (head-slingshot-host.tsx) owns the
 * pointer events and the rAF loop and calls these with a clamped dt, so the
 * maths is unit-testable and every number a designer would tune is in ONE
 * config object (`SLING_DEFAULTS`) that the prototype's knobs edit.
 *
 * Motion only ever decays naturally: there is no "rest" that snaps velocity to
 * zero. The only cut-off is `sleepSpeed`, far below one pixel per second of
 * travel, which exists so the loop can stop; it cannot be seen.
 */

export type SlingConfig = {
  /** Farthest the head can be pulled from its slot (px) before the band resists. */
  maxPull: number;
  /** Past maxPull, extra travel asymptotes to this many extra px (rubber band). */
  rubberSoft: number;
  /** A pull shorter than this is a cancel, not a launch (px). */
  minPull: number;
  /** Movement before a press becomes a drag (px). Below it the click survives. */
  dragThreshold: number;
  /** Launch speed (px/s) per px of pull. */
  launchPower: number;
  /** Cap on launch speed (px/s) so a long pull cannot tunnel. */
  maxSpeed: number;
  /** Downward acceleration (px/s²). */
  gravity: number;
  /** Speed kept after hitting a wall (0 dead, 1 perfect bounce). */
  restitution: number;
  /** Tangential speed lost per wall IMPACT (0..1), not per frame of contact. */
  wallFriction: number;
  /** Air drag: exp(-airDamping * dt) on velocity (1/s). */
  airDamping: number;
  /** Rolling drag on the floor, viscous part (1/s). */
  floorDamping: number;
  /** Rolling drag on the floor, constant part (px/s²). Never reverses the roll. */
  rollFriction: number;
  /** Impacts slower than this (px/s) stop bouncing: the bounce is under 0.2px high. */
  bounceCutoff: number;
  /** Rolling slower than this (px/s) sleeps the loop. Invisible: ~0.03px a frame. */
  sleepSpeed: number;
  /** Return spring (only a click or Esc sends the head home; nothing is automatic) stiffness (1/s², unit mass). */
  returnStiffness: number;
  /** Return spring damping ratio (1 = critical; <1 overshoots slightly). */
  returnDamping: number;
  /** Floor contact: how fast spin locks to rolling, omega = vx / radius (1/s). */
  rollLock: number;
  /** Launch spin as a fraction of horizontal speed / (radius * 6). 0 = none. */
  spin: number;
  /** Head radius (px). The real orb is 36px. */
  radius: number;
  /** Max stretch along the velocity: length is 1 + stretchAmount * tanh(speed / ref). */
  stretchAmount: number;
  /** Speed (px/s) where the stretch reaches ~76% of its max (tanh(1)). */
  stretchRefSpeed: number;
  /** Max impact squash along the wall normal: normal scale is 1 - squashAmount at full hit. */
  squashAmount: number;
  /** Impact speed (px/s) at which the squash reaches its max. */
  squashRefSpeed: number;
  /** Flattening at floor contact while rolling: extra stretch along the floor. */
  rollFlatten: number;
  /** The shape's own spring: it lags the target and overshoots (jelly). */
  shapeStiffness: number;
  shapeDamping: number;
  /** Frame dt ceiling (s) so a slow CPU or a resumed tab cannot tunnel walls. */
  maxDt: number;
  /** Physics substep (s): integration is fixed-step for refresh-rate independence. */
  step: number;
  /** Time constant (ms) for the catch-up when grabbing a head far from the slot. */
  grabCatchUpMs: number;
  /** Reduced motion: pull cap (px), no launch, critical return. */
  reducedMaxPull: number;
};

export const SLING_DEFAULTS: SlingConfig = {
  maxPull: 150,
  rubberSoft: 60,
  minPull: 14,
  dragThreshold: 5,
  launchPower: 12,
  maxSpeed: 3200,
  gravity: 1800,
  restitution: 0.72,
  wallFriction: 0.06,
  airDamping: 0.15,
  floorDamping: 0.45,
  rollFriction: 70,
  bounceCutoff: 26,
  sleepSpeed: 1.5,
  returnStiffness: 180,
  returnDamping: 0.78,
  rollLock: 40,
  spin: 1,
  radius: 18,
  stretchAmount: 0.3,
  stretchRefSpeed: 1100,
  squashAmount: 0.22,
  squashRefSpeed: 1400,
  rollFlatten: 0.05,
  shapeStiffness: 700,
  shapeDamping: 0.42,
  maxDt: 1 / 30,
  step: 1 / 240,
  grabCatchUpMs: 90,
  reducedMaxPull: 14,
};

export type Vec = { x: number; y: number };

export type Body = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  /** Rotation (rad) and spin (rad/s). */
  angle: number;
  omega: number;
  /** True while in contact with the floor. */
  grounded: boolean;
  /**
   * Shape state: a volume-preserving stretch as a double-angle vector
   * (p, q) = m * (cos 2a, sin 2a), where `a` is the stretch axis and `m` is
   * ln(length scale). The double angle makes the axis a smooth, direction-less
   * quantity: it turns with the velocity every frame, never snaps at 180 degrees,
   * and a spring on (p, q) gives the lag and overshoot. (pv, qv) are its rates.
   */
  p: number;
  q: number;
  pv: number;
  qv: number;
};

export const newBody = (over: Partial<Body> = {}): Body => ({
  x: 0,
  y: 0,
  vx: 0,
  vy: 0,
  angle: 0,
  omega: 0,
  grounded: false,
  p: 0,
  q: 0,
  pv: 0,
  qv: 0,
  ...over,
});

export type Bounds = { width: number; height: number };

/** Rubber-band: 1:1 up to `maxPull`, then asymptotes to maxPull + rubberSoft. */
export function rubber(distance: number, cfg: SlingConfig): number {
  if (distance <= cfg.maxPull) return distance;

  const over = distance - cfg.maxPull;

  return cfg.maxPull + cfg.rubberSoft * (1 - Math.exp(-over / cfg.rubberSoft));
}

/** The head's displayed offset from the slot for a raw pointer offset. */
export function pullOffset(raw: Vec, cfg: SlingConfig): Vec {
  const length = Math.hypot(raw.x, raw.y);

  if (length === 0) return { x: 0, y: 0 };

  const shown = Math.min(rubber(length, cfg), length);
  const scale = shown / length;

  return { x: raw.x * scale, y: raw.y * scale };
}

/** Launch velocity for a displayed pull offset, or null if it is under minPull. */
export function launchVelocity(offset: Vec, cfg: SlingConfig): Vec | null {
  const length = Math.hypot(offset.x, offset.y);

  if (length < cfg.minPull) return null;

  const speed = Math.min(length * cfg.launchPower, cfg.maxSpeed);

  return { x: (-offset.x / length) * speed, y: (-offset.y / length) * speed };
}

/** Clamp a frame's dt so a hitch cannot tunnel the head through a wall. */
export function clampDt(dt: number, cfg: SlingConfig): number {
  return Math.min(Math.max(dt, 0), cfg.maxDt);
}

/** The (p, q) vector of a stretch of log-length `m` along axis angle `axis`. */
export function stretchVector(axis: number, m: number): Vec {
  return { x: m * Math.cos(2 * axis), y: m * Math.sin(2 * axis) };
}

/** Largest log-length the shape may reach (the config's biggest stretch or squash). */
export function maxLog(cfg: SlingConfig): number {
  const squash = cfg.squashAmount < 1 ? 1 / (1 - cfg.squashAmount) - 1 : Infinity;

  return Math.log(1 + Math.max(cfg.stretchAmount, Math.min(squash, 1)));
}

/**
 * Register an impact: flatten against the wall along its normal, scaled by
 * impact speed. A squash along the normal is a stretch along the tangent, so it
 * is written straight into the shape state; the shape spring then rebounds it
 * into the stretch of the outgoing velocity, overshooting a little.
 */
function impact(body: Body, nx: number, ny: number, speed: number, cfg: SlingConfig) {
  const s = cfg.squashAmount * Math.min(speed / cfg.squashRefSpeed, 1);
  const m = -Math.log(1 - Math.min(s, 0.95));

  if (m < 0.01) return;

  const v = stretchVector(Math.atan2(ny, nx) + Math.PI / 2, m);

  body.p = v.x;
  body.q = v.y;
  body.pv = 0;
  body.qv = 0;
}

/** The stretch the velocity asks for: 1 + k tanh(speed / ref), plus floor flattening. */
export function shapeTarget(body: Body, cfg: SlingConfig): Vec {
  const speed = Math.hypot(body.vx, body.vy);
  const m = Math.log(1 + cfg.stretchAmount * Math.tanh(speed / cfg.stretchRefSpeed));
  const t =
    speed > 1e-3
      ? stretchVector(Math.atan2(body.vy, body.vx), m)
      : { x: 0, y: 0 };

  // Rolling on the floor: a slight flattening at the contact (long along the floor).
  if (body.grounded) t.x += Math.log(1 + cfg.rollFlatten);

  return t;
}

/**
 * Advance the shape spring in fixed substeps toward `target` (default: what the
 * velocity asks for; the slingshot pull passes its own). Underdamped, so the
 * head lags its motion and wobbles a little after an impact.
 */
export function stepShape(
  body: Body,
  dt: number,
  cfg: SlingConfig,
  target?: Vec,
): void {
  let remaining = clampDt(dt, cfg);
  const c = 2 * cfg.shapeDamping * Math.sqrt(cfg.shapeStiffness);

  while (remaining > 1e-6) {
    const slice = Math.min(cfg.step, remaining);
    const t = target ?? shapeTarget(body, cfg);

    body.pv += (cfg.shapeStiffness * (t.x - body.p) - c * body.pv) * slice;
    body.qv += (cfg.shapeStiffness * (t.y - body.q) - c * body.qv) * slice;
    body.p += body.pv * slice;
    body.q += body.qv * slice;
    remaining -= slice;
  }
}

/** One fixed physics step of the flight. Mutates `body`; true once asleep. */
function flightStep(body: Body, bounds: Bounds, dt: number, cfg: SlingConfig): boolean {
  const r = cfg.radius;
  const left = r;
  const right = Math.max(left, bounds.width - r);
  const top = r;
  const floor = Math.max(top, bounds.height - r);

  body.vy += cfg.gravity * dt;

  const air = Math.exp(-cfg.airDamping * dt);

  body.vx *= air;
  body.vy *= air;

  if (body.grounded) {
    // Rolling resistance: viscous + a constant that tapers to zero, never past it.
    body.vx *= Math.exp(-cfg.floorDamping * dt);

    const drag = Math.min(Math.abs(body.vx), cfg.rollFriction * dt);

    body.vx -= Math.sign(body.vx) * drag;
  }

  body.x += body.vx * dt;
  body.y += body.vy * dt;
  body.angle += body.omega * dt;

  if (body.x < left) {
    impact(body, 1, 0, Math.abs(body.vx), cfg);
    body.x = left;
    body.vx = Math.abs(body.vx) * cfg.restitution;
    body.vy *= 1 - cfg.wallFriction;
  } else if (body.x > right) {
    impact(body, -1, 0, Math.abs(body.vx), cfg);
    body.x = right;
    body.vx = -Math.abs(body.vx) * cfg.restitution;
    body.vy *= 1 - cfg.wallFriction;
  }

  if (body.y < top) {
    impact(body, 0, 1, Math.abs(body.vy), cfg);
    body.y = top;
    body.vy = Math.abs(body.vy) * cfg.restitution;
    body.vx *= 1 - cfg.wallFriction;
  }

  body.grounded = false;

  if (body.y >= floor) {
    const hit = body.vy;

    body.y = floor;

    if (hit < cfg.bounceCutoff) {
      // Resting contact (gravity alone adds g*dt a step). Not a stop: it rolls on.
      body.vy = 0;
      body.grounded = true;
    } else {
      impact(body, 0, -1, hit, cfg);
      body.vy = -hit * cfg.restitution;
      body.vx *= 1 - cfg.wallFriction;
    }
  }

  if (body.grounded) {
    // In contact, spin follows the roll: omega = vx / r (eased in, so a landing blends).
    const target = (body.vx / r) * cfg.spin;
    const k = Math.min(cfg.rollLock * dt, 1);

    body.omega += (target - body.omega) * k;
  }

  return body.grounded && Math.abs(body.vx) < cfg.sleepSpeed;
}

/** Advance the flight by `dt` seconds in fixed substeps. True once asleep. */
export function stepFlight(
  body: Body,
  bounds: Bounds,
  dt: number,
  cfg: SlingConfig,
): boolean {
  let remaining = clampDt(dt, cfg);
  let asleep = false;

  while (remaining > 1e-6) {
    const slice = Math.min(cfg.step, remaining);

    asleep = flightStep(body, bounds, slice, cfg);
    stepShape(body, slice, cfg);
    remaining -= slice;
  }

  if (asleep) {
    // Under sleepSpeed (~0.03px a frame): the loop may stop; nobody can see it.
    body.vx = 0;
    body.omega = 0;
  }

  return asleep;
}

/** Launch spin from horizontal speed (a little roll in the direction of travel). */
export function launchSpin(velocity: Vec, cfg: SlingConfig): number {
  return (velocity.x / (cfg.radius * 6)) * cfg.spin;
}

/**
 * Damped spring toward `target`, integrated in fixed substeps (semi-implicit
 * Euler is stable at 1/240 s for the stiffness range of the knobs). It starts
 * from the body's current velocity and spin, so nothing reads as a freeze.
 * Mutates body; returns true once settled on the slot.
 */
export function stepReturn(
  body: Body,
  target: Vec,
  dt: number,
  cfg: SlingConfig,
  dampingRatio = cfg.returnDamping,
): boolean {
  let remaining = clampDt(dt, cfg);
  const c = 2 * dampingRatio * Math.sqrt(cfg.returnStiffness);

  while (remaining > 1e-6) {
    const slice = Math.min(cfg.step, remaining);

    body.vx += (cfg.returnStiffness * (target.x - body.x) - c * body.vx) * slice;
    body.vy += (cfg.returnStiffness * (target.y - body.y) - c * body.vy) * slice;
    body.omega += (cfg.returnStiffness * (0 - body.angle) - c * body.omega) * slice;
    body.x += body.vx * slice;
    body.y += body.vy * slice;
    body.angle += body.omega * slice;
    stepShape(body, slice, cfg);
    remaining -= slice;
  }

  body.grounded = false;

  return (
    Math.hypot(target.x - body.x, target.y - body.y) < 0.4 &&
    Math.hypot(body.vx, body.vy) < 8 &&
    Math.abs(body.angle) < 0.01
  );
}

/** Wrap an angle into (-PI, PI] so the return spring takes the short way round. */
export function wrapAngle(angle: number): number {
  const turn = Math.PI * 2;

  return ((((angle + Math.PI) % turn) + turn) % turn) - Math.PI;
}

/** 2x2 symmetric scale: `s` along the axis at `theta`, 1/s across it (volume kept). */
function axisScale(theta: number, s: number): [number, number, number, number] {
  const c = Math.cos(theta);
  const n = Math.sin(theta);
  const inv = 1 / s;

  return [
    c * c * s + n * n * inv,
    c * n * (s - inv),
    c * n * (s - inv),
    n * n * s + c * c * inv,
  ];
}

/** The shape's current axis (rad, follows the velocity every frame) and log-length. */
export function shapeAxis(body: Body): { axis: number; m: number } {
  return { axis: Math.atan2(body.q, body.p) / 2, m: Math.hypot(body.p, body.q) };
}

/**
 * The head's shape as a CSS matrix [a, b, c, d]: a stretch of exp(m) along the
 * current axis and exp(-m) across it, so area is kept (det 1). `m` is capped at
 * the config's biggest stretch or squash. The matrix is symmetric and in world
 * axes; the spin lives on a separate inner node so they never fight.
 */
export function shapeMatrix(
  body: Body,
  cfg: SlingConfig,
): [number, number, number, number] {
  const { axis, m } = shapeAxis(body);
  const [a, b, c, d] = axisScale(axis, Math.exp(Math.min(m, maxLog(cfg))));

  return [a, c, b, d];
}
