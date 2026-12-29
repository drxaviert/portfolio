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
  /**
   * Max stretch along the velocity: length is 1 + stretchAmount * (speed / ref)^curve,
   * where ref = stretchRefSpeed(cfg) = the typical max launch speed, derived from
   * maxPull * launchPower (so it follows the knobs). ~0 at rest, the cap at ref.
   */
  stretchAmount: number;
  /** Curve exponent: 1 is linear, below 1 lifts the low speeds a little. */
  stretchCurve: number;
  /** Max impact squash along the wall normal: normal scale is 1 - squashAmount at full hit. */
  squashAmount: number;
  /** Impact speed (px/s) at which the squash reaches its max. */
  squashRefSpeed: number;
  /** Flattening at floor contact while rolling: extra stretch along the floor. */
  rollFlatten: number;
  /** Rolling speed (px/s) at which the roll flatten is full; it eases to 0 as the head slows, so rest is round. */
  rollFlattenSpeed: number;
  /** Spin (|omega|, rad/s) below which the head may smear (speed stretch and roll flatten at full). */
  spinStart: number;
  /** Spin (|omega|, rad/s) at which the head is a perfect circle: speed stretch and roll flatten are off. */
  spinFull: number;
  /** Master multiplier on stretch, squash and roll flatten (0 = round, 1 = as tuned in the prototype; ships at 0.4). */
  deformStrength: number;
  /** Speed-stretch spring: tight (~1-2 frames), so the shape tracks the speed. */
  shapeStiffness: number;
  shapeDamping: number;
  /** Impact squash spring: softer and underdamped, so impacts wobble (jelly). */
  impactStiffness: number;
  impactDamping: number;
  /** Frame dt ceiling (s) so a slow CPU or a resumed tab cannot tunnel walls. */
  maxDt: number;
  /** Physics substep (s): integration is fixed-step for refresh-rate independence. */
  step: number;
  /** Reduced motion: pull cap (px), no launch, critical return. */
  reducedMaxPull: number;
};

/**
 * How fast the whole flight plays (pf-5lp.76), relative to the first tuning. A
 * floaty throw is gravity too weak for its launch speed, but raising gravity
 * alone cuts the reach and raising launch power alone lengthens the hang. So
 * one number scales every flight rate together: speeds and per-second drags by
 * the tempo, accelerations by its square. The head then flies the SAME path
 * (reach, bounces, landing spot) in 1 / tempo of the time.
 */
export const FLIGHT_TEMPO = 4 / 3;

export const SLING_DEFAULTS: SlingConfig = {
  maxPull: 150,
  rubberSoft: 60,
  minPull: 14,
  dragThreshold: 5,
  launchPower: 12 * FLIGHT_TEMPO,
  maxSpeed: 3200 * FLIGHT_TEMPO,
  gravity: 1800 * FLIGHT_TEMPO ** 2,
  restitution: 0.72,
  wallFriction: 0.06,
  airDamping: 0.15 * FLIGHT_TEMPO,
  floorDamping: 0.45 * FLIGHT_TEMPO,
  rollFriction: 70 * FLIGHT_TEMPO ** 2,
  bounceCutoff: 26 * FLIGHT_TEMPO,
  sleepSpeed: 1.5,
  returnStiffness: 180,
  returnDamping: 0.78,
  rollLock: 40,
  spin: 1,
  radius: 18,
  stretchAmount: 0.3,
  stretchCurve: 0.9,
  squashAmount: 0.22,
  squashRefSpeed: 1400 * FLIGHT_TEMPO,
  rollFlatten: 0.05,
  rollFlattenSpeed: 200 * FLIGHT_TEMPO,
  spinStart: 2,
  spinFull: 8,
  deformStrength: 0.4,
  shapeStiffness: 4500,
  shapeDamping: 0.95,
  impactStiffness: 700,
  impactDamping: 0.4,
  maxDt: 1 / 30,
  step: 1 / 240,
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
  /** Impact wobble: the same kind of vector on its own softer spring, added on top. */
  ip: number;
  iq: number;
  ipv: number;
  iqv: number;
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
  ip: 0,
  iq: 0,
  ipv: 0,
  iqv: 0,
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
  // Strength scales stretch and squash before the cap, and the cap with them (max 1.75).
  const k = cfg.deformStrength;
  const sq = Math.min(cfg.squashAmount * k, 0.6);
  const squash = 1 / (1 - sq) - 1;

  return Math.log(1 + Math.min(Math.max(cfg.stretchAmount * k, squash), 0.75));
}

