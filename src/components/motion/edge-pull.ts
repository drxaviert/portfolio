import {
  createEdge,
  isEdgeAtRest,
  stepEdge,
} from "@/components/home/glide-spring";
import type { GlideSpring } from "@/components/home/glide-spring";

/*
 * The edge pull: a surface with nothing left to scroll gives under the wheel,
 * then snaps home, the way macOS does it.
 *
 * Input holds a point. While fingers push, every px moves it through a rubber
 * band: position in, position out, less and less the further it is. Let go, it
 * falls home exponentially: fastest at the first instant, then a long soft
 * landing, never past home. The surface follows that point on a stiff, critically
 * damped spring. The spring is never reset, so position and speed carry through a
 * release, a reversal or a new push mid-return; there are no phases to switch.
 *
 * What a wheel does not say is when the fingers left: a trackpad goes on sending
 * inertia for a second or more. But inertia only ever slows down. So the hold is
 * as whole as the speed is near its recent peak: it loosens, and input stops
 * counting, as soon as the speed falls away, and a push that speeds up again has
 * it back at once.
 *
 * No DOM and no clock here. home-pull.tsx binds it to the homepage.
 */

export type EdgePullTuning = {
  /** The travel the rubber band approaches and never reaches. */
  maxPx: number;
  /** How much of an input px the surface moves from home, before resistance. */
  follow: number;
  /** The surface behind the held point. Critically damped: it cannot swing. */
  track: GlideSpring;
  /** The way home, per second: what is left is multiplied by e^(-release t). */
  release: number;
  /** With no input, the hold is whole until `fromS` and gone at `toS`. */
  quiet: { fromS: number; toS: number };
  /** How fast a hold loosens once it should. */
  loosenS: number;
  /** Input it takes to get a full hold, so a stray px cannot stop a return. */
  gripPx: number;
  /** One event counts for at most this much: about one wheel notch. */
  eventCapPx: number;
  /** A silence this long ends a gesture, whatever comes next. */
  gestureGapMs: number;
  /**
   * So does this one, unless the gesture is a stream (two events closer than
   * `streamGapMs`): a wheel's next notch is a push of its own, a late event of a
   * trackpad's inertia is not.
   */
  notchGapMs: number;
  streamGapMs: number;
  inertia: {
    /** Smoothing of the input speed. */
    speedS: number;
    /** How fast the remembered peak speed fades. */
    peakFadeS: number;
    /** The hold is whole from this share of the peak speed up... */
    wholeFrom: number;
    /** ...and gone at this one. */
    goneAt: number;
  };
  /** Closer than this, and slower, is at rest. */
  restPx: number;
  restVelocity: number;
};

/** A critically damped spring by Apple's `response`, in seconds. */
export const critical = (response: number): GlideSpring => ({
  stiffness: ((2 * Math.PI) / response) ** 2,
  dampingRatio: 1,
});

/**
 * Every number of the pull, in one place. Lengths are the surface's own px.
 * `release` is macOS' own rate (stiffness 20 over period 1.6 in Chromium's
 * elastic_overscroll_controller_exponential.cc); 0.15 is the response SwiftUI
 * gives an interactive spring. `maxPx` and `follow` set the size, the rest the
 * feel.
 */
export const EDGE_PULL: EdgePullTuning = {
  maxPx: 80,
  follow: 0.6,
  track: critical(0.15),
  release: 12.5,
  quiet: { fromS: 0.035, toS: 0.09 },
  loosenS: 0.03,
  gripPx: 8,
  eventCapPx: 120,
  gestureGapMs: 200,
  notchGapMs: 60,
  streamGapMs: 30,
  // Sooner letting go (a higher `goneAt`, a shorter `speedS`) snaps a little
  // earlier after a flick, and makes an uneven drag shake.
  inertia: { speedS: 0.028, peakFadeS: 1.3, wholeFrom: 0.82, goneAt: 0.72 },
  restPx: 0.1,
  restVelocity: 4,
};

