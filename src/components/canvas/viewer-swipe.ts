/**
 * The focus viewer's touch swipe, as numbers: where every item sits on the
 * strip, how a drag resists past an end, and what a release does. The axis
 * lock and the release sampling are the home carousel's (carousel-swipe.ts);
 * what commits is the viewer's own, since the carousel's is tuned for its stack.
 *
 * ORDER, in one place: `items` order (the canvas's CANVAS_MEDIA: projects in
 * cluster order), the one the arrow keys already step through. The keys wrap;
 * a swipe stops at the first and last item and resists instead. A strip opened
 * with `loop` has no ends: there a swipe goes round like the keys.
 *
 * One strip, one number: each item has a fixed centre on it (`stripCentres`)
 * and the strip is moved by `x`. An item is in the middle at `x = -centre`. A
 * commit changes which item is current and nothing else, so a drag can catch
 * the strip at any moment and carry on from where it is drawn.
 */

import { FIT, fitBox } from "./transition";

export const VIEWER_SWIPE = {
  /**
   * A touch that lands this close to the left or right screen edge belongs to
   * the browser's own back / forward swipe.
   */
  EDGE_PX: 24,
  /** Closer to rest than this, a touch is a tap and not a catch. */
  CATCH_PX: 8,
  /** A finger still for this long before it lifts placed the item: no flick. */
  STILL_MS: 90,
  /** Release speed (px/ms) that commits whatever the travel. */
  FLICK_PX_PER_MS: 0.5,
  /** The share of the way to the neighbour a release commits at. */
  COMMIT_PROGRESS: 0.5,
  /** iOS's rubber band: how much of the first pixel past an end is followed. */
  RUBBER: 0.55,
  /**
   * The finish: critically damped, so it lands without a bounce, at a 0.35s
   * response. Seeded with the release speed.
   */
  SPRING: {
    type: "spring",
    stiffness: 320,
    damping: 36,
    mass: 1,
    restDelta: 0.5,
    restSpeed: 20,
  },
} as const;

type Size = { width: number; height: number };

/**
 * Each item's centre on the strip, in px, the first at 0. Neighbours are as far
 * apart as it takes for the wider of the two to clear the screen edge by one
 * gutter, so nothing shows beside the open item and a portrait piece does not
 * leave a screen of empty space behind it. `stage` is the box the frames are
 * fitted to, `screenW` the width they leave through; both in screen px.
 */
export function stripCentres(
  sizes: readonly Size[],
  stage: Size,
  screenW: number,
): number[] {
  const centres: number[] = [];
  let previousWidth = 0;

  for (const [index, size] of sizes.entries()) {
    const { width } = fitBox(
      size.width,
      size.height,
      stage.width,
      stage.height,
    );

    centres.push(
      index === 0
        ? 0
        : centres[index - 1] +
            Math.round(
              screenW / 2 +
                Math.max(previousWidth, width) / 2 +
                FIT.phoneGutter,
            ),
    );
    previousWidth = width;
  }

  return centres;
}

/** How far the strip follows a finger `over` px past an end (signed). */
export function rubberBand(over: number, dimension: number): number {
  if (dimension <= 0) return 0;
  const eased =
    1 - 1 / ((Math.abs(over) * VIEWER_SWIPE.RUBBER) / dimension + 1);

  return Math.sign(over) * eased * dimension;
}

/** The finger distance behind a drawn stretch: `rubberBand` undone. */
export function rubberBandInverse(drawn: number, dimension: number): number {
  if (dimension <= 0) return 0;
  const share = Math.min(Math.abs(drawn) / dimension, 0.999);

  return (
    (Math.sign(drawn) * dimension * (1 / (1 - share) - 1)) / VIEWER_SWIPE.RUBBER
  );
}

/**
 * How far the current item may be dragged from rest: to the next one on the
 * left (negative), to the previous one on the right. 0 where there is none.
 */
export type SwipeRoom = { next: number; previous: number };

