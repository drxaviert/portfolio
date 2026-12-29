"use client";

import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type RefObject,
} from "react";
import { flushSync } from "react-dom";
import { openStrip, type StripPage } from "@/components/canvas/viewer-swipe";
import { readMs, readToken } from "@/lib/motion-tokens";
import { prefersReducedMotion } from "@/lib/reduced-motion";
import {
  createMorph,
  onPage,
  restRadius,
  type Clock,
  type Piece,
} from "./morph";
import type { Box, Picture, View } from "./pose";
import {
  stagePages,
  turnRole,
  updateStage,
  type Stage,
  type StageAction,
} from "./turn";
import "./lightbox-switch.css";

/** A step holds the old picture no longer than this for the new one's decode. */
export const DECODE_CAP_MS = 250;

/** Resolves when `ready` does or fails, and at the cap at the latest. */
export const atMost = (ready: Promise<unknown> | undefined) =>
  Promise.race([
    Promise.resolve(ready).catch(() => undefined),
    new Promise<void>((resolve) => window.setTimeout(resolve, DECODE_CAP_MS)),
  ]);

type Counted = Stage & { count: number };

/** What an open left on screen for a step: its view, and what its landing does. */
export type CaughtFlight = { seen: View; landed?: () => void };

const PAGE = "[data-switch-page]";
const FRAME = "[data-switch-frame]";

/**
 * Whether the current piece is most of what is on screen. In a step two lie on
 * each other: the one on top decides, by how far it has faded.
 */
function currentIsSeen(track: HTMLElement | null): boolean {
  const top = track?.querySelector<HTMLElement>(`${PAGE}[data-top]`);
  if (!top) return true;
  const covers = !(parseFloat(getComputedStyle(top).opacity) < 0.5);
  return covers === top.hasAttribute("data-current");
}

/** The step's timing, from the stylesheet. Read when a step is asked for. */
function readClock(root: HTMLElement | null): Clock {
  return {
    ms: readMs("--lightbox-step", root) ?? 300,
    ease: readToken("--lightbox-step-ease", root) || "ease-out",
    fadeMs: readMs("--lightbox-step-fade", root) ?? 180,
    fadeEase: readToken("--lightbox-step-fade-ease", root) || "ease-out",
  };
}

/**
 * The step between two items of a lightbox: one frame glides from the old item's
 * size to the new one's while the two pictures change inside it, each in its own
 * proportions. Every lightbox that steps uses this and has no switch of its own.
 * How to adopt it: docs/design-system/lightbox-switch.md.
 *
 * The lightbox draws `pages`, each with `pageProps(page)` on a box as large as the
 * screen and `data-switch-frame` on the picture's frame in it, at its rest size.
 * This owns which pages those are, and everything a step draws.
 */
