import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import type { RefObject } from "react";
import { mq } from "@/lib/breakpoints";

/**
 * The dock's auto-hide on a phone on its side (pf-h2p.36, refining Dat's
 * 2026-12-12 decision that the landscape nav is pinned). The bar takes a fifth
 * of a 390px-tall screen, so reading down slides it out and reading up brings
 * it back.
 *
 * JS decides only whether the nav is hidden, as `data-nav-hidden` on <html>; what
 * that looks like, and that it applies only in landscape, is CSS (nav-dock.css).
 * So turning the phone upright shows the nav with no script involved, and a
 * reversal mid-slide is a CSS transition retargeting from where it is.
 */
export const AUTOHIDE = {
  /** Travel down, from the last turning point, before it hides (px). */
  hideAfter: 24,
  /** Travel up before it shows: less, because reaching for the nav is a request. */
  showAfter: 12,
  /** This close to either end of the page counts as the end: always shown. */
  edge: 8,
  /** A page with less scroll than this never hides it: nothing to gain. */
  minRange: 120,
} as const;

export type AutohideState = {
  /** The furthest point in the direction being travelled: travel counts from it. */
  turn: number;
  hidden: boolean;
};

/**
 * One scroll reading. `null` is a page just arrived at: the first reading only
 * anchors, so a restored scroll position is not a scroll down.
 */
export function stepAutohide(
  prev: AutohideState | null,
  { top, max, held }: { top: number; max: number; held: boolean },
): AutohideState {
  // Rubber-banding reports positions past both ends; the page is at its end.
  const y = Math.min(Math.max(top, 0), Math.max(max, 0));

  if (
    !prev ||
    held ||
    max < AUTOHIDE.minRange ||
    y <= AUTOHIDE.edge ||
    y >= max - AUTOHIDE.edge
  ) {
    return { turn: y, hidden: false };
  }

  if (prev.hidden) {
    const turn = Math.max(prev.turn, y);
    return turn - y >= AUTOHIDE.showAfter
      ? { turn: y, hidden: false }
      : { turn, hidden: true };
  }

  const turn = Math.min(prev.turn, y);
  return y - turn >= AUTOHIDE.hideAfter
    ? { turn: y, hidden: true }
    : { turn, hidden: false };
}

/**
 * The page's own scroller, or null for anything else that scrolls: a code block,
 * a chip row, a dialog, the outgoing copy of a view. Same boxes as
 * smooth-scroll.tsx TARGETS, plus the document (home, the message screens).
 */
export function pageScroller(target: EventTarget | null): Element | null {
  if (target instanceof Document) return target.scrollingElement;
  if (!(target instanceof Element)) return null;
  if (!target.matches(".wd-reader-scroll, .wd-index-scroll")) return null;

  return target.closest("[data-leave], [data-exit-ghost]") ? null : target;
}

/**
 * The nav is in use: keyboard focus is on it, its theme menu is open, or its
 * head is out (the empty slot is the way back for it).
 */
function navHeld(dock: HTMLElement): boolean {
  return (
    dock.dataset.headAway === "true" ||
    dock.querySelector(
      ':focus-visible, [aria-expanded="true"], .phase-row[data-visible="true"]',
    ) !== null
  );
}

const HIDDEN_ATTR = "data-nav-hidden";

export function useNavAutohide(
  dockRef: RefObject<HTMLElement | null>,
  pathname: string,
): void {
  const live = useRef<{ scroller: Element; state: AutohideState } | null>(null);

  const show = useCallback(() => {
    live.current = null;
    document.documentElement.removeAttribute(HIDDEN_ATTR);
  }, []);

  // A new page always arrives with its nav.
  useLayoutEffect(show, [pathname, show]);

  useEffect(() => {
    const landscape = window.matchMedia(mq.phoneLandscape);

    // Scroll does not bubble, but it does capture: one listener hears every
    // page's scroller, whichever view the drawer mounts.
    const onScroll = (event: Event) => {
      const dock = dockRef.current;
      if (!landscape.matches || !dock) return;

      const scroller = pageScroller(event.target);
      if (!scroller) return;

      const state = stepAutohide(
        live.current?.scroller === scroller ? live.current.state : null,
        {
          top: scroller.scrollTop,
          max: scroller.scrollHeight - scroller.clientHeight,
          held: navHeld(dock),
        },
      );
      live.current = { scroller, state };
      document.documentElement.toggleAttribute(HIDDEN_ATTR, state.hidden);
    };

    // Tab reaches the nav wherever it is, so focus brings it back.
    const onFocus = (event: FocusEvent) => {
      const target = event.target as Element;
      if (dockRef.current?.contains(target) && target.matches(":focus-visible"))
        show();
    };

    document.addEventListener("scroll", onScroll, {
      capture: true,
      passive: true,
    });
    document.addEventListener("focusin", onFocus);
    // Only the orientation: a phone's toolbar resizes the window mid-scroll.
    landscape.addEventListener("change", show);

    return () => {
      document.removeEventListener("scroll", onScroll, { capture: true });
      document.removeEventListener("focusin", onFocus);
      landscape.removeEventListener("change", show);
      show();
    };
  }, [dockRef, show]);
}
