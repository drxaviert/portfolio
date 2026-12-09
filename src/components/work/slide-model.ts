/**
 * The slide variant's geometry and timing (pf-3x9.106), pure so it can be
 * tested.
 *
 * The drawer's state is one number, `p`: 0 is fully below the viewport, 1 is at
 * rest. The nav is not timed at all - it is a function of where the drawer's top
 * edge is. It stays at its home spot until the edge is `gap` above it (the
 * distance the two keep at rest) and from there it rides the edge, so it is
 * caught on the way up and released at the same point on the way down, whatever
 * curve is moving the drawer.
 *
 * A run is `p` over time. The open is the carousel's step (900ms); the close is
 * the shipped close's own flight (300ms `ease`), from wherever the drawer is.
 */
import { cubicBezier, lerp } from "@/components/home/carousel/carousel-math";
import {
  CAROUSEL_EASE,
  CAROUSEL_OPEN_S,
  DRAWER_CLOSE_EASE,
  DRAWER_CLOSE_S,
} from "./carousel-step";
import type { Box } from "./morph";

const OPEN_MS = CAROUSEL_OPEN_S * 1000;
const CLOSE_MS = DRAWER_CLOSE_S * 1000;

const openEase = cubicBezier(...CAROUSEL_EASE);
const closeEase = cubicBezier(...DRAWER_CLOSE_EASE);

/** Keyframe spacing: finer than a 120Hz frame, so sampling is not visible. */
const SAMPLE_MS = 8;

/** The time at which a rising function of time first reaches `value`. */
function timeAt(
  rising: (ms: number) => number,
  value: number,
  durationMs: number,
): number {
  let lo = 0;
  let hi = durationMs;
  for (let i = 0; i < 40; i++) {
    const mid = (lo + hi) / 2;
    if (rising(mid) < value) lo = mid;
    else hi = mid;
  }

  return hi;
}

export type SlideRun = {
  durationMs: number;
  /** The drawer's position `ms` into the run. */
  at: (ms: number) => number;
};

/**
 * The open from position `from`. A reopen joins the open's curve where the
 * drawer is, so it takes only the time that is left.
 */
export function openRun(from: number): SlideRun {
  const curve = (ms: number) => openEase(ms / OPEN_MS);
  const start =
    from <= 0 ? 0 : from >= 1 ? OPEN_MS : timeAt(curve, from, OPEN_MS);

  return { durationMs: OPEN_MS - start, at: (ms) => curve(start + ms) };
}

/** The close from position `from`: the whole flight time, as the shipped one. */
export function closeRun(from: number): SlideRun {
  return {
    durationMs: CLOSE_MS,
    at: (ms) => from * (1 - closeEase(ms / CLOSE_MS)),
  };
}

export type SlideGeometry = {
  /** The drawer's top edge at rest, in painted px. */
  restTop: number;
  /** The drawer's top edge at p=0: below the viewport (and below the catch). */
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

/** The drawer's top edge at `p`. */
export function drawerTop(g: SlideGeometry, p: number): number {
  return lerp(g.offTop, g.restTop, p);
}

/** How far the nav is from home (0) to the drawer's row (1) at `p`. */
export function navCarry(g: SlideGeometry, p: number): number {
  if (!g.nav) return 0;

  const { home, reader } = g.nav;
  const travel = home.top - reader.top;

  // The home spot is at or above the drawer's row (a scrolled page): the rising
  // edge can never reach it from below, so the nav travels with the drawer's
  // own progress instead.
  if (travel <= 0.5) return p;

  const catchTop = home.top - (reader.top - g.restTop);

  return Math.min(1, Math.max(0, (catchTop - drawerTop(g, p)) / travel));
}

/**
 * The nav's box at `p`. Its top follows the drawer exactly once caught; where
 * the two rows differ in x or size (the 768-1279 home frame), those cross on
 * the same carried distance.
 */
export function navBox(g: SlideGeometry, p: number): Box | null {
  if (!g.nav) return null;

  const { home, reader } = g.nav;
  const s = navCarry(g, p);

  return {
    left: lerp(home.left, reader.left, s),
    top: lerp(home.top, reader.top, s),
    width: lerp(home.width, reader.width, s),
    height: lerp(home.height, reader.height, s),
  };
}

/** The position at which the edge reaches the nav. */
export function catchPoint(g: SlideGeometry): number | null {
  if (!g.nav) return null;

  const catchTop = g.nav.home.top - (g.nav.reader.top - g.restTop);
  if (catchTop >= g.offTop || catchTop <= g.restTop) return null;

  return (g.offTop - catchTop) / (g.offTop - g.restTop);
}

/**
 * Keyframes for a run: its position at even instants, plus one exactly on the
 * catch so the nav's corner is not rounded off.
 */
export function sampleRun(
  g: SlideGeometry,
  run: SlideRun,
): { p: number; offset: number }[] {
  const { durationMs, at } = run;
  if (durationMs <= 0) return [];

  const count = Math.ceil(durationMs / SAMPLE_MS);
  const times = Array.from(
    { length: count + 1 },
    (_, i) => (durationMs * i) / count,
  );

  const caught = catchPoint(g);
  const first = at(0);
  const last = at(durationMs);
  if (
    caught !== null &&
    caught > Math.min(first, last) &&
    caught < Math.max(first, last)
  ) {
    const rising = last > first;
    times.push(
      timeAt(
        (ms) => (rising ? at(ms) : -at(ms)),
        rising ? caught : -caught,
        durationMs,
      ),
    );
    times.sort((a, b) => a - b);
  }

  return times.map((ms) => ({
    p: at(ms),
    offset: Math.min(1, ms / durationMs),
  }));
}
