/**
 * The slide variant's geometry (pf-3x9.106), pure so it can be tested.
 *
 * One timeline, `t` in [0, SLIDE_MS]: 0 is the drawer fully below the viewport,
 * SLIDE_MS is the drawer at rest. The open plays it forward and every close
 * plays it backward, so the exit is the entrance's exact reverse and an
 * interrupted flight only turns round where it is.
 *
 * The nav is not timed at all: it is a function of where the drawer's top edge
 * is. It stays at its home spot until the edge is `gap` above it (the distance
 * the two keep when the drawer is at rest), and from there it rides the edge.
 */
import { cubicBezier, lerp } from "@/components/home/carousel/carousel-math";
import { CAROUSEL_EASE, CAROUSEL_OPEN_S } from "./carousel-step";
import type { Box } from "./morph";

export const SLIDE_MS = CAROUSEL_OPEN_S * 1000;

const ease = cubicBezier(...CAROUSEL_EASE);

/** Keyframe spacing: finer than a 120Hz frame, so sampling is not visible. */
const SAMPLE_MS = 8;

export type SlideGeometry = {
  /** The drawer's top edge at rest, in painted px. */
  restTop: number;
  /** The drawer's top edge at t=0: below the viewport (and below the catch). */
  offTop: number;
  /** The nav at home and in the drawer's top row; null when there is no nav. */
  nav: { home: Box; reader: Box } | null;
};

export function slideGeometry(input: {
  restTop: number;
  viewportHeight: number;
  nav: { home: Box; reader: Box } | null;
}): SlideGeometry {
  const { restTop, viewportHeight, nav } = input;
  // A nav parked below the fold must still be caught on the way up, not jump to
  // the edge on the first frame: the drawer then starts below the catch point.
  const catchTop = nav ? nav.home.top - (nav.reader.top - restTop) : 0;

  return { restTop, offTop: Math.max(viewportHeight, catchTop), nav };
}

/** The drawer's top edge at `t`. */
export function drawerTop(g: SlideGeometry, t: number): number {
  return lerp(g.offTop, g.restTop, ease(t / SLIDE_MS));
}

/** How far the nav is from home (0) to the drawer's row (1) at `t`. */
export function navCarry(g: SlideGeometry, t: number): number {
  if (!g.nav) return 0;

  const { home, reader } = g.nav;
  const travel = home.top - reader.top;

  // The home spot is at or above the drawer's row (a scrolled page): the rising
  // edge can never reach it from below, so the nav travels with the drawer's
  // own progress instead.
  if (travel <= 0.5) return ease(t / SLIDE_MS);

  const gap = reader.top - g.restTop;
  const catchTop = home.top - gap;

  return Math.min(1, Math.max(0, (catchTop - drawerTop(g, t)) / travel));
}

/**
 * The nav's box at `t`. Its top follows the drawer exactly once caught; where
 * the two rows differ in x or size (the 768-1279 home frame), those cross on
 * the same carried distance.
 */
export function navBox(g: SlideGeometry, t: number): Box | null {
  if (!g.nav) return null;

  const { home, reader } = g.nav;
  const s = navCarry(g, t);

  return {
    left: lerp(home.left, reader.left, s),
    top: lerp(home.top, reader.top, s),
    width: lerp(home.width, reader.width, s),
    height: lerp(home.height, reader.height, s),
  };
}

/** The moment the edge reaches the nav, so a keyframe can sit exactly on it. */
export function catchTime(g: SlideGeometry): number | null {
  if (!g.nav) return null;

  const gap = g.nav.reader.top - g.restTop;
  const catchTop = g.nav.home.top - gap;
  if (catchTop >= g.offTop || catchTop <= g.restTop) return null;

  let lo = 0;
  let hi = SLIDE_MS;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (drawerTop(g, mid) > catchTop) lo = mid;
    else hi = mid;
  }

  return hi;
}

/**
 * The times to put keyframes on for a run from `from` to `to`, in play order,
 * each with its offset in [0, 1]. A backward run lists the same instants in
 * reverse, which is what makes it the exact reverse.
 */
export function sampleTimes(
  g: SlideGeometry,
  from: number,
  to: number,
): { t: number; offset: number }[] {
  const span = Math.abs(to - from);
  if (span === 0) return [];

  const lo = Math.min(from, to);
  const hi = Math.max(from, to);
  const count = Math.ceil(span / SAMPLE_MS);
  const times = Array.from(
    { length: count + 1 },
    (_, i) => lo + (span * i) / count,
  );
  const caught = catchTime(g);
  if (caught !== null && caught > lo && caught < hi) times.push(caught);

  times.sort((a, b) => (to > from ? a - b : b - a));

  return times.map((t) => ({
    t,
    offset: Math.min(1, Math.abs(t - from) / span),
  }));
}
