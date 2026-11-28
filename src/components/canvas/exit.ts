import { clamp01 } from "./intro";

/**
 * The canvas exit: each tile drops and fades the way a /work index row leaves
 * when the Motion/3D filter removes it (work-list.css `wd-work-filter-out`,
 * work-filter.ts): 10px over 360ms on cubic-bezier(0.4, 0, 1, 1), opacity
 * held for the first 30% then faded on the same curve, rows staggered 24ms
 * apart, capped at 10 steps. The bottom chrome leaves first; the camera and
 * grid spread hold where they are, so an exit mid-intro just stops the intro
 * and drops from that pose.
 *
 * Direction: the index rows rise; the canvas tiles drop (Dat's call,
 * pf-9cv.26 iteration 1), so the stagger runs top-down, the mirror of the
 * rows' bottom-up wave. The rows' 8px blur has no per-plane equivalent in the
 * WebGL pipeline and is left out.
 */
export const EXIT = {
  /** The chrome goes first, on an accelerating curve: it is leaving. */
  chromeDurationMs: 200,
  /** The first tile row starts once the chrome is under way. */
  tileDelayMs: 100,
  /** One tile's drop + fade (FILTER_OUT_MS). */
  tileDurationMs: 360,
  /** Row-to-row stagger (FILTER_OUT_STEP_MS). */
  stepMs: 24,
  /** Stagger cap (FILTER_STAGGER_CAP). */
  stepCap: 10,
  /** The drop in CSS px, the rows' 10px. */
  dropPx: 10,
  /** Opacity holds at 1 for this share of the tile's run (the 30% keyframe). */
  fadeHold: 0.3,
  /** Reduced motion: no movement, one opacity pass for grid and chrome. */
  reducedFadeMs: 180,
  /** The route leaves even if frames stop (hidden tab, lost context). */
  capMs: 1000,
} as const;

/** cubic-bezier(0.4, 0, 1, 1), the rows' accelerating out curve. */
export function easeOutRow(t: number): number {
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

/** The stagger step for a tile row at `rank` (0 = top visible row). */
export function exitStep(rank: number): number {
  return Math.min(Math.max(0, Math.round(rank)), EXIT.stepCap);
}

/** When the tile at stagger `step` starts. */
export function exitTileStart(step: number): number {
  return EXIT.tileDelayMs + exitStep(step) * EXIT.stepMs;
}

/** When the whole exit has finished, given the last row's step. */
export function exitEndMs(lastStep: number, reduced: boolean): number {
  if (reduced) return EXIT.reducedFadeMs;

  return exitTileStart(lastStep) + EXIT.tileDurationMs;
}

/** Progress 0-1 through one tile's 360ms run. */
function tileProgress(elapsedMs: number, step: number): number {
  return clamp01((elapsedMs - exitTileStart(step)) / EXIT.tileDurationMs);
}

/** How far the tile has dropped, in CSS px (0 -> 10). Reduced: none. */
export function exitDropPx(
  elapsedMs: number,
  step: number,
  reduced: boolean,
): number {
  if (reduced) return 0;

  return EXIT.dropPx * easeOutRow(tileProgress(elapsedMs, step));
}

/**
 * One tile's opacity, from its own start value to 0. Like the rows' keyframes
 * it holds for the first 30% of the run, then fades on the same curve.
 */
export function exitOpacity(
  elapsedMs: number,
  step: number,
  fromOpacity: number,
  reduced: boolean,
): number {
  if (reduced) {
    return fromOpacity * (1 - clamp01(elapsedMs / EXIT.reducedFadeMs));
  }

  const p = tileProgress(elapsedMs, step);
  const fade = easeOutRow((p - EXIT.fadeHold) / (1 - EXIT.fadeHold));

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

/**
 * Rank the visible tile rows top-down for the stagger. `rows` are the rows'
 * screen-space centre y (px from the viewport top, any order, repeats fine);
 * the result maps each distinct row key to its step.
 */
export function rankRows<K>(
  rows: ReadonlyArray<{ key: K; y: number }>,
): Map<K, number> {
  const tops = new Map<K, number>();

  for (const row of rows) {
    const seen = tops.get(row.key);
    if (seen === undefined || row.y < seen) tops.set(row.key, row.y);
  }

  const ordered = [...tops.entries()].sort((a, b) => a[1] - b[1]);
  const ranks = new Map<K, number>();
  ordered.forEach(([key], index) => ranks.set(key, exitStep(index)));

  return ranks;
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
