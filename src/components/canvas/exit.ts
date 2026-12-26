import { clamp01 } from "./intro";

/**
 * The canvas exit: every tile fades out in place, on its own start time
 * (pf-9cv.26 iteration 4). The fade is the /work filter's exit curve,
 * cubic-bezier(0.4, 0, 1, 1) (--ease-exit-in, work-filter-motion.ts): it holds,
 * then goes, so each tile reads as one clear "leave".
 *
 * Each visible tile starts at its own delay: ordered top-down by screen
 * position, with a seeded jitter keyed on the tile's grid cell so neighbours
 * do not fire together. The delay is a pure function of the layout, never
 * Math.random, so the same pose always plays the same exit.
 *
 * The bottom chrome leaves first, and the route waits for the last tile: 77 +
 * 217 + 256 = 550ms at most. Camera, grid spread and grey hold where they are,
 * so an exit mid-intro just stops the intro and fades from that pose.
 */

/**
 * The timeline the beats were tuned on, ms. Their order and overlaps are the
 * exit; ours keeps them and plays the whole of it in EXIT_MS.
 */
const TUNED_MS = 430;

/**
 * How long the exit takes at most, ms from the trigger to the last tile gone.
 * The one dial: every beat below is the tuned one, scaled to it. 550, chosen by
 * Dat on 2026-12-26 after 430 felt too fast (pf-9cv.33; 670 until pf-3x9.164).
 */
export const EXIT_MS = 550;

/** A time on the tuned clock, on ours. */
function pace(tunedMs: number): number {
  return Math.round((tunedMs * EXIT_MS) / TUNED_MS);
}

export const EXIT = {
  /** The chrome goes first, on an accelerating curve: it is leaving. */
  chromeDurationMs: pace(120),
  /** The earliest tile starts once the chrome is under way. */
  tileDelayMs: pace(60),
  /** Visible tiles' start times spread over this window. */
  spreadMs: pace(170),
  /** How much of a tile's place in the order is its screen y vs jitter. */
  jitter: 0.45,
  /** One tile's fade, 1 -> 0, on the title exit's ease-in. */
  fadeMs: pace(200),
  /** Reduced motion: one opacity pass for grid and chrome. */
  reducedFadeMs: 180,
  /** The route leaves even if frames stop (hidden tab, lost context). */
  capMs: 1200,
} as const;

/** The fade's ease-in: holds, then goes. */
export function easeFade(t: number): number {
  return cubicBezier(0.4, 0, 1, 1, clamp01(t));
}

/** CSS cubic-bezier: solve x(s) = t by Newton then bisection, return y(s). */
export function cubicBezier(
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  t: number,
): number {
  if (t <= 0) return 0;
  if (t >= 1) return 1;

  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const x = (s: number) => ((ax * s + bx) * s + cx) * s;
  const dx = (s: number) => (3 * ax * s + 2 * bx) * s + cx;

  let s = t;
  for (let i = 0; i < 8; i += 1) {
    const err = x(s) - t;
    if (Math.abs(err) < 1e-6) return ((ay * s + by) * s + cy) * s;
    const d = dx(s);
    if (Math.abs(d) < 1e-6) break;
    s -= err / d;
  }

  let lo = 0;
  let hi = 1;
  s = t;
  for (let i = 0; i < 40; i += 1) {
    const v = x(s);
    if (Math.abs(v - t) < 1e-6) break;
    if (v < t) lo = s;
    else hi = s;
    s = (lo + hi) / 2;
  }

  return ((ay * s + by) * s + cy) * s;
}

/**
 * A stable 0-1 value for a grid cell (an integer hash, not Math.random): the
 * same cell always gets the same jitter.
 */
export function cellJitter(col: number, row: number): number {
  let h = Math.imul(col | 0, 0x27d4eb2d) ^ Math.imul(row | 0, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;

  return (h >>> 0) / 0x100000000;
}

/**
 * One visible tile's start delay. `yFrac` is its centre's screen y, 0 at the
 * top and 1 at the bottom (clamped): the order runs top-down, loosened by the
 * cell's jitter so a row never fires as one line.
 */
export function exitTileDelay(yFrac: number, col: number, row: number): number {
  const order =
    (1 - EXIT.jitter) * clamp01(yFrac) + EXIT.jitter * cellJitter(col, row);

  return EXIT.tileDelayMs + EXIT.spreadMs * order;
}

/** When the whole exit has finished, given the latest tile start. */
export function exitEndMs(lastDelayMs: number, reduced: boolean): number {
  if (reduced) return EXIT.reducedFadeMs;

  return lastDelayMs + EXIT.fadeMs;
}

/** A tile's opacity, from its own start value to 0, from its own start. */
export function exitOpacity(
  elapsedMs: number,
  delayMs: number,
  fromOpacity: number,
  reduced: boolean,
): number {
  const fade = reduced
    ? clamp01(elapsedMs / EXIT.reducedFadeMs)
    : easeFade((elapsedMs - delayMs) / EXIT.fadeMs);

  return fromOpacity * (1 - fade);
}

export type EscapeDecision =
  /** Play the exit, then run the drawer's own Esc. */
  | "exit"
  /** An exit is already running: swallow the press so it does not stack. */
  | "swallow"
  /** Someone else owns this Esc (the viewer, or the tile selection). */
  | "pass";

/**
 * Esc on the canvas. Only the idle grid exits: with the viewer open (or
 * closing) Esc closes the viewer, and with a keyboard-selected tile it only
 * clears the selection.
 */
export function escapeDecision(state: {
  viewerOpen: boolean;
  tileSelected: boolean;
  leaving: boolean;
}): EscapeDecision {
  if (state.leaving) return "swallow";
  if (state.viewerOpen || state.tileSelected) return "pass";

  return "exit";
}
