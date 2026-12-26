"use client";

import dynamic from "next/dynamic";
import { useLayoutEffect, useState } from "react";
import { readMs } from "@/lib/motion-tokens";

/**
 * Dev only: `/?entrance` replays the entrance at four speeds (pf-5lp.66). The
 * NODE_ENV test folds to false in a production build, so neither the import nor
 * the live beat below survives it.
 */
const DEV = process.env.NODE_ENV === "development";
const EntranceCompare =
  process.env.NODE_ENV === "development"
    ? dynamic(
        () =>
          import("@/components/dev/entrance-compare").then(
            (m) => m.EntranceCompare,
          ),
        { ssr: false },
      )
    : null;

/** The one beat every shipped entrance start and duration is built from (css --entrance-beat). */
export const BEAT_MS = 150;

/** Frame lines start 2 beats in (the horizon and veil start at 0). */
export const FRAME_LEAD_MS = 2 * BEAT_MS;

/** The first card and the nav start 4 beats in; siblings follow half a beat apart. */
export const CARD_DELAY_MS = 4 * BEAT_MS;

/** Beats between siblings (css --soft-stagger). 0 by design: the horizon and frame lines already lead, so the cards land together. 0.5 is the staggered version. */
export const STAGGER_BEATS = 0;
export const STAGGER_MS = STAGGER_BEATS * BEAT_MS;

/** Beats every layer runs (css --entrance-duration): horizon, veil, frame lines, cards, nav. */
export const DURATION_BEATS = 6;
export const DURATION_MS = DURATION_BEATS * BEAT_MS;

/** Cards, nav and the featured LCP animation run one beat longer (css --soft-card-duration). */
export const CARD_DURATION_BEATS = DURATION_BEATS + 1;
export const CARD_DURATION_MS = CARD_DURATION_BEATS * BEAT_MS;

/** The last --entrance-h step (css [data-entrance-item] 0..6). */
const LAST_ENTRANCE_STEP = 6;

/** The whole run in beats: the last card starts at 4 + 6 x STAGGER_BEATS and runs 7. */
export const TOTAL_BEATS =
  CARD_DELAY_MS / BEAT_MS +
  LAST_ENTRANCE_STEP * STAGGER_BEATS +
  CARD_DURATION_BEATS;

/**
 * How long the shipped home entrance runs, in ms: the last card starts at
 * CARD_DELAY_MS + 6 x STAGGER_MS and runs CARD_DURATION_MS (4 + 0 + 7 = 11
 * beats = 1650; 1800 with a half-beat stagger). The gate below uses this as the first check, but the
 * entrance's own animations decide when it lands.
 */
export const SHIPPED_ENTRANCE_TOTAL_MS = TOTAL_BEATS * BEAT_MS;

/** The length of the run on screen: the shipped one, or in dev the live beat's. */
function entranceTotalMs(): number {
  if (!DEV) return SHIPPED_ENTRANCE_TOTAL_MS;

  return TOTAL_BEATS * (readMs("--entrance-beat") ?? BEAT_MS);
}

/** Never leave the gate open longer than this if the animation clock stalls. */
const ENTRANCE_GATE_CEILING_MS = 10_000;

/** The shipped entrance's own animations that are still running. */
function runningEntranceAnimations(): Animation[] {
  if (typeof document.getAnimations !== "function") return [];

  return document.getAnimations().filter((animation) => {
    const name =
      "animationName" in animation
        ? (animation as CSSAnimation).animationName
        : "";

    return name.startsWith("entrance-") && animation.playState === "running";
  });
}

/** A copy already within this of the clock is in step; leave it alone. */
const JOIN_TOLERANCE_MS = 40;

/**
 * The entrance's single clock, on the document: `data-entrance-start` is the
 * `performance.now()` moment the first copy's animations began, stamped once
 * by the server markup's inline script (lib/entrance-clock-script.ts), or from
 * the first copy's own `currentTime` when React mounts one with none.
 *
 * Any copy of the markup that mounts later (a hydration retry, a client render
 * of an abandoned boundary, a remount) must not start its own run. Mid-run it
 * joins at the clock's elapsed time, so the swap is invisible; the return is
 * true when the run is already over, so the copy should render resting.
 */
export function syncEntranceClock(
  root: HTMLElement,
  animations: Animation[],
  now: number,
): boolean {
  const start = root.dataset.entranceStart;

  if (start === undefined) {
    // One with no start time yet is waiting for its first frame, not begun.
    const begun = animations.filter(({ startTime }) => startTime !== null);

    if (begun.length > 0) {
      const lead = Math.max(
        ...begun.map((animation) => Number(animation.currentTime ?? 0)),
      );
      root.dataset.entranceStart = String(now - lead);
    }
    return false;
  }

  const begun = Number(start);
  const elapsed = now - begun;

  if (!(elapsed >= 0)) return false;
  if (elapsed >= entranceTotalMs()) return true;

  // Setting `startTime` (not `currentTime`) pins the animation to the document
  // timeline, so frames lost to a busy main thread are not lost to the join.
  // The debug time warp translates this accessor between its virtual clock
  // and the timeline, so the same value is right at any speed.
  for (const animation of animations) {
    const own = animation.startTime;

    if (own === null || Number(own) > begun + JOIN_TOLERANCE_MS) {
      animation.startTime = begun;
    }
  }

  return false;
}

