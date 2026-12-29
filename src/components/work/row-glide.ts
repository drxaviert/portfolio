/**
 * Row glide: when the filter adds or removes rows, the rows that stay slide to
 * their new place instead of jumping (pf-3x9.76). A FLIP on the row's
 * `translate` (composite only): measure each row's on-screen top before the
 * commit (its left too: in the grid a tile changes column), read them again
 * after, play the difference down to zero. `translate`
 * is its own property, so it composes with the row's filter keyframes, which
 * animate `transform`.
 */

/** The work-list's own geometry curve: --ease-expo-out. */
export const GLIDE_EASE = "cubic-bezier(0.19, 1, 0.22, 1)";

/**
 * A move of this many px takes the full length (about a row and a bit); a
 * shorter one, such as an interrupted glide with little left, takes the same
 * share of it, never under GLIDE_MIN_MS. Same rule as the filter fade.
 */
export const GLIDE_FULL_PX = 96;
export const GLIDE_MIN_MS = 200;

/** Every glide's animation id, for what has to end them (view-change.ts). */
export const ROW_GLIDE_ID = "row-glide";

export type Point = { x: number; y: number };

/** Smaller moves are layout noise, not a jump. */
const MIN_DELTA_PX = 0.5;

/**
 * Per slug, how far a row must start from its new place (before - after) to sit
 * where it was on screen. Rows with no "before" (arrivals) or no "after"
 * (leavers) have no glide.
 */
export function glideDeltas(
  before: ReadonlyMap<string, Point>,
  after: ReadonlyMap<string, Point>,
): Map<string, Point> {
  const deltas = new Map<string, Point>();
  for (const [slug, to] of after) {
    const from = before.get(slug);
    if (from === undefined) continue;
    const delta = { x: from.x - to.x, y: from.y - to.y };
    if (Math.hypot(delta.x, delta.y) >= MIN_DELTA_PX) deltas.set(slug, delta);
  }
  return deltas;
}

export function glideMs(delta: Point, fullMs: number): number {
  const share = Math.min(1, Math.hypot(delta.x, delta.y) / GLIDE_FULL_PX);
  return Math.max(GLIDE_MIN_MS, Math.round(fullMs * share));
}

type Glide = Pick<Animation, "cancel">;

/**
 * Start (or restart) a row's glide from `delta` (layout px), `fullMs` long for a full
 * move (the timing's `glideMs`, work-filter.ts). Any glide still running is
 * cancelled first by the caller, which has already measured the row without it,
 * so an interrupted glide continues from where the row visibly is.
 */
export function playGlide(
  row: HTMLElement,
  delta: Point,
  fullMs: number,
): Glide | null {
  if (typeof row.animate !== "function") return null;
  return row.animate(
    [{ translate: `${delta.x}px ${delta.y}px` }, { translate: "0 0" }],
    {
      id: ROW_GLIDE_ID,
      duration: glideMs(delta, fullMs),
      easing: GLIDE_EASE,
    },
  );
}