/** The speed at which the stretch reaches its cap: the typical max launch speed. */
export function stretchRefSpeed(cfg: SlingConfig): number {
  return Math.max(Math.min(cfg.maxPull * cfg.launchPower, cfg.maxSpeed), 1);
}

/** Stretch fraction (0..1) for a speed: ~0 at rest, 1 at the ref speed, a gentle power curve. */
export function stretchFraction(speed: number, cfg: SlingConfig): number {
  const f = Math.min(Math.max(speed, 0) / stretchRefSpeed(cfg), 1);

  return Math.pow(f, Math.max(cfg.stretchCurve, 0.05));
}

/**
 * Register an impact: flatten against the wall along its normal, scaled by
 * impact speed. A squash along the normal is a stretch along the tangent. It
 * goes into the separate, softer impact spring, set so the total shape at the
 * instant of impact is exactly the flat squash; that spring then relaxes (with
 * a wobble) while the tight speed spring takes the head to the outgoing stretch.
 */
export function impact(
  body: Body,
  nx: number,
  ny: number,
  speed: number,
  cfg: SlingConfig,
) {
  const s =
    Math.min(cfg.squashAmount * cfg.deformStrength, 0.6) *
    Math.min(speed / cfg.squashRefSpeed, 1);
  const m = -Math.log(1 - Math.min(s, 0.95));

  if (m < 0.01) return;

  const v = stretchVector(Math.atan2(ny, nx) + Math.PI / 2, m);

  body.ip = v.x - body.p;
  body.iq = v.y - body.q;
  body.ipv = 0;
  body.iqv = 0;
}

/**
 * 1 when not spinning, 0 when spinning: a spinning ball does not smear, so the
 * speed stretch and roll flatten fade out over [spinStart, spinFull] of |omega|.
 * One smooth ramp (smoothstep), never a switch; the shape spring carries it.
 */
export function spinGate(omega: number, cfg: SlingConfig): number {
  const lo = cfg.spinStart;
  const hi = Math.max(cfg.spinFull, lo + 1e-6);
  const x = Math.min(Math.max((Math.abs(omega) - lo) / (hi - lo), 0), 1);

  return 1 - x * x * (3 - 2 * x);
}

/** The stretch the velocity asks for: 1 + k f(speed), plus floor flattening, both gated by spin. */
export function shapeTarget(body: Body, cfg: SlingConfig): Vec {
  const speed = Math.hypot(body.vx, body.vy);
  const gate = spinGate(body.omega, cfg);
  const m = Math.log(
    1 +
      cfg.stretchAmount *
        cfg.deformStrength *
        stretchFraction(speed, cfg) *
        gate,
  );
  const t =
    speed > 1e-3
      ? stretchVector(Math.atan2(body.vy, body.vx), m)
      : { x: 0, y: 0 };

  // Rolling on the floor: a slight flattening at the contact (long along the floor).
  if (body.grounded) {
    const roll = Math.min(
      Math.abs(body.vx) / Math.max(cfg.rollFlattenSpeed, 1),
      1,
    );

    t.x += Math.log(1 + cfg.rollFlatten * cfg.deformStrength) * roll * gate;
  }

  return t;
}

/**
 * Advance both shape springs in fixed substeps. The speed spring is tight and
 * chases `target` (default: what the velocity asks for; the slingshot pull
 * passes its own), so the stretch tracks the speed within a frame or two. The
 * impact spring is softer and underdamped and relaxes toward zero: that is
 * where the wobble lives.
 */