export function swipeRoom(
  centres: readonly number[],
  index: number,
): SwipeRoom {
  const here = centres[index] ?? 0;

  return {
    next: index < centres.length - 1 ? centres[index + 1] - here : 0,
    previous: index > 0 ? here - centres[index - 1] : 0,
  };
}

/** Finger distance from rest -> drawn distance: 1:1 in the room, then resisting. */
export function drawnOffset(
  finger: number,
  room: SwipeRoom,
  dimension: number,
): number {
  if (finger < -room.next) {
    return -room.next + rubberBand(finger + room.next, dimension);
  }
  if (finger > room.previous) {
    return room.previous + rubberBand(finger - room.previous, dimension);
  }
  return finger;
}

/** The finger distance a strip drawn at `drawn` stands for (a catch). */
export function fingerOffset(
  drawn: number,
  room: SwipeRoom,
  dimension: number,
): number {
  if (drawn < -room.next) {
    return -room.next + rubberBandInverse(drawn + room.next, dimension);
  }
  if (drawn > room.previous) {
    return room.previous + rubberBandInverse(drawn - room.previous, dimension);
  }
  return drawn;
}

/**
 * What a release does: +1 next, -1 previous, 0 back to the current item.
 *
 * A flick decides on its own, but only in the direction this gesture went:
 * pulling an item over and flicking it back cancels. Because it is measured
 * from where the finger landed, a second flick while the last item is still
 * arriving steps again. Without a flick, half the way to the neighbour commits.
 */
export function releaseStep({
  offset,
  travel,
  velocity,
  room,
}: {
  /** Drawn distance from the current item's rest (negative: next is showing). */
  offset: number;
  /** How far this finger moved, landing to release. */
  travel: number;
  /** Release speed, px/ms (negative: moving left). */
  velocity: number;
  room: SwipeRoom;
}): -1 | 0 | 1 {
  if (Math.abs(velocity) >= VIEWER_SWIPE.FLICK_PX_PER_MS) {
    if (Math.sign(travel) !== Math.sign(velocity)) return 0;
    if (velocity < 0) return room.next > 0 ? 1 : 0;
    return room.previous > 0 ? -1 : 0;
  }

  if (room.next > 0 && -offset >= room.next * VIEWER_SWIPE.COMMIT_PROGRESS)
    return 1;
  if (
    room.previous > 0 &&
    offset >= room.previous * VIEWER_SWIPE.COMMIT_PROGRESS
  ) {
    return -1;
  }
  return 0;
}

/** One mounted frame. The id outlives the item it shows (an arrow step). */
export type StripPage = {
  id: number;
  /** Which item it shows. */
  index: number;
  /**
   * Where it stands on the strip: its index, or on a strip that loops any whole
   * number, one more for each step on and one less for each step back. So the
   * first item also stands after the last, and in a set of two the other one
   * stands on both sides.
   */
  place: number;
  /**
   * `viewer`: the opened or arrow-stepped media, as the viewer has always drawn
   * it. `strip`: a neighbour, or the opened piece once a swipe has taken it.
   */
  kind: "viewer" | "strip";
};

/** The item at a place on the strip. */
export function indexAt(place: number, count: number): number {
  return ((place % count) + count) % count;
}

/** Whether an item stands at `place`: anywhere on a strip that loops. */
function occupied(place: number, count: number, loop: boolean): boolean {
  return loop || (place >= 0 && place < count);
}

/** Whether the strip goes on to the next (+1) or the previous (-1) item. */
export function stripGoesOn(strip: Strip, by: -1 | 1, count: number): boolean {
  return occupied(strip.current.place + by, count, strip.loop);
}

/**
 * The frames to mount around `current`: it and, where a finger can swipe, one
 * neighbour a side, plus `leaving` while the strip still moves. A frame that is
 * already mounted keeps its id, so a commit never remounts the media under the
 * finger.
 */
