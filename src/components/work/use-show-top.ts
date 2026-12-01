"use client";

import { useEffect, useState, type RefObject } from "react";

/**
 * "↑ Top" fades with the scroll instead of popping on at a cut-off: its opacity
 * runs 0 -> 1 over the second half of the threshold (from half of it to all of
 * it), and back as the reader scrolls up. The threshold is the container's own
 * height times `screens`, so it reads the same at every viewport without a
 * fixed pixel value. The index panels pass 0.5, because a short list on a tall
 * window can never scroll a whole screen (the /work list at 2560x1440 tops out
 * at 1027px against a 1408px panel).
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

    let frame = 0;

    const update = () => {
      frame = 0;
      const threshold = scrollEl.clientHeight * screens;
      const start = threshold / 2;
      const fade = Math.min(
        1,
        Math.max(0, (scrollEl.scrollTop - start) / (threshold - start)),
      );

      fadeRef?.current?.style.setProperty("--top-fade", String(fade));
      setShow(fade > 0);
    };

    const onScroll = () => {
      if (frame) return;
      frame = requestAnimationFrame(update);
    };

    update();
    scrollEl.addEventListener("scroll", onScroll, { passive: true });

    return () => {
      scrollEl.removeEventListener("scroll", onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [scrollEl, screens, fadeRef]);

  return show;
}