/** The pull is stepped in slices no longer than this. */
const SLICE_S = 1 / 240;
/** A stall longer than this (a debugger, a frozen tab) is not caught up on. */
const MAX_FRAME_S = 0.25;
/** Two events closer than this say nothing about speed. */
const MIN_GAP_MS = 4;

const share = (value: number, none: number, all: number) =>
  Math.min(1, Math.max(0, (value - none) / (all - none)));

/** What the homepage drives. One per surface; it holds the pull's state. */
export type PullEngine = {
  /** One input event of `px`, signed the way the surface should give. */
  feed(px: number, ms: number): void;
  /** Moves the pull on by `seconds`, whatever the frame rate. */
  step(seconds: number): void;
  /** Where the surface is drawn. */
  offset(): number;
  atRest(): boolean;
  /** Puts the surface home at once. What is known of the gesture is kept. */
  settle(): void;
};

export function createEdgePull(tuning: EdgePullTuning = EDGE_PULL): PullEngine {
  const { maxPx, inertia, quiet } = tuning;
  let drawn = createEdge(0);
  /** The held point, in drawn px. */
  let held = 0;
  /** 1: the input has the point. 0: it falls home freely. */
  let grip = 0;
  let quietS = 0;
  let fed = false;
  // The gesture: its direction, its input so far, its speed.
  let direction = 0;
  let pushed = 0;
  let stream = false;
  let speed = 0;
  let peak = 0;
  let lastMs = Number.NEGATIVE_INFINITY;

  // The rubber band and its inverse.
  const band = (x: number) => x / (1 + Math.abs(x) / maxPx);
  const unband = (y: number) => y / (1 - Math.abs(y) / maxPx);

  /** How whole the hold is, by the speed alone. One event has none yet. */
  const hold = () =>
    peak === 0 ? 1 : share(speed / peak, inertia.goneAt, inertia.wholeFrom);

  return {
    feed(px, ms) {
      const size = Math.min(Math.abs(px), tuning.eventCapPx);
      if (!(size > 0)) return;

      const way = px > 0 ? 1 : -1;
      const gap = ms - lastMs;
      const newPush =
        way !== direction ||
        gap > tuning.gestureGapMs ||
        (gap > tuning.notchGapMs && !stream);

      if (newPush) {
        pushed = 0;
        stream = false;
        speed = peak = 0;
      } else {
        const ago = Math.max(gap, MIN_GAP_MS);
        const now = size / ago;
        stream ||= gap <= tuning.streamGapMs;

        speed =
          peak === 0
            ? now
            : speed +
              (now - speed) * (1 - Math.exp(-ago / 1000 / inertia.speedS));
        peak = Math.max(
          speed,
          peak * Math.exp(-ago / 1000 / inertia.peakFadeS),
        );
      }

      direction = way;
      lastMs = ms;
      pushed += size;
      quietS = 0;
      fed = true;
      held = band(unband(held) + way * size * tuning.follow * hold());
    },

    step(seconds) {
      let left = Math.min(Math.max(seconds, 0), MAX_FRAME_S);

      while (left > 0) {
        const slice = Math.min(left, SLICE_S);
        // A frame that brought input was not quiet, however long it was.
        if (!fed) quietS += slice;

        const heard = 1 - share(quietS, quiet.fromS, quiet.toS);
        const want = hold() * heard * Math.min(1, pushed / tuning.gripPx);
        // Taking hold is instant and so is a pause; only a slowing push, which
        // may be uneven fingers, lets go by degrees.
        grip = Math.min(
          heard,
          want >= grip
            ? want
            : grip + (want - grip) * (1 - Math.exp(-slice / tuning.loosenS)),
        );
        held *= Math.exp(-tuning.release * (1 - grip) * slice);
        drawn = stepEdge(drawn, held, slice, tuning.track);
        left -= slice;
      }
      fed = false;
    },

    offset: () => drawn.position,

    atRest: () =>
      Math.abs(held) <= tuning.restPx &&
      isEdgeAtRest(drawn, 0, tuning.restPx, tuning.restVelocity),

    settle() {
      drawn = createEdge(0);
      held = 0;
      grip = 0;
    },
  };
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
