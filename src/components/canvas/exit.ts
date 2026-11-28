import { clamp01 } from "./intro";

/**
 * The canvas exit: every tile drops, then fades, on its own start time.
 *
 * Two beats per tile (pf-9cv.26 iteration 2): a 10px drop at full opacity on
 * an ease-out (it settles into a pose before it leaves), then a fade on an
 * ease-in that starts as the drop has mostly landed, with a short overlap so
 * the tile never stalls. The drop distance is the /work index filter-out's
 * 10px (work-list.css `wd-work-filter-out`); the index rows rise, the tiles
 * drop, as Dat asked.
 *
 * Each visible tile starts at its own delay: ordered top-down by screen
 * position, with a seeded jitter keyed on the tile's grid cell so neighbours
 * do not fire together. The delay is a pure function of the layout, never
 * Math.random, so the same pose always plays the same exit.
 *
 * The bottom chrome leaves first. Camera, grid spread and grey hold where they
 * are, so an exit mid-intro just stops the intro and drops from that pose.
 */
export const EXIT = {
  /** The chrome goes first, on an accelerating curve: it is leaving. */
  chromeDurationMs: 200,
  /** The earliest tile starts once the chrome is under way. */
  tileDelayMs: 100,
  /** Visible tiles' start times spread over this window. */
  spreadMs: 270,
  /** How much of a tile's place in the order is its screen y vs jitter. */
  jitter: 0.45,
  /** Beat one: the drop, 10px on an ease-out, full opacity. */
  dropPx: 10,
  dropMs: 260,
  /** Beat two: the fade, on an ease-in, starting as the drop lands. */
  fadeAtMs: 220,
  fadeMs: 200,
  /** Reduced motion: no movement, one opacity pass for grid and chrome. */
  reducedFadeMs: 180,
  /** The route leaves even if frames stop (hidden tab, lost context). */
  capMs: 1200,
} as const;

/** One tile's run: drop start to fade end. */
export const TILE_MS = EXIT.fadeAtMs + EXIT.fadeMs;

/** The drop's ease-out: quick start, soft landing. */
export function easeDrop(t: number): number {
  return cubicBezier(0.23, 1, 0.32, 1, clamp01(t));
}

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

  return lastDelayMs + TILE_MS;
}

/** How far a tile has dropped, in CSS px (0 -> 10). Reduced: none. */
export function exitDropPx(
  elapsedMs: number,
  delayMs: number,
  reduced: boolean,
): number {
  if (reduced) return 0;

  return EXIT.dropPx * easeDrop((elapsedMs - delayMs) / EXIT.dropMs);
}

/**
 * A tile's opacity, from its own start value to 0: full through most of the
 * drop, then out on the fade's ease-in.
 */
export function exitOpacity(
  elapsedMs: number,
  delayMs: number,
  fromOpacity: number,
  reduced: boolean,
): number {
  if (reduced) {
    return fromOpacity * (1 - clamp01(elapsedMs / EXIT.reducedFadeMs));
  }

  const fade = easeFade((elapsedMs - delayMs - EXIT.fadeAtMs) / EXIT.fadeMs);

  return fromOpacity * (1 - fade);
}

/**
 * A CSS px drop in world units. The camera's fov is set so one world unit is
 * one px at `restZ`; nearer or further, the same px needs proportionally
 * less or more world distance on the z = 0 plane.
 */
export function pxToWorld(px: number, cameraZ: number, restZ: number): number {
  return (px * cameraZ) / restZ;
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
