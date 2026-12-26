"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  type RefObject,
} from "react";
import { animate } from "motion/react";
import {
  bindViewerSwipe,
  type SwipeHost,
} from "@/components/canvas/bind-viewer-swipe";
import { FIT } from "@/components/canvas/transition";
import {
  VIEWER_SWIPE,
  stripGoesOn,
  type Strip,
  type StripAction,
} from "@/components/canvas/viewer-swipe";
import { prefersReducedMotion } from "@/lib/reduced-motion";

/** A finger can reach this screen, so the pieces either side are worth having. */
const TOUCH = "(any-pointer: coarse)";

/** One place on the strip: a screen and a gutter. In CSS, so a resize keeps it. */
const place = (n: number, px = 0) =>
  `translateX(calc((100vw + ${FIT.phoneGutter}px) * ${n} + ${px}px))`;
const placePx = () => window.innerWidth + FIT.phoneGutter;

/** Where a page stands on the strip. It never moves: the strip does. */
export const pagePlace = (n: number) => place(n);

export type SwipeStrip = {
  strip: Strip;
  count: number;
};

/**
 * The lightbox's swipe: the playground viewer's gesture and numbers
 * (bind-viewer-swipe.ts, viewer-swipe.ts) on a strip of whole screens, one
 * piece on each. The strip loops: the first piece follows the last, as it does
 * for the keys and the dots. It is drawn `offset` px from the current piece's
 * place; the finger or the spring writes that, never React. A commit changes
 * which piece is current and adds one place to the offset, so nothing on screen
 * jumps and the next finger can catch it on its way.
 */
export function useZoomSwipe({
  open,
  rootRef,
  trackRef,
  at,
  read,
  state,
  dispatch,
  grab,
  step,
}: {
  open: boolean;
  rootRef: RefObject<HTMLElement | null>;
  /** The strip itself. Its transform is written here and nowhere else. */
  trackRef: RefObject<HTMLElement | null>;
  /** The current piece's place on the strip, as rendered. */
  at: number;
  /** The latest strip, ahead of the render that shows it. */
  read: () => SwipeStrip;
  state: SwipeHost["state"];
  dispatch: (action: StripAction) => void;
  /** A finger takes the strip: what it holds is what is on screen. */
  grab: () => void;
  step: (by: -1 | 1) => void;
}) {
  const offsetRef = useRef(0);
  const springRef = useRef<ReturnType<typeof animate> | null>(null);
  /** The spring's speed, px/s. */
  const speedRef = useRef(0);
  const boundRef = useRef<ReturnType<typeof bindViewerSwipe> | null>(null);

  const draw = useCallback(
    (offset: number) => {
      offsetRef.current = offset;
      const track = trackRef.current;
      if (track) {
        track.style.transform = place(-read().strip.current.place, offset);
      }
    },
    [read, trackRef],
  );

  const hold = useCallback(() => {
    springRef.current?.stop();
    springRef.current = null;
  }, []);

  /** Lets the strip go: it springs to the current piece's place. */
  const settle = useCallback(
    (velocity: number) => {
      const done = () => {
        springRef.current = null;
        draw(0);
        dispatch({ type: "settle" });
      };
      if (Math.abs(offsetRef.current) < 0.5) {
        done();
        return;
      }

      let last = performance.now();
      speedRef.current = velocity;
      const spring = animate(offsetRef.current, 0, {
        ...VIEWER_SWIPE.SPRING,
        velocity,
        onUpdate: (offset) => {
          const now = performance.now();
          if (now > last) {
            speedRef.current =
              ((offset - offsetRef.current) / (now - last)) * 1000;
          }
          last = now;
          draw(offset);
        },
        onComplete: () => {
          if (springRef.current === spring) done();
        },
      });
      springRef.current = spring;
    },
    [dispatch, draw],
  );

  const release = useCallback(
    (by: -1 | 0 | 1, velocity: number) => {
      // Before the offset is changed: stopping a spring draws it once more.
      hold();
      if (by !== 0) {
        dispatch({ type: "commit", by });
        draw(offsetRef.current + by * placePx());
      }
      settle(velocity);
    },
    [dispatch, draw, hold, settle],
  );

  /**
   * A key or a dot while the strip is under way: the step goes along with it, as
   * the next swipe would, so no piece jumps. False at rest, where a step changes
   * the piece in place.
   */
  const join = useCallback(
    (by: -1 | 1) => {
      if (Math.abs(offsetRef.current) <= VIEWER_SWIPE.CATCH_PX) return false;
      const speed = springRef.current ? speedRef.current : 0;
      boundRef.current?.drop();
      release(by, speed);
      return true;
    },
    [release],
  );

  /** The lightbox is closing: the picture flies from where it is drawn. */
  const freeze = useCallback(() => {
    boundRef.current?.drop();
    hold();
  }, [hold]);

  /** Mounts the pieces either side, once there is a finger to bring them in. */
  const welcomeTouch = useCallback(
    (touched = false) => {
      if (state() !== "ready" || prefersReducedMotion()) return;
      if (touched || window.matchMedia(TOUCH).matches) {
        dispatch({ type: "neighbours", on: true });
      }
    },
    [dispatch, state],
  );

  // A step or a commit has rendered: the strip shows the current piece's place
  // plus what is left to travel, before the paint.
  useLayoutEffect(() => {
    if (open) draw(offsetRef.current);
  }, [at, draw, open]);

  useEffect(() => {
    const root = rootRef.current;
    if (!open || !root) return;

    const bound = bindViewerSwipe(root, {
      state,
      follows: () => !prefersReducedMotion(),
      moving: () => springRef.current !== null,
      offset: () => offsetRef.current,
      room: () => {
        const { strip, count } = read();

        return {
          next: stripGoesOn(strip, 1, count) ? placePx() : 0,
          previous: stripGoesOn(strip, -1, count) ? placePx() : 0,
        };
      },
      touched: () => welcomeTouch(true),
      start: () => {
        hold();
        grab();
      },
      place: draw,
      release,
      step,
    });
    boundRef.current = bound;

    return () => {
      boundRef.current = null;
      bound.dispose();
      hold();
      offsetRef.current = 0;
    };
  }, [
    draw,
    grab,
    hold,
    open,
    read,
    release,
    rootRef,
    state,
    step,
    welcomeTouch,
  ]);

  return { join, freeze, welcomeTouch };
}
