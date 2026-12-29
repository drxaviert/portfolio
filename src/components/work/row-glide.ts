/**
 * Row glide: when the filter adds or removes rows, the rows that stay slide to
 * their new place instead of jumping (pf-3x9.76). A FLIP on the row's
 * `translate` (composite only): measure each row's on-screen top before the
 * commit (its left too: in the grid a tile changes column), read them again
 * after, play the difference down to zero. `translate`
 * is its own property, so it composes with the row's filter keyframes, which
 * animate `transform`.
 *
 * In the grid a tile can also change size, from a row of two to one of three.
 * Its picture then scales down to the new size and the caption rides under it;
 * the text itself never scales (`playResize`, on the same clock).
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

/** A picture's old size over its new one; less than this apart is no change. */
const MIN_SCALE_DELTA = 0.01;

/** 1 when there is nothing to scale: a list, or a picture that kept its size. */
export function resizeScale(before: number, after: number): number {
  if (!(before > 0 && after > 0)) return 1;
  const scale = before / after;

  return Math.abs(scale - 1) < MIN_SCALE_DELTA ? 1 : scale;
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
  /** It also changes size, which takes the full length. */
  resized = false,
): Glide | null {
  return play(
    row,
    [{ translate: `${delta.x}px ${delta.y}px` }, { translate: "0 0" }],
    resized ? fullMs : glideMs(delta, fullMs),
  );
}

/**
 * The size change that goes with a tile's glide: `picture` starts at `scale` of
 * its new `height` (layout px) and `captions` under it. For its whole length the
 * tile's own glide has to run `fullMs` too, or the two would come apart.
 */
export function playResize(
  picture: HTMLElement,
  captions: Iterable<HTMLElement>,
  scale: number,
  height: number,
  fullMs: number,
): Glide[] {
  const drop = `0 ${height * (scale - 1)}px`;

  return [
    play(picture, [{ scale: String(scale) }, { scale: "1" }], fullMs),
    ...[...captions].map((caption) =>
      play(caption, [{ translate: drop }, { translate: "0 0" }], fullMs),
    ),
  ].filter((glide) => glide !== null);
}

function play(
  element: HTMLElement,
  keyframes: Keyframe[],
  duration: number,
): Glide | null {
  if (typeof element.animate !== "function") return null;

  return element.animate(keyframes, {
    id: ROW_GLIDE_ID,
    duration,
    easing: GLIDE_EASE,
  });
}