/** The gate of the run on screen. */
let stopGate: (() => void) | null = null;

/**
 * Keeps one run to its end: elements that mount on the way join its clock, and
 * once its last animation is done the document is marked as played. One gate at
 * a time; starting another drops the last. Returns its cancel function.
 */
export function runEntranceGate(root: HTMLElement): () => void {
  stopGate?.();

  let cancelled = false;
  const stop = () => {
    cancelled = true;
    joinLate.disconnect();
    window.clearTimeout(timer);
    window.clearTimeout(ceiling);
  };
  const mark = () => {
    if (!cancelled) root.dataset.entrancePlayed = "true";
    stop();
  };

  /*
   * A hydration recovery can replace <main> and start the entrance again
   * after this effect mounted (the deployed build regenerates the tree when
   * React recovers from a mismatch). A clock fixed to the first mount would
   * land in the middle of the new run and cancel its delayed cards before
   * they move. Wait for the entrance's own animations instead; a replaced
   * tree starts a fresh batch, and the loop re-checks until none are left.
   */
  const settle = async () => {
    const running = runningEntranceAnimations();

    if (running.length > 0) {
      await Promise.all(
        running.map((animation) => animation.finished.catch(() => undefined)),
      );
    }

    if (cancelled) return;

    if (runningEntranceAnimations().length === 0) mark();
    else void settle();
  };

  /*
   * A late copy of any entrance element (the feature cards swap their
   * server poster face for the client one after hydration, which replaces
   * the featured card's media frame mid-run) starts its own animations at
   * its mount, not at the clock. Its delayed hold would then outlast the
   * card's fade and the media would pop in over an already-opaque card.
   * Every addition during the run joins the clock, whatever element it is.
   */
  const joinLate = new MutationObserver(() => {
    const over = syncEntranceClock(
      root,
      runningEntranceAnimations(),
      performance.now(),
    );
    if (over) mark();
  });
  joinLate.observe(document.body, { childList: true, subtree: true });

  const timer = window.setTimeout(() => void settle(), entranceTotalMs());
  const ceiling = window.setTimeout(mark, ENTRANCE_GATE_CEILING_MS);

  stopGate = stop;

  return stop;
}

type Mount = {
  /** The server's markup for this page was already in the document. */
  serverRendered: boolean;
  /** Home has been on screen before in this document. */
  shownBefore: boolean;
};

/**
 * The one-play-per-document gate for the shipped entrance.
 *
 * The entrance itself is CSS: the server markup and the stylesheet start it at
 * first paint. This component only *ends* it as a replayable animation — once
 * the sequence has settled it marks the document, and the stylesheet cancels
 * the animations for `[data-entrance-played]`.
 *
 * A client-side arrival at `/` has no home to come back to: there is no home
 * markup in the document when React first renders this, so playing the welcome
 * would leave the page blank for its 1.65s. That arrival renders resting — the
 * same page a return from a study shows — while a first load still plays, since
 * its markup is already in the document (`[data-entrance-shipped]`) when the
 * first render runs, even when Next streams the page in after the shell.
 * Leaving `/` mid-sequence still replays on return: home had been shown, and
 * the sequence was never seen.
 */
export function HomeEntrancePlayed() {
  // Read once, on the first render: a client-side arrival has no markup yet, a
  // first load has the server's.
  const [mount] = useState<Mount>(() => ({
    serverRendered:
      typeof document !== "undefined" &&
      document.querySelector("[data-entrance-shipped]") !== null,
    shownBefore:
      typeof document !== "undefined" &&
      document.documentElement.dataset.homeShown !== undefined,
  }));

  useLayoutEffect(() => {
    const root = document.documentElement;

    root.dataset.homeShown = "";

    if (root.dataset.entrancePlayed === "true") return;

    const runOver = syncEntranceClock(
      root,
      runningEntranceAnimations(),
      performance.now(),
    );

    if (runOver && mount.serverRendered) {
      // A copy that React mounts after the run has already finished (a slow
      // device retries hydration late) renders resting, like the first one did.
      root.dataset.entrancePlayed = "true";
      return;
    }

    if (!mount.serverRendered && !mount.shownBefore) {
      // Client-side arrival: cancel the animation before its first paint.
      root.dataset.entrancePlayed = "true";
      return;
    }

    return runEntranceGate(root);
  }, [mount]);

  return EntranceCompare ? <EntranceCompare /> : null;
}
