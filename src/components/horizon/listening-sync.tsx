"use client";

import { useEffect, useRef } from "react";
import { usePlayerStatus } from "@/components/player/player-hooks";
import { HORIZON_HOME_LISTENING } from "./horizon-preset";
import { setListeningForced, useListeningForced } from "./listening-tuning";

/** Slack past the CSS duration so the transition finishes before it is unset. */
const RAMP_SLACK_MS = 100;

/**
 * How long `data-listening-ramp` stays on <html> after a flip. Only while it
 * is set do the edge-blur bands transition their viewport-derived lengths;
 * outside a ramp they track the viewport directly, so a live window drag never
 * starts a 1.2s/3.5s catch-up.
 */
export function listeningRampMs(listening: boolean, reduced: boolean): number {
  const seconds = reduced
    ? HORIZON_HOME_LISTENING.reducedDuration
    : listening
      ? HORIZON_HOME_LISTENING.inDuration
      : HORIZON_HOME_LISTENING.outDuration;

  return seconds * 1000 + RAMP_SLACK_MS;
}

/** The fades the listening flip drives (sky layers and the CSS fallback glow). */
const LISTEN_FADE_SELECTOR = ".cosmic-sky, .horizon-listen-layer";

/**
 * The CSS fades of the listening look that are mid-flight right now. A CSS
 * transition runs on the compositor clock, so the cover (data-overlay-open)
 * cannot hold it the way it holds the shader's and the sky's loops.
 */
function listenFades(): CSSTransition[] {
  if (
    typeof CSSTransition === "undefined" ||
    typeof document.getAnimations !== "function"
  ) {
    return [];
  }

  return document
    .getAnimations()
    .filter((animation): animation is CSSTransition => {
      if (!(animation instanceof CSSTransition)) return false;

      const target = (animation.effect as KeyframeEffect | null)?.target;

      return target instanceof Element && target.matches(LISTEN_FADE_SELECTOR);
    });
}

/**
 * Mirrors the player state onto the document so both horizon renderers can see
 * it: :root[data-listening="true"] drives the CSS fallback's crossfade, and the
 * shader observes the same attribute and runs its own ramp on the rAF clock.
 *
 * Each flip also sets :root[data-listening-ramp="in"|"out"] for the length of
 * the ramp (see listeningRampMs), which scopes the edge-blur transition.
 *
 * The attribute lives on <html>, not on the horizon, so it survives the route
 * tree changes inside (site) and is available before either layer reads it. It
 * is removed on unmount; a remount while music is still playing sets it again
 * and the shader swells in from wherever it is.
 *
 * While a drawer covers the page the attribute is held back (see apply below)
 * and written when the cover lifts, so the background plays its normal
 * transition on the page the user returns to instead of snapping.
 *
 * The Force listening toggle in the dev tuning panel and the dev-only
 * ?listen=1 override both drive the same shared force store. The URL seeds it
 * once; after that the panel's checkbox is the only writer, so it can turn the
 * state back off without the URL fighting it.
 */
export function ListeningSync() {
  const { status } = usePlayerStatus();
  const forced = useListeningForced();
  const desired = useRef(false);
  /** What <html> shows now; null until the first apply. */
  const applied = useRef<boolean | null>(null);
  const rampTimer = useRef<number | null>(null);
  const apply = useRef<() => void>(() => {});

  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;

    if (new URLSearchParams(window.location.search).get("listen") === "1") {
      setListeningForced(true);
    }
  }, []);

  useEffect(() => {
    const root = document.documentElement;

    /*
     * The one rule for ambient state changes made while a drawer covers the
     * page: the attribute is not written until the cover lifts. Every layer
     * (shader ramp, sky fade, CSS fallback, card glow) keys off this attribute,
     * so none of them sees a state change it cannot draw; on release the flip
     * lands on a visible page and each plays its normal transition from the
     * look the drawer opened over. A toggle pair made under the cover nets to
     * no change and plays nothing. The first apply is never deferred: there is
     * no earlier look to hold.
     */
    let rampEnd = 0;
    let rampLeft: number | null = null;

    const startRampWindow = (ms: number) => {
      if (rampTimer.current !== null) window.clearTimeout(rampTimer.current);
      rampEnd = performance.now() + ms;
      rampTimer.current = window.setTimeout(() => {
        rampTimer.current = null;
        delete root.dataset.listeningRamp;
      }, ms);
    };

    apply.current = () => {
      const listening = desired.current;

      if (applied.current !== null && root.dataset.overlayOpen === "true") {
        return;
      }

      if (listening !== (applied.current ?? false)) {
        const reduced = window.matchMedia(
          "(prefers-reduced-motion: reduce)",
        ).matches;

        // A flip mid-ramp restarts the window for the new direction.
        if (rampTimer.current !== null) window.clearTimeout(rampTimer.current);
        root.dataset.listeningRamp = listening ? "in" : "out";
        startRampWindow(listeningRampMs(listening, reduced));
      }

      applied.current = listening;

      if (listening) root.dataset.listening = "true";
      else delete root.dataset.listening;
    };

    /*
     * Cover lifts: resume any fade the cover caught mid-flight (toggle, then
     * open the drawer at once), then land the deferred state. Cover starts:
     * freeze those fades where they are, so the CSS layers hold the same look
     * the shader's ramp holds.
     */
    let wasCovered = root.dataset.overlayOpen === "true";
    let frozen: CSSTransition[] = [];
    const observer = new MutationObserver(() => {
      const nowCovered = root.dataset.overlayOpen === "true";

      if (nowCovered === wasCovered) return;
      wasCovered = nowCovered;

      if (nowCovered) {
        // A listening fade only exists inside a ramp window (a music toggle in
        // the last second or two). `document.getAnimations()` flushes style
        // for the whole page, so outside a ramp it is skipped: it was ~150ms
        // at 4x CPU on the first frame of every drawer open.
        frozen = rampTimer.current !== null ? listenFades() : [];
        for (const fade of frozen) fade.pause();

        // The edge-blur ramp window is part of the same ramp: it stops with
        // the cover and runs out its remainder after.
        if (rampTimer.current !== null) {
          window.clearTimeout(rampTimer.current);
          rampTimer.current = null;
          rampLeft = Math.max(0, rampEnd - performance.now());
        }

        return;
      }

      if (rampLeft !== null) {
        startRampWindow(rampLeft);
        rampLeft = null;
      }

      for (const fade of frozen) {
        if (fade.playState === "paused") fade.play();
      }
      frozen = [];
      apply.current();
    });

    observer.observe(root, {
      attributes: true,
      attributeFilter: ["data-overlay-open"],
    });

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    desired.current = status === "playing" || forced;
    apply.current();
  }, [status, forced]);

  useEffect(() => {
    const root = document.documentElement;

    return () => {
      if (rampTimer.current !== null) window.clearTimeout(rampTimer.current);
      rampTimer.current = null;
      applied.current = null;
      delete root.dataset.listening;
      delete root.dataset.listeningRamp;
    };
  }, []);

  return null;
}
