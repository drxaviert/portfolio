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
 * The Force listening toggle in the dev tuning panel and the dev-only
 * ?listen=1 override both drive the same shared force store. The URL seeds it
 * once; after that the panel's checkbox is the only writer, so it can turn the
 * state back off without the URL fighting it.
 */
export function ListeningSync() {
  const { status } = usePlayerStatus();
  const forced = useListeningForced();
  const previous = useRef(false);
  const rampTimer = useRef<number | null>(null);

  useEffect(() => {
    if (process.env.NODE_ENV === "production") return;

    if (new URLSearchParams(window.location.search).get("listen") === "1") {
      setListeningForced(true);
    }
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    const listening = status === "playing" || forced;

    if (listening !== previous.current) {
      const reduced = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;

      // A flip mid-ramp restarts the window for the new direction.
      if (rampTimer.current !== null) window.clearTimeout(rampTimer.current);
      root.dataset.listeningRamp = listening ? "in" : "out";
      rampTimer.current = window.setTimeout(() => {
        rampTimer.current = null;
        delete root.dataset.listeningRamp;
      }, listeningRampMs(listening, reduced));
      previous.current = listening;
    }

    if (listening) root.dataset.listening = "true";
    else delete root.dataset.listening;
  }, [status, forced]);

  useEffect(() => {
    const root = document.documentElement;

    return () => {
      if (rampTimer.current !== null) window.clearTimeout(rampTimer.current);
      rampTimer.current = null;
      previous.current = false;
      delete root.dataset.listening;
      delete root.dataset.listeningRamp;
    };
  }, []);

  return null;

}