export function stripPages(
  pages: readonly StripPage[],
  current: StripPage,
  {
    count,
    neighbours,
    leaving = null,
    loop = false,
  }: {
    count: number;
    neighbours: boolean;
    leaving?: number | null;
    loop?: boolean;
  },
): StripPage[] {
  if (!neighbours) return [current];

  const wanted = new Set([current.place - 1, current.place + 1]);
  // Only kept, never mounted for this: it is there or it is not on screen.
  if (leaving !== null && pages.some((page) => page.place === leaving)) {
    wanted.add(leaving);
  }
  wanted.delete(current.place);

  let nextId = Math.max(current.id, ...pages.map((page) => page.id)) + 1;
  const others = [...wanted]
    .filter((place) => occupied(place, count, loop))
    .map(
      (place): StripPage =>
        pages.find(
          (page) => page.place === place && page.id !== current.id,
        ) ?? {
          id: nextId++,
          index: indexAt(place, count),
          place,
          kind: "strip",
        },
    );

  return [current, ...others].sort((a, b) => a.place - b.place);
}

/** Everything the viewer knows about what is mounted and which item is open. */
export type Strip = {
  current: StripPage;
  /** The strip has no ends: the first item follows the last. */
  loop: boolean;
  /** The place two back whose item may still be on its way out. */
  leaving: number | null;
  /** The strip is travelling to a new current item; its clip waits for it. */
  moving: boolean;
  /** The reader has left the item the viewer opened on. */
  visited: boolean;
  neighbours: boolean;
  pages: StripPage[];
};

export type StripAction =
  | { type: "open"; index: number }
  /** Arrow keys and the previous/next buttons: in place, wrapping. */
  | { type: "step"; by: number }
  /** A swipe takes the opened piece over from the WebGL plane. */
  | { type: "take" }
  | { type: "commit"; by: -1 | 1 }
  | { type: "settle" }
  | { type: "neighbours"; on: boolean };

export function openStrip(
  index: number,
  count: number,
  { loop = false }: { loop?: boolean } = {},
): Strip {
  const at = Math.min(Math.max(index, 0), Math.max(count - 1, 0));
  const current: StripPage = { id: 0, index: at, place: at, kind: "viewer" };

  return {
    current,
    // One item has nothing to go round to.
    loop: loop && count > 1,
    leaving: null,
    moving: false,
    visited: false,
    neighbours: false,
    pages: [current],
  };
}

export function updateStrip(
  strip: Strip,
  action: StripAction,
  count: number,
): Strip {
  const next = { ...strip };

  switch (action.type) {
    case "open":
      // The mounted frame is reused, so an open never pays for a new one.
      next.current = {
        ...openStrip(action.index, count).current,
        id: strip.current.id,
      };
      next.leaving = null;
      next.moving = false;
      next.visited = false;
      break;
    case "step": {
      if (count < 2) return strip;
      const place = strip.current.place + action.by;
      const index = indexAt(place, count);
      next.current = {
        id: strip.current.id,
        index,
        place: strip.loop ? place : index,
        kind: "viewer",
      };
      next.leaving = null;
      next.moving = false;
      next.visited = true;
      break;
    }
    case "take":
      if (strip.current.kind === "strip") return strip;
      next.current = { ...strip.current, kind: "strip" };
      break;
    case "commit": {
      if (!stripGoesOn(strip, action.by, count)) return strip;
      const place = strip.current.place + action.by;
      next.current = strip.pages.find((page) => page.place === place) ?? {
        id: Math.max(...strip.pages.map((page) => page.id)) + 1,
        index: indexAt(place, count),
        place,
        kind: "strip",
      };
      next.leaving = place - 2 * action.by;
      next.moving = true;
      next.visited = true;
      break;
    }
    case "settle":
      if (!strip.moving && strip.leaving === null) return strip;
      next.leaving = null;
      next.moving = false;
      break;
    case "neighbours":
      if (strip.neighbours === action.on) return strip;
      next.neighbours = action.on;
      break;
  }

  next.pages = stripPages(strip.pages, next.current, {
    count,
    neighbours: next.neighbours,
    leaving: next.leaving,
    loop: next.loop,
  });

  return next;
}
