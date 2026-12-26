"use client";

import { useEffect, useRef } from "react";
import type { RefObject } from "react";
import {
  HOME_ROOT_SELECTOR,
  holdHomeCovered,
} from "@/components/home/home-cover";
import { DOCK_SELECTOR } from "@/components/nav/nav-flight";
import { loopTab, openDialog } from "@/components/overlay/tab-loop";
import {
  holdPageScrollbarGutter,
  pageScrollbarGutter,
} from "./page-scrollbar-gutter";

/**
 * The page behind an overlay does not scroll, and the scrollbar's width is put
 * back as padding so the page does not shift sideways when it goes.
 *
 * Counted, not saved: the sheet can be open under a reader, and the reader's
 * unmount must not hand the page its scroll back while the sheet still holds
 * it. The first lock records the page's own values, the last release restores
 * them.
 */
let locks = 0;
let saved: { overflow: string; paddingRight: string } | null = null;

function lockPageScroll(): () => void {
  const body = document.body;

  if (locks === 0) {
    // A cached reading: the live one is a layout read inside the open commit.
    const gutter = pageScrollbarGutter();

    holdPageScrollbarGutter(true);

    saved = {
      overflow: body.style.overflow,
      paddingRight: body.style.paddingRight,
    };
    body.style.overflow = "hidden";
    if (gutter > 0) body.style.paddingRight = `${gutter}px`;
  }

  locks += 1;

  return () => {
    locks -= 1;

    if (locks > 0 || !saved) return;

    body.style.overflow = saved.overflow;
    body.style.paddingRight = saved.paddingRight;
    saved = null;
    holdPageScrollbarGutter(false);
  };
}

/**
 * The covered page's decoration (the ambient CSS loops and the shader) holds
 * its frames until the overlay closes; see horizon-motion.css and faux-ui.css.
 * Held by every open overlay, so a reader closing over the sheet does not
 * restart the loops underneath it.
 */
const covered = new Set<symbol>();

function holdDecoration(): () => void {
  const token = Symbol("overlay");

  covered.add(token);
  document.documentElement.dataset.overlayOpen = "true";

  return () => {
    covered.delete(token);

    if (covered.size === 0) delete document.documentElement.dataset.overlayOpen;
  };
}

/**
 * What every overlay over the homepage shares: the page's scroll lock, the
 * ambient decoration held still, the homepage taken out of the tab order and
 * the accessibility tree, and one Tab loop across the panel and the nav
 * (tab-loop.ts).
 *
 * The nav lives in the root layout, outside the overlay, so it is never part of
 * the inert background: Tab cycles skip link -> panel -> nav and round.
 */
export function useOverlayBehaviour(
  panelRef: RefObject<HTMLElement | null>,
  options: {
    /** Hold the page's scroll while the overlay is on screen. */
    lockScroll: boolean;
    /** Take the homepage out of the tab order (the overlay owns the page). */
    lockHome: boolean;
    /** Hold the ambient background still. */
    covered: boolean;
    /**
     * The overlay is at rest over the page: take the homepage out of style and
     * layout (home-cover.ts). Off during the flights, which measure the home.
     */
    hideHome?: boolean;
    /** Called on unmount, once the background is interactive again. */
    returnFocus?: () => void;
  },
) {
  const {
    lockScroll,
    lockHome,
    covered: holdFrames,
    hideHome = false,
    returnFocus,
  } = options;
  const inertRef = useRef<HTMLElement | null>(null);
  const returnFocusRef = useRef(returnFocus);

  // Keep the unmount callback current without reading or writing a ref during
  // render: the effect below captures only this ref.
  useEffect(() => {
    returnFocusRef.current = returnFocus;
  });

  // The lock follows the phase: the shell holds the page while it is on
  // screen, and releases it the moment it is closed (including when a cached
  // tree is hidden with the shell still believing it was open).
  useEffect(() => {
    if (!lockScroll) return;

    return lockPageScroll();
  }, [lockScroll]);

  // The homepage leaves the tab order and the accessibility tree once the
  // overlay owns it, and gets both back when the shell closes.
  useEffect(() => {
    if (!lockHome) {
      inertRef.current?.removeAttribute("inert");
      inertRef.current = null;
      return;
    }

    if (inertRef.current) return;

    const background = document.querySelector<HTMLElement>(HOME_ROOT_SELECTOR);
    background?.setAttribute("inert", "");
    inertRef.current = background;
  }, [lockHome]);

  // Its own unmount-only cleanup: a close flips `lockHome` back before the
  // overlay is gone, and the background has to stay inert through that exit.
  useEffect(
    () => () => {
      inertRef.current?.removeAttribute("inert");
      inertRef.current = null;
    },
    [],
  );

  useEffect(() => {
    if (!holdFrames) return;

    return holdDecoration();
  }, [holdFrames]);

  useEffect(() => {
    if (!hideHome) return;

    return holdHomeCovered();
  }, [hideHome]);

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      // The topmost layer owns Tab: one that has answered this press already,
      // or a full-screen view open over this overlay.
      if (event.defaultPrevented || openDialog()) return;

      // The nav is one element in the root layout, outside the panel; the tab
      // order runs skip link -> panel -> nav, then wraps back.
      loopTab(event, [
        document.querySelector("[data-skip-link]"),
        panelRef.current,
        document.querySelector(DOCK_SELECTOR),
      ]);
    }

    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [panelRef]);

  // Declared last: the effects above release the page first, so focus returns
  // to a live control rather than one inside an inert subtree. The callback
  // decides whether this is a real close: development Strict Mode runs the
  // cleanup once on mount, with the overlay still on screen.
  useEffect(
    () => () => {
      returnFocusRef.current?.();
    },
    [],
  );
}