export function useLightboxSwitch({
  open,
  rootRef,
  trackRef,
  closingRef,
  pictureAt,
  initial = { index: 0, count: 0 },
  catchFlight,
}: {
  open: boolean;
  /** Carries `data-lightbox-switch`: the timing is read off it. */
  rootRef: RefObject<HTMLElement | null>;
  /** The element the pages are in. */
  trackRef: RefObject<HTMLElement | null>;
  /** True from the start of a close: a step goes no further then. */
  closingRef: RefObject<boolean>;
  /** An item's proportions. Called in effects, with the latest render's items. */
  pictureAt: (index: number) => Picture | undefined;
  initial?: { index: number; count: number };
  /**
   * For a step to go on from: ends an open flight that is still on its way. Null
   * when the current piece is as it rests.
   */
  catchFlight?: (current: Piece) => CaughtFlight | null;
}) {
  const [stage, setStage] = useState<Counted>(() => ({
    strip: openStrip(initial.index, initial.count),
    turn: null,
    count: initial.count,
  }));
  /** The latest stage, ahead of the render that shows it. */
  const stageRef = useRef(stage);
  const [morph] = useState(createMorph);
  const clockRef = useRef<Clock | null>(null);
  const hostRef = useRef({ pictureAt, catchFlight });

  // First of the effects here: `adjust` changes the state while rendering.
  useLayoutEffect(() => {
    stageRef.current = stage;
  }, [stage]);
  useLayoutEffect(() => {
    hostRef.current = { pictureAt, catchFlight };
  });

  const put = useCallback((next: Counted) => {
    stageRef.current = next;
    setStage(next);
  }, []);

  /** The lightbox opens on an item. In the handler that opens it. */
  const reset = useCallback(
    (index: number, count: number, { loop = false } = {}) =>
      put({ strip: openStrip(index, count, { loop }), turn: null, count }),
    [put],
  );

  const dispatch = useCallback(
    (action: StageAction) => {
      const now = stageRef.current;
      const next = updateStage(now, action, now.count);
      if (next !== now) put({ ...next, count: now.count });
    },
    [put],
  );

  /** `dispatch` for a change that is derived while rendering. */
  const adjust = useCallback(
    (action: StageAction) =>
      setStage((now) => {
        const next = updateStage(now, action, now.count);
        return next === now ? now : { ...next, count: now.count };
      }),
    [],
  );

  const read = useCallback((): Counted => stageRef.current, []);

  /** One item on or back, in place. */
  const turn = useCallback(
    (by: -1 | 1) => {
      clockRef.current = readClock(rootRef.current);
      dispatch({ type: "turn", by, seen: currentIsSeen(trackRef.current) });
    },
    [dispatch, rootRef, trackRef],
  );

  const isSeen = useCallback(
    () => !stageRef.current.turn || currentIsSeen(trackRef.current),
    [trackRef],
  );

  /**
   * A close or a finger acts on what is on screen. Early in a step that is still
   * the piece before: it is the current one again. In one commit, as both go on
   * to measure or move it.
   */
  const backToSeen = useCallback(() => {
    if (!isSeen()) flushSync(() => dispatch({ type: "undo" }));
  }, [dispatch, isSeen]);

  const pieceOf = useCallback(
    (selector: string, index: number): Piece | null => {
      const page = trackRef.current?.querySelector<HTMLElement>(
        `${PAGE}${selector}`,
      );
      const frame = page?.querySelector<HTMLElement>(FRAME);
      const media = hostRef.current.pictureAt(index);
      return page && frame && media ? { page, frame, media } : null;
    },
    [trackRef],
  );
  const currentPiece = useCallback(
    () => pieceOf("[data-current]", stageRef.current.strip.current.index),
    [pieceOf],
  );

  /** The step is at its end now, wherever it had got to. */
  const land = useCallback(() => {
    morph.cancel();
    // At once, or the old piece stands behind the new one for a frame.
    if (stageRef.current.turn?.shown) {
      flushSync(() => dispatch({ type: "over" }));
    }
  }, [dispatch, morph]);

  /**
   * A close from the middle of a step: the one frame on screen goes to `target`
   * (screen px), with both pictures in it. Null when no frame is on its way.
   */
  const flyHome = useCallback(
    (
      target: { frame: Box; picture: Box },
      timing: KeyframeAnimationOptions,
    ): Animation | null => {
      const piece = currentPiece();
      if (!piece) return null;
      const { page, frame } = piece;
      const to = onPage(page, target.frame);

      return morph.home(
        piece,
        {
          frame: to,
          picture: onPage(page, target.picture),
          // As a flight from rest ends: its corners are scaled with the frame.
          radius: (restRadius() * to.width) / (frame.offsetWidth || 1),
        },
        timing,
      );
    },
    [currentPiece, morph],
  );

  /** That close is taken back: the current piece returns to its own size, alone. */
  const comeBack = useCallback(
    (timing: { ms: number; ease: string }): Animation | null => {
      const piece = currentPiece();
      const run = piece && morph.hold(piece, timing);
      dispatch({ type: "over" });
      return run;
    },
    [currentPiece, dispatch, morph],
  );

  // A step in place: the old piece holds until the new one's picture (an image, a
  // clip's poster) can be drawn, then the frame goes from one to the other
  // (morph.ts), then the old piece goes.
  const { turn: now } = stage;
  useLayoutEffect(() => {
    if (!open) return;

    const to = currentPiece();
    const from =
      now && pieceOf("[data-turn]:not([data-current])", now.from.index);
    if (!now || !to || !from) {
      morph.release(to);
      return;
    }
    const clock = clockRef.current ?? readClock(rootRef.current);

    let cancelled = false;
    const next = (action: StageAction) => () => {
      if (!cancelled && !closingRef.current) dispatch(action);
    };

    if (now.shown) {
      // A step during the opening flight goes on from where the flight has it.
      const flight = hostRef.current.catchFlight?.(from);

      void morph
        .turn(
          { from, to, top: to.page.hasAttribute("data-top") ? to : from },
          clock,
          { seen: flight?.seen, still: prefersReducedMotion() },
        )
        .then(next({ type: "over" }))
        .then(flight?.landed);
    } else {
      morph.hold(from, clock);
      const image = to.frame.querySelector("img");
      void atMost(image?.decode?.()).then(next({ type: "show" }));
    }

    return () => {
      cancelled = true;
    };
  }, [closingRef, currentPiece, dispatch, morph, now, open, pieceOf, rootRef]);

  // A resize moves the places the frame is going between: the step lands.
  useEffect(() => {
    if (!open) return;
    const onResize = () => {
      if (morph.active() && !closingRef.current) land();
    };
    window.addEventListener("resize", onResize);
    return () => {
      window.removeEventListener("resize", onResize);
      morph.cancel();
    };
  }, [closingRef, land, morph, open]);

  /** What a page's element carries. Its place is `placeOf`, its style the host's. */
  const pageProps = (page: StripPage) => {
    const isCurrent = page.id === stage.strip.current.id;
    return {
      "data-switch-page": "",
      "data-current": isCurrent || undefined,
      "data-turn": turnRole(stage, page),
      "data-top": stage.turn?.top === page.id || undefined,
      inert: !isCurrent,
    };
  };

  /** Where a page stands on the strip: the old one of a step stays on screen. */
  const placeOf = (page: StripPage) =>
    turnRole(stage, page) ? stage.strip.current.place : page.place;

  return {
    strip: stage.strip,
    /** A step is under way: nothing in a piece starts or changes until it is over. */
    turning: stage.turn !== null,
    pages: stagePages(stage),
    pageProps,
    placeOf,
    reset,
    dispatch,
    adjust,
    read,
    turn,
    isSeen,
    backToSeen,
    land,
    /** A frame is on its way, or two pieces are on screen. */
    active: morph.active,
    flyHome,
    comeBack,
  };
}
