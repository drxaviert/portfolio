import type { CarryTrack, NavCarry } from "@/components/nav/nav-flight";
/** A viewport-space rectangle. Everything the morph measures is one of these. */
export type Box = {
  left: number;
  top: number;
  width: number;
  height: number;
};

export type Flip = {
  x: number;
  y: number;
  scaleX: number;
  scaleY: number;
};

/**
 * The nav's own default flight, for the moves it makes with no drawer behind it
 * (a Forward restore into a reader, a route change out of one). A drawer open or
 * close always hands the dock the drawer's timing (use-morph.ts,
 * carousel-step.ts), so these never drive the morph itself.
 */
export const MORPH_EASE: [number, number, number, number] = [0.32, 0.72, 0, 1];
export const MORPH_OPEN_S = 0.48;
export const MORPH_CLOSE_S = 0.3;

/**
 * The card-less close has no card to land on, so the panel leaves in place:
 * it scales down about what the reader is looking at, on the close flight.
 */
export const CLOSE_SCALE = 0.95;

/**
 * The centre of the part of `rect` that is actually on screen, in the
 * element's own coordinates — a transform origin for an exit that must shrink
 * in place, not from the top of a panel taller than the viewport.
 */
export function visibleCentre(
  rect: DOMRect,
  viewport: { width: number; height: number },
): string {
  const left = Math.max(rect.left, 0);
  const top = Math.max(rect.top, 0);
  const right = Math.min(rect.right, viewport.width);
  const bottom = Math.min(rect.bottom, viewport.height);

  if (right <= left || bottom <= top) return "50% 50%";

  return `${Math.round((left + right) / 2 - rect.left)}px ${Math.round(
    (top + bottom) / 2 - rect.top,
  )}px`;
}

/**
 * The transform that puts the `to` box exactly over the `from` box, with the
 * origin at the top-left corner. The panel keeps its final layout box the whole
 * time, so only `transform` ever animates.
 */
export function flipFrom(from: Box, to: Box): Flip {
  return {
    x: from.left - to.left,
    y: from.top - to.top,
    scaleX: from.width / to.width,
    scaleY: from.height / to.height,
  };
}

/** A box in viewport space, from a live element rect. */
export function toBox(rect: DOMRect): Box {
  return {
    left: rect.left,
    top: rect.top,
    width: rect.width,
    height: rect.height,
  };
}

/**
 * A flight promise that always settles within the flight's own duration. A
 * paused or throttled frame loop — an occluded window, a background tab, low
 * power — must not be able to hold a route change hostage and leave the reader
 * transparent with no way back.
 */
export function landWithin(
  flight: Promise<unknown>,
  seconds: number,
): Promise<void> {
  return Promise.race([
    flight.then(
      () => undefined,
      () => undefined,
    ),
    new Promise<void>((resolve) => window.setTimeout(resolve, seconds * 1000)),
  ]);
}

/** m42 (the y translation) of a transform list such as `translateY(12px) scale(2)`. */
function translateY(transform: unknown): number | null {
  if (typeof transform !== "string") return null;
  if (transform === "none") return 0;

  try {
    return new DOMMatrixReadOnly(transform).m42;
  } catch {
    return null;
  }
}

/**
 * The panel's flight as data: its Web Animation and the y translation at each
 * end. Null when the panel has no two-keyframe transform animation yet (Motion
 * starts its animation a tick after `animate()` returns) or ever (a spring run
 * on the main thread).
 */
function findFlight(panel: HTMLElement): CarryTrack | null {
  const flights = panel
    .getAnimations()
    .filter(
      (a) =>
        a.effect instanceof KeyframeEffect &&
        a.effect.getKeyframes().some((k) => "transform" in k),
    );
  const animation = flights[flights.length - 1];
  const effect = animation?.effect as KeyframeEffect | undefined;
  if (!animation || !effect) return null;

  const frames = effect
    .getKeyframes()
    .filter((k) => "transform" in k)
    .map((k) => translateY(k.transform));
  const from = frames[0];
  const to = frames[frames.length - 1];
  if (frames.length !== 2 || from == null || to == null) return null;

  return { animation, from, to };
}

/**
 * The flight's live y offset as a pure function of its timeline, with no style
 * read. The flight is a compositor-driven Web Animation, so its live transform
 * exists only inside the compositor: `getComputedStyle(panel).transform` makes
 * the main thread re-sample the animation and recalculate style on every call
 * (6.5ms of a 12ms frame at 4x CPU throttle, pf-3x9.114). The animation's eased
 * progress is a timing read, not a style read, and the endpoints are its own
 * keyframes, so the same number costs nothing.
 */
function sampleEdge({ animation, from, to }: CarryTrack): number {
  const progress = animation.effect?.getComputedTiming().progress;

  return from + (to - from) * (progress ?? 0);
}

/**
 * The nav's carry source for a panel (or the Back ghost's copy): its live
 * vertical offset from rest, and the zoom that offset is in. One definition for
 * the open and the close. The offset comes from the flight's timeline; the
 * computed-style read is only the fallback. `track` lets the dock run the nav
 * on the same timeline (a Web Animation of its own) instead of a frame loop.
 */
export function carryFrom(
  panel: HTMLElement,
  until: Promise<unknown>,
): NavCarry {
  const layer = panel.closest<HTMLElement>(".wd-expand-layer");
  const fit = layer ? parseFloat(window.getComputedStyle(layer).zoom) : 1;
  let track: CarryTrack | null = null;
  const find = () => (track ??= findFlight(panel));

  return {
    zoom: Number.isFinite(fit) && fit > 0 ? fit : 1,
    until,
    track: find,
    edge: () => {
      const found = find();
      if (found) return sampleEdge(found);

      const transform = window.getComputedStyle(panel).transform;

      return transform && transform !== "none"
        ? new DOMMatrixReadOnly(transform).m42
        : 0;
    },
  };
}