export function stepShape(
  body: Body,
  dt: number,
  cfg: SlingConfig,
  target?: Vec,
): void {
  let remaining = clampDt(dt, cfg);
  const c = 2 * cfg.shapeDamping * Math.sqrt(cfg.shapeStiffness);
  const ci = 2 * cfg.impactDamping * Math.sqrt(cfg.impactStiffness);

  while (remaining > 1e-6) {
    const slice = Math.min(cfg.step, remaining);
    const t = target ?? shapeTarget(body, cfg);

    body.pv += (cfg.shapeStiffness * (t.x - body.p) - c * body.pv) * slice;
    body.qv += (cfg.shapeStiffness * (t.y - body.q) - c * body.qv) * slice;
    body.p += body.pv * slice;
    body.q += body.qv * slice;

    body.ipv += (-cfg.impactStiffness * body.ip - ci * body.ipv) * slice;
    body.iqv += (-cfg.impactStiffness * body.iq - ci * body.iqv) * slice;
    body.ip += body.ipv * slice;
    body.iq += body.iqv * slice;
    remaining -= slice;
  }
}

const SHAPE_EPS = 0.0005;
const SHAPE_VEL_EPS = 0.01;

/** True once every shape spring is at rest within an epsilon (shape is the identity). */
export function shapeSettled(body: Body): boolean {
  return (
    Math.abs(body.p) < SHAPE_EPS &&
    Math.abs(body.q) < SHAPE_EPS &&
    Math.abs(body.ip) < SHAPE_EPS &&
    Math.abs(body.iq) < SHAPE_EPS &&
    Math.abs(body.pv) < SHAPE_VEL_EPS &&
    Math.abs(body.qv) < SHAPE_VEL_EPS &&
    Math.abs(body.ipv) < SHAPE_VEL_EPS &&
    Math.abs(body.iqv) < SHAPE_VEL_EPS
  );
}

/** Snap a settled shape to exactly zero so the matrix is the identity. */
export function snapShape(body: Body): void {
  body.p = body.q = body.pv = body.qv = 0;
  body.ip = body.iq = body.ipv = body.iqv = 0;
}

/** One fixed physics step of the flight. Mutates `body`; true once asleep. */
export function flightStep(
  body: Body,
  bounds: Bounds,
  dt: number,
  cfg: SlingConfig,
): boolean {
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

    body.vx +=
      (cfg.returnStiffness * (target.x - body.x) - c * body.vx) * slice;
    body.vy +=
      (cfg.returnStiffness * (target.y - body.y) - c * body.vy) * slice;
    body.omega +=
      (cfg.returnStiffness * (0 - body.angle) - c * body.omega) * slice;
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
  const p = body.p + body.ip;
  const q = body.q + body.iq;

  return { axis: Math.atan2(q, p) / 2, m: Math.hypot(p, q) };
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

/**
 * Floor contact for the drawn shape (pf-5lp.57). Physics keeps the body's
 * centre one radius above the floor, but the shape matrix is an ellipse about
 * that centre: a vertical stretch (bounce rebound, impact wobble overshoot, a
 * diagonal throw) reaches r * hypot(b, d) below it, past the floor. This is the
 * one place that says how far to push the drawn shape up so its lowest point
 * stays on the floor. Returns a y offset <= 0 (px); 0 when nothing penetrates.
 */
export function shapeFloorOffset(
  body: Body,
  bounds: Bounds,
  cfg: SlingConfig,
  scale = 1,
): number {
  const [, b, , d] = shapeMatrix(body, cfg);
  // `scale` is the grab lift (CSS scale on the inner node, about the centre).
  const lowest = body.y + cfg.radius * scale * Math.hypot(b, d);

  return Math.min(bounds.height - lowest, 0);
}

/**
 * The one tap-vs-drag classifier (pf-5lp.53). A press that has moved less than
 * `dragThreshold` from where it started is a tap; at or past it, a drag. A drag
 * never turns back into a tap (returning to the start still releases as a
 * pull). The home head, the away head and the empty slot all ask this.
 */
export function classifyPress(
  start: Vec,
  now: Vec,
  cfg: Pick<SlingConfig, "dragThreshold">,
): "tap" | "drag" {
  return Math.hypot(now.x - start.x, now.y - start.y) >= cfg.dragThreshold
    ? "drag"
    : "tap";
}
