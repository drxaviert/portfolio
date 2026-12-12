"use client";

import { useEffect, useState, type RefObject } from "react";
import { registerResizeStep } from "@/lib/resize-step";

/** The ramp length, in container heights, once the fade has started. */
export const RAMP_SCREENS = 0.35;

/**
 * The fade value for a scroll position. It starts after `screens` container
 * heights of scroll and ramps 0 -> 1 over the next RAMP_SCREENS container
 * heights, clamped 0..1, so it scales with the window height. Both numbers are
 * then clamped to the scrollable range (scrollHeight - clientHeight): on a
 * short page the ramp shrinks to at most half the range and slides up so it
 * ends at the very bottom, so the button always reaches 1 wherever it can be
 * shown at all. A page that cannot scroll stays at 0.
 */
export function topFade(
  scrollTop: number,
  clientHeight: number,
  scrollHeight: number,
  screens: number,
): number {
  const max = scrollHeight - clientHeight;
  if (max <= 0) return 0;

  const ramp = Math.min(clientHeight * RAMP_SCREENS, max / 2);
  if (ramp <= 0) return 0;
  const start = Math.min(clientHeight * screens, max - ramp);

  return Math.min(1, Math.max(0, (scrollTop - start) / ramp));
}

/**
 * "↑ Top" fades with the scroll instead of popping on at a cut-off (see
 * topFade for the math). Recomputed on scroll and on resize (through the reader's shared resize step), so it adapts live
 * as the window is dragged.
 *
 * The fade is written straight to `fadeRef` as `--top-fade`, so scrolling never
 * re-renders React; state changes only when the button crosses 0, which is
 * what the returned boolean (present, focusable, clickable) tracks.
 *
 * Scroll events fire far more often than the value can change, so the read is
 * coalesced into one animation frame and the listener stays passive: reading
 * `scrollTop` never blocks the scroll itself.
 */
export function useShowTop(
  scrollEl: HTMLElement | null,
  screens = 1,
  fadeRef?: RefObject<HTMLElement | null>,
): boolean {
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (!scrollEl) return;

    // Read on the reader's shared resize step (lib/resize-step.ts), write in
    // its write phase; scroll only requests a frame, it never reads.
    const step = registerResizeStep({
      targets: [scrollEl],
      read: () => ({
        scrollTop: scrollEl.scrollTop,
        clientHeight: scrollEl.clientHeight,
        scrollHeight: scrollEl.scrollHeight,
      }),
      write({ scrollTop, clientHeight, scrollHeight }) {
        const fade = topFade(scrollTop, clientHeight, scrollHeight, screens);

        fadeRef?.current?.style.setProperty("--top-fade", String(fade));
        setShow(fade > 0);
      },
    });
    const onScroll = () => step.request();

    step.runInitial();
    scrollEl.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      scrollEl.removeEventListener("scroll", onScroll);
      step.destroy();
    };
  }, [scrollEl, screens, fadeRef]);

  return show;
}
