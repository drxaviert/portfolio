import { useLayoutEffect } from "react";
import type { RefObject } from "react";

/** How long the bar stays up once the reader has a settled, playing clip. */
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
 * Hides the transport after its opening showing, which is there so the reader
 * learns the bar exists (and that the clip can be unmuted).
 *
 * The bar is rendered with `data-intro`, so it is part of the clip from the
 * first frame and rides whatever entrance the clip makes: nothing gates it
 * appearing. Only the countdown to hide it waits, for the clip to be playing,
 * the bar on screen and nothing still moving, so the reader gets the full
 * `CONTROLS_INTRO_MS` of a clip at rest. The stylesheet treats the attribute
 * as one more reveal rule, so hover, focus and scrubbing keep their own.
 *
 * Leaving the screen (or hiding the tab) before the countdown ends does not
 * count: it starts over on return. Once it has run out the bar does not come
 * back until the clip is opened again, which is a remount or the drawer around
 * it closing.
 */
export function useControlsIntro(
  videoRef: RefObject<HTMLVideoElement | null>,
  barRef: RefObject<HTMLElement | null>,
) {
  // A layout effect: a drawer the router kept hidden comes back with the bar
  // already up on its first painted frame.
  useLayoutEffect(() => {
    const video = videoRef.current;
    const bar = barRef.current;
    if (!video || !bar) return;

    let onScreen = false;
    let done = false;
    let countdown = 0;
    let poll = 0;

    const cancel = () => {
      window.clearTimeout(countdown);
      window.clearTimeout(poll);
      countdown = 0;
      poll = 0;
    };

    const arm = () => {
      cancel();
      done = false;
      bar.setAttribute("data-intro", "true");
    };

    const check = () => {
      window.clearTimeout(poll);
      poll = 0;
      if (done) return;
      if (!onScreen || document.hidden) {
        cancel();
        return;
      }
      // Once counting, a pause does not stop it.
      if (countdown) return;
      // Not playing yet: the `playing` event calls back. A clip that never
      // loads keeps its bar.
      if (video.paused) return;
      if (video.readyState < 3 || !settled(bar)) {
        poll = window.setTimeout(check, SETTLE_POLL_MS);
        return;
      }
      countdown = window.setTimeout(() => {
        countdown = 0;
        done = true;
        bar.removeAttribute("data-intro");
      }, CONTROLS_INTRO_MS);
    };

    arm();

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

    // A closing drawer ends this viewing. The bar is left as it is while it
    // leaves, and is put back up once the drawer is gone or on its way in
    // again (a re-open can interrupt the close, with no remount).
    const layer = bar.closest<HTMLElement>(".wd-expand-layer");
    let ended = false;
    const phases = layer
      ? new MutationObserver(() => {
          const phase = layer.dataset.phase;
          if (phase === "closing") {
            cancel();
            ended = true;
            return;
          }
          if (ended || phase === "closed") {
            ended = phase === "closed";
            arm();
          }
          check();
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
      // The attribute stays: a view being swapped out is copied as it looks.
      cancel();
      observer.disconnect();
      phases?.disconnect();
      video.removeEventListener("playing", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, [videoRef, barRef]);
}
