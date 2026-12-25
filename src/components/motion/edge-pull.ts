import {
  createEdge,
  isEdgeAtRest,
  stepEdge,
} from "@/components/home/glide-spring";
import type { GlideEdge, GlideSpring } from "@/components/home/glide-spring";

/*
 * The edge pull: a surface with nothing left to scroll gives a little under the
 * wheel, then springs back.
 *
 * One damped spring whose target is always 0. Input never moves the surface and
 * never sets a target: it only adds velocity. So there is no "pulling" and
 * "returning" phase to switch between, and input at any moment (mid-return, the
 * other way, on top of itself) carries on from the position and velocity the
 * surface already has.
 *
 * A wheel sends no "the fingers left" event, and a trackpad keeps sending
 * decaying deltas for a second or more after they did. Each event is weighted
 * against the gesture's recent peak: fingers that keep pushing stay near it,
 * inertia only falls away from it, so it fades out of the pull on its own.
 *
 * Pure: no DOM, no clock. home-pull.tsx binds it to the homepage.
 */

export type EdgePullTuning = {
  /** The travel the resistance approaches and never reaches. */
  maxPx: number;
  /** Velocity (px/s) that one px of input adds. */
  gain: number;
  /** The way back. */
  spring: GlideSpring;
  /** Input is let into the spring over this long, so a notch is not a jolt. */
  easeInS: number;
  /** One event counts for at most this much: about one wheel notch. */
  eventCapPx: number;
  /** A silence this long ends a gesture. */
  gestureGapMs: number;
  inertia: {
    /** How fast the remembered peak fades: slower than any inertia. */
    peakFadeS: number;
    /** From this share of the peak up an event counts in full... */
    fullFrom: number;
    /** ...and at this share or less, not at all. */
    noneFrom: number;
  };
  /** Closer than this, and slower, is at rest. */
  restPx: number;
  restVelocity: number;
};

/**
 * Every number of the pull, in one place. Lengths are the surface's own px. The
 * first four are one feel and are tuned together: a higher limit alone
 * barely moves a notch further, that is the gain against the spring.
 */
export const EDGE_PULL: EdgePullTuning = {
  maxPx: 115,
  gain: 15,
  spring: { stiffness: 150, dampingRatio: 0.85 },
  easeInS: 0.06,
  eventCapPx: 120,
  gestureGapMs: 200,
  inertia: { peakFadeS: 2, fullFrom: 0.75, noneFrom: 0.35 },
  restPx: 0.1,
  restVelocity: 4,
};

/** The spring is stepped in slices no longer than this. */
const SLICE_S = 1 / 120;
/** A stall longer than this (a debugger, a frozen tab) is not caught up on. */
const MAX_FRAME_S = 0.25;

export type EdgePull = {
  /** The unresisted displacement and its velocity. */
  edge: GlideEdge;
  /** Velocity still to be let in (easeInS). */
  drive: number;
  /** The gesture so far: its direction, recent peak and last event. */
  direction: -1 | 0 | 1;
  peak: number;
  lastMs: number;
};

export const EDGE_PULL_REST: EdgePull = {
  edge: createEdge(0),
  drive: 0,
  direction: 0,
  peak: 0,
  lastMs: Number.NEGATIVE_INFINITY,
};

/** One input event of `px`, signed the way the surface should give. */
export function feedPull(
  pull: EdgePull,
  px: number,
  ms: number,
  tuning: EdgePullTuning = EDGE_PULL,
): EdgePull {
  const { eventCapPx, gain, inertia, maxPx } = tuning;
  const size = Math.min(Math.abs(px), eventCapPx);

  if (!(size > 0)) return pull;

  const direction = px > 0 ? 1 : -1;
  const carriesOn =
    direction === pull.direction && ms - pull.lastMs <= tuning.gestureGapMs;
  const faded = carriesOn
    ? pull.peak *
      Math.exp(-Math.max(0, ms - pull.lastMs) / 1000 / inertia.peakFadeS)
    : 0;
  const peak = Math.max(size, faded);
  const weight = Math.min(
    1,
    Math.max(
      0,
      (size / peak - inertia.noneFrom) / (inertia.fullFrom - inertia.noneFrom),
    ),
  );
  // Further out gives less. On the way back in nothing resists.
  const outward = direction * pull.edge.position > 0;
  const resisted = outward
    ? 1 / (1 + Math.abs(pull.edge.position) / maxPx) ** 2
    : 1;

  return {
    edge: pull.edge,
    drive: pull.drive + direction * size * gain * weight * resisted,
    direction,
    peak,
    lastMs: ms,
  };
}

/** Moves the pull on by `seconds`, whatever the frame rate. */
export function stepPull(
  pull: EdgePull,
  seconds: number,
  tuning: EdgePullTuning = EDGE_PULL,
): EdgePull {
  let left = Math.min(Math.max(seconds, 0), MAX_FRAME_S);
  let { edge, drive } = pull;

  while (left > 0) {
    const slice = Math.min(left, SLICE_S);
    const letIn = drive * (1 - Math.exp(-slice / tuning.easeInS));

    edge = stepEdge(
      createEdge(edge.position, edge.velocity + letIn),
      0,
      slice,
      tuning.spring,
    );
    drive -= letIn;
    left -= slice;
  }

  return { ...pull, edge, drive };
}

/** Where the surface is drawn: the rubber band, always inside +-maxPx. */
export function pullOffset(
  pull: EdgePull,
  tuning: EdgePullTuning = EDGE_PULL,
): number {
  const x = pull.edge.position;

  return x / (1 + Math.abs(x) / tuning.maxPx);
}

export function isPullAtRest(pull: EdgePull): boolean {
  return (
    Math.abs(pull.drive) <= EDGE_PULL.restVelocity &&
    isEdgeAtRest(pull.edge, 0, EDGE_PULL.restPx, EDGE_PULL.restVelocity)
  );
}

/** A wheel "line" in px, so three lines are one 100px notch as in Chrome. */
const LINE_PX = 100 / 3;

/**
 * The vertical px a wheel event asks to scroll, or 0 when it asks for something
 * else: a pinch or a ctrl+wheel zoom, a sideways scroll (shift+wheel too, which
 * Firefox reports as deltaY), a wheel turned while a button holds something, or
 * an event another handler has taken.
 */
export function wheelPull(
  event: Pick<
    WheelEvent,
    | "buttons"
    | "ctrlKey"
    | "defaultPrevented"
    | "deltaMode"
    | "deltaX"
    | "deltaY"
    | "shiftKey"
  >,
): number {
  if (event.defaultPrevented || event.buttons !== 0) return 0;
  if (event.ctrlKey || event.shiftKey) return 0;
  if (Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return 0;
  if (event.deltaMode === 1) return event.deltaY * LINE_PX;
  // By the page: the cap makes it one notch.
  if (event.deltaMode === 2) return event.deltaY * EDGE_PULL.eventCapPx;

  return event.deltaY;
}
