import { mq } from "@/lib/breakpoints";

/**
 * The one definition of "ambient rendering is held by a drawer" (pf-3x9.126).
 *
 * The Work drawer sets `html[data-overlay-open]` while it rests landed over the
 * page (drawer-shell.tsx). What that means for the ambient layers (horizon
 * shader, cosmic sky, CSS loops, faux-ui scenes) depends on the viewport:
 *
 *  - Wide (>= 768): a strip of the page stays visible around the panel, so the
 *    layers keep running, throttled to `AMBIENT_COVERED_FRAME_MS`. Music mode
 *    (and every other state change) plays live in the strip.
 *  - Narrow (< 768): the panel is the whole viewport, so rendering is held.
 *    State is NOT held: a state change made meanwhile jumps straight to its
 *    end (no ramp), so closing shows the current state with no catch-up.
 *
 * Layers call `isAmbientHeld()` / `ambientFrameMs()` and subscribe with
 * `subscribeAmbientHold`; none reads `data-overlay-open` or the media query
 * itself. State writers (ListeningSync) never consult this: they always write
 * immediately.
 */
export const AMBIENT_NARROW_QUERY = mq.belowMd;

/**
 * Frame interval of a layer that keeps running behind an open drawer (15fps).
 * Only a strip around the panel shows, under the scrim, and the loops are slow
 * drifts, so 15fps reads the same; the 30fps it started at cost ~750ms of main
 * thread per second at 4x CPU with music on (pf-3x9.126).
 */
export const AMBIENT_COVERED_FRAME_MS = 1000 / 15;

export function isOverlayOpen(): boolean {
  return document.documentElement.dataset.overlayOpen === "true";
}

/** True when a drawer covers the whole viewport: draw nothing animated. */
export function isAmbientHeld(): boolean {
  return isOverlayOpen() && window.matchMedia(AMBIENT_NARROW_QUERY).matches;
}

/** Minimum ms between frames right now; 0 means the layer's own pace. */
export function ambientFrameMs(): number {
  return isOverlayOpen() && !isAmbientHeld() ? AMBIENT_COVERED_FRAME_MS : 0;
}

/**
 * Calls back when the hold may have changed: the drawer flag flipped, or the
 * viewport crossed 768 while it was open. Returns the unsubscribe.
 */
export function subscribeAmbientHold(listener: () => void): () => void {
  const observer = new MutationObserver(listener);
  const query = window.matchMedia(AMBIENT_NARROW_QUERY);

  observer.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["data-overlay-open"],
  });
  query.addEventListener("change", listener);

  return () => {
    observer.disconnect();
    query.removeEventListener("change", listener);
  };
}
