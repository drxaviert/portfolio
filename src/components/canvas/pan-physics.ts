/**
 * Pure pan kinematics shared by the hook and its tests.
 *
 * `stepGlide` is the reference's per-frame model applied at an arbitrary frame
 * interval: a velocity decays by `decay^dt` and moves by the geometric sum of
 * the 60fps steps inside `dt`. At 60fps that is exactly `position += velocity`,
 * `velocity *= decay`; at 30/120fps it preserves the same total travel.
 */

export type Velocity = {
  x: number;
  y: number;
};

export type Direction = {
  x: number;
  y: number;
};

export type GlideState = {
  position: number;
  velocity: number;
};

/** The share of a velocity that one frame adds to position. */
export function glideStepFactor(decay: number, dtFrames: number): number {
  if (decay === 1) return dtFrames;

  return (1 - Math.pow(decay, dtFrames)) / (1 - decay);
}

/** The velocity multiplier after `dtFrames` 60fps-frame units. */
export function decayFactor(decay: number, dtFrames: number): number {
  return Math.pow(decay, dtFrames);
}

/** One scalar glide step, used by the integrator test. */
export function stepGlide(
  state: GlideState,
  decay: number,
  dtFrames: number,
): GlideState {
  return {
    position:
      state.position + state.velocity * glideStepFactor(decay, dtFrames),
    velocity: state.velocity * decayFactor(decay, dtFrames),
  };
}

/** Total distance a released velocity travels before the decay is negligible. */
export function glideDistance(velocity: number, decay: number): number {
  if (decay >= 1) return Number.POSITIVE_INFINITY;

  return velocity / (1 - decay);
}

/** A unit vector, or zero for no input. */
export function normalizeDirection(x: number, y: number): Direction {
  const length = Math.hypot(x, y);

  return length > 0 ? { x: x / length, y: y / length } : { x: 0, y: 0 };
}

/**
 * The combined arrow-key direction, normalized so diagonals are not faster.
 *
 * Arrow keys nudge the content, not the camera, so the scroll input is the
 * inverse of the key: ArrowRight moves the content right (scroll x decreases).
 */
export function arrowDirection(keys: ReadonlySet<string>): Direction {
  let x = 0;
  let y = 0;

  if (keys.has("ArrowLeft")) x += 1;
  if (keys.has("ArrowRight")) x -= 1;
  if (keys.has("ArrowUp")) y += 1;
  if (keys.has("ArrowDown")) y -= 1;

  return normalizeDirection(x, y);
}

/** One pointer position at one moment, in ms and px. */
export type PointSample = {
  t: number;
  x: number;
  y: number;
};

export type ReleaseTuning = {
  /** Only motion this recent before the last move counts as hand speed. */
  windowMs: number;
  /** A press this long before its first move is dwell, not motion. */
  maxDwellMs: number;
  /** The shortest span a speed is measured over; two near-identical stamps would spike it. */
  minSpanMs: number;
  /** Stillness before release: the hand speed fades linearly to zero over this. */
  holdMs: number;
  /** Hand speed ceiling in px/ms. */
  maxSpeed: number;
};

/**
 * The hand's speed at release in px/ms, measured over the recent samples and
 * faded by how long the pointer sat still before letting go.
 *
 * The speed is displacement over time across the last `windowMs` of motion,
 * so a brief drag with three or four moves still reads, a slow drag reads
 * slow, and one deliberate pause (`holdMs` of stillness) reads as zero. The
 * same function serves a mouse, a trackpad click-drag and a touch.
 */
export function releaseHandVelocity(
  samples: readonly PointSample[],
  releaseTime: number,
  tuning: ReleaseTuning,
): Velocity {
  const zero = { x: 0, y: 0 };
  const last = samples[samples.length - 1];

  if (!last || samples.length < 2) return zero;

  const tail = Math.max(0, releaseTime - last.t);
  if (tail >= tuning.holdMs) return zero;

  let first = last;
  for (let index = samples.length - 2; index >= 0; index -= 1) {
    const sample = samples[index];
    if (last.t - sample.t > tuning.windowMs) break;
    first = sample;
  }

  if (first === last) {
    // Only one move in the window: measure it against the sample before it,
    // unless that gap is a press dwell rather than motion.
    const before = samples[samples.length - 2];
    if (last.t - before.t > tuning.maxDwellMs) return zero;
    first = before;
  }

  const span = Math.max(tuning.minSpanMs, last.t - first.t);
  const fade = 1 - tail / tuning.holdMs;
  const scale = fade / span;
  const velocity = {
    x: (last.x - first.x) * scale,
    y: (last.y - first.y) * scale,
  };
  const speed = Math.hypot(velocity.x, velocity.y);

  if (speed > tuning.maxSpeed) {
    velocity.x *= tuning.maxSpeed / speed;
    velocity.y *= tuning.maxSpeed / speed;
  }

  return velocity;
}
