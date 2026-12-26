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
  at,
  read,
  state,
  dispatch,
  step,
}: {
  open: boolean;
  rootRef: RefObject<HTMLElement | null>;
  /** The current piece's place on the strip, as rendered. */
  at: number;
  /** The latest strip, ahead of the render that shows it. */
  read: () => SwipeStrip;
  state: SwipeHost["state"];
  dispatch: (action: StripAction) => void;
  step: (by: -1 | 1) => void;
}) {
  const trackRef = useRef<HTMLDivElement>(null);
  const offsetRef = useRef(0);
  const springRef = useRef<ReturnType<typeof animate> | null>(null);
  const boundRef = useRef<ReturnType<typeof bindViewerSwipe> | null>(null);

  const draw = useCallback(
    (offset: number) => {
      offsetRef.current = offset;
      const track = trackRef.current;
      if (track) {
        track.style.transform = place(-read().strip.current.place, offset);
      }
    },
    [read],
  );

  const hold = useCallback(() => {
    springRef.current?.stop();
    springRef.current = null;
  }, []);

  /** A step in place (keys, dots): the new piece is there, nothing travels. */
  const land = useCallback(() => {
    boundRef.current?.drop();
    hold();
    offsetRef.current = 0;
  }, [hold]);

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

    const settle = (velocity: number) => {
      hold();
      const done = () => {
        springRef.current = null;
        draw(0);
        dispatch({ type: "settle" });
      };
      if (Math.abs(offsetRef.current) < 0.5) {
        done();
        return;
      }

      const spring = animate(offsetRef.current, 0, {
        ...VIEWER_SWIPE.SPRING,
        velocity,
        onUpdate: draw,
        onComplete: () => {
          if (springRef.current === spring) done();
        },
      });
      springRef.current = spring;
    };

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
      start: hold,
      place: draw,
      release: (by, velocity) => {
        if (by !== 0) {
          dispatch({ type: "commit", by });
          draw(offsetRef.current + by * placePx());
        }
        settle(velocity);
      },
      step,
    });
    boundRef.current = bound;

    return () => {
      boundRef.current = null;
      bound.dispose();
      hold();
      offsetRef.current = 0;
    };
  }, [dispatch, draw, hold, open, read, rootRef, state, step, welcomeTouch]);

  return { trackRef, land, freeze, welcomeTouch };
}
