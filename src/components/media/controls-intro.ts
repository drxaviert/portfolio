import { useEffect } from "react";
import type { RefObject } from "react";

/** How long the bar stays up on its own once a clip is first seen playing. */
export const CONTROLS_INTRO_MS = 3000;

/** How often to look again while something is still moving over the clip. */
const SETTLE_POLL_MS = 100;

/** The share of the bar that has to be on screen to count as seen. */
const SEEN_RATIO = 0.9;

/**
 * Nothing between the bar and the reader: any drawer around it has landed, it
 * is not hidden (the lightbox holds its picture back while it decodes), and no
 * ancestor is still animating (drawer content entrance, view swap, lightbox
 * flight). Looping and scroll-driven animations never end, so they don't count.
 */
function settled(bar: HTMLElement): boolean {
  const layer = bar.closest<HTMLElement>(".wd-expand-layer");
  if (layer && layer.dataset.phase !== "open") return false;
  if (bar.checkVisibility?.({ visibilityProperty: true }) === false) {
    return false;
  }

  for (let node = bar.parentElement; node; node = node.parentElement) {
    for (const animation of node.getAnimations?.() ?? []) {
      if (animation.playState !== "running") continue;
      const end = animation.effect?.getComputedTiming().endTime;
      if (typeof end === "number" && Number.isFinite(end)) return false;
    }
  }

  return true;
}

/**
 * Shows the transport once, without hover, so the reader learns it is there
 * (and that the clip can be unmuted). It sets `data-intro` on the bar for
 * `CONTROLS_INTRO_MS`; the stylesheet does the rest, so hover, focus and
 * scrubbing keep their own rules throughout and after.
 *
 * The clock starts when the clip is playing, the bar is on screen and nothing
 * is still moving. Leaving the screen (or hiding the tab) before it runs out
 * does not count: the intro starts over on return. Once it has run out it
 * does not come back until the clip is opened again, which is a remount or the
 * drawer around it closing.
 */
export function useControlsIntro(
  videoRef: RefObject<HTMLVideoElement | null>,
  barRef: RefObject<HTMLElement | null>,
) {
  useEffect(() => {
    const video = videoRef.current;
    const bar = barRef.current;
    if (!video || !bar) return;

    let onScreen = false;
    let done = false;
    let running = 0;
    let poll = 0;

    const stop = () => {
      window.clearTimeout(running);
      window.clearTimeout(poll);
      running = 0;
      poll = 0;
      bar.removeAttribute("data-intro");
    };

    const check = () => {
      window.clearTimeout(poll);
      poll = 0;
      if (done) return;
      if (!onScreen || document.hidden) {
        stop();
        return;
      }
      // Once up, a pause does not cut it short.
      if (running) return;
      // Not playing yet: the `playing` event calls back. A clip that never
      // loads never gets here.
      if (video.paused) return;
      if (video.readyState < 3 || !settled(bar)) {
        poll = window.setTimeout(check, SETTLE_POLL_MS);
        return;
      }
      bar.setAttribute("data-intro", "true");
      running = window.setTimeout(() => {
        running = 0;
        done = true;
        bar.removeAttribute("data-intro");
      }, CONTROLS_INTRO_MS);
    };

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[entries.length - 1];
        onScreen =
          entry.isIntersecting && entry.intersectionRatio >= SEEN_RATIO;
        check();
      },
      { threshold: SEEN_RATIO },
    );
    observer.observe(bar);

    // A closing drawer ends this viewing; a re-open (even one that interrupts
    // the close, with no remount) is a new one.
    const layer = bar.closest<HTMLElement>(".wd-expand-layer");
    const phases = layer
      ? new MutationObserver(() => {
          const phase = layer.dataset.phase;
          if (phase === "closing" || phase === "closed") {
            stop();
            done = false;
          } else {
            check();
          }
        })
      : null;
    if (layer) {
      phases?.observe(layer, {
        attributes: true,
        attributeFilter: ["data-phase"],
      });
    }

    video.addEventListener("playing", check);
    document.addEventListener("visibilitychange", check);

    return () => {
      stop();
      observer.disconnect();
      phases?.disconnect();
      video.removeEventListener("playing", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [videoRef, barRef]);
}
