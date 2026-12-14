import { animate } from "motion/react";
import { moveNav } from "@/components/nav/nav-flight";
import type { NavCarry, NavFlightTiming } from "@/components/nav/nav-flight";
import {
  CLOSE_SCALE,
  carryFrom,
  flipFrom,
  landWithin,
  visibleCentre,
} from "./morph";
import type { Box } from "./morph";
import type { Bezier } from "@/components/home/carousel/carousel-math";
import { DRAWER_CLOSE_EASE, DRAWER_CLOSE_S } from "./carousel-step";
import {
  riseStartScale,
  fadeCards,
  liveOffset,
  liveScale,
  riseFlight,
  startGrow,
} from "./rise";

/**
 * The one close choreography. Every way out of the drawer (the button, Esc, the
 * backdrop, a home link, the Work capsule, a close during the open, the Back
 * ghost) runs this same procedure, so a fix or a retune lands on all of them
 * and a future close path gets the behaviour by calling it.
 *
 * The model: the panel goes back into the nav's Work capsule it grew out of.
 * Nothing is sequenced that can overlap, and nothing cuts.
 *
 *   t=0           content leaves (`wd-view-out`, CONTENT_MS, accelerate) with
 *                 panel, scrim and nav still. SKIPPED when the drawer is still
 *                 opening: there is no rest pose to hold, so the flight reverses
 *                 from the current pose at once and the content leaves with it.
 *   t=LEAD_MS     flight starts: the panel FLIPs to the capsule, the scrim fades
 *                 from where it is (not from 1), the nav flies home on the same
 *                 timing. Content is still finishing its exit (overlap).
 *   t=FLIGHT-DISSOLVE_MS
 *                 the panel dissolves (opacity 1 -> 0, ease-out), so the
 *                 landing on the capsule is one continuous change, not a cut.
 *   t=landing     route leaves, phase settles closed.
 *
 * Reduced motion: no sequencing, no flight - the panel's own 120ms fade and the
 * nav's 120ms fade, as before.
 */
export const CLOSE = {
  /** `wd-view-out`, `--duration-short-4`. */
  contentMs: 160,
  /** The panel, scrim and nav flight: Stripe's 300ms `ease`. */
  flight: {
    duration: DRAWER_CLOSE_S,
    ease: DRAWER_CLOSE_EASE,
  } as NavFlightTiming,
  /** Reduced motion's fade, for the panel and the nav. */
  fadeS: 0.12,
  /** How long past the nominal flight a stalled frame loop may hold a copy. */
  slackMs: 260,
  /** The content phase's own cap: its exit plus slack. */
  contentCapMs: 160 + 300,
  /** Content-exit time before the flight starts: it overlaps the exit's last 60ms. */
  leadMs: 100,
  /** The panel's landing dissolve, over the last 110ms of the flight. */
  dissolveMs: 110,
} as const;

export type ClosePlan = {
  reduce: boolean;
  /** Whether the content exits as its own stage before the flight. */
  sequenced: boolean;
  /** Content-exit time before the flight starts. 0: flight starts at once. */
  leadMs: number;
  /** Length of the landing dissolve; 0 in reduced motion. */
  dissolveMs: number;
};

/**
 * What a close does, decided once from the state it starts in. `opening` is a
 * close that interrupts the open: the panel is mid-flight, not at rest.
 */
export function planClose(input: {
  reduce: boolean;
  hasLayer: boolean;
  opening: boolean;
}): ClosePlan {
  const sequenced = !input.reduce && input.hasLayer;

  return {
    reduce: input.reduce,
    sequenced,
    leadMs: input.opening ? 0 : CLOSE.leadMs,
    dissolveMs: input.reduce ? 0 : CLOSE.dissolveMs,
  };
}

/** How long a copy may stay on screen when the frame loop stalls. */
export function closeCapMs(plan: ClosePlan): number {
  return (
    CLOSE.flight.duration * 1000 +
    CLOSE.slackMs +
    (plan.sequenced && plan.leadMs > 0 ? CLOSE.contentCapMs : 0)
  );
}

/** The flight's duration, or the reduced-motion fade's: how long to wait on it. */
export function closeSeconds(plan: ClosePlan): number {
  return plan.reduce ? CLOSE.fadeS : CLOSE.flight.duration;
}

/**
 * The scrim fades from where it is. A close that interrupts the open would
 * otherwise restart it from 1 (`wd-backdrop-out` has no memory of the running
 * `wd-backdrop-in`), a visible jump. Read BEFORE the phase flips to closing.
 */
export function seedScrim(from: ParentNode, to: HTMLElement): void {
  const backdrop = from.querySelector<HTMLElement>(".wd-expand-backdrop");
  if (!backdrop) return;

  const value = parseFloat(getComputedStyle(backdrop).opacity);

  if (Number.isFinite(value)) {
    to.style.setProperty("--wd-scrim-from", String(value));
  }
}

export function clearScrim(layer: HTMLElement | null | undefined): void {
  layer?.style.removeProperty("--wd-scrim-from");
}

/**
 * Stage 1: the content leaves on the layer's `data-exit`, then the flight is
 * released (`data-exit="flight"`, which keeps the content at 0 for the flight
 * and starts the scrim). Resolves false when `isCurrent` says another
 * transition took over meanwhile.
 *
 * The wait is `plan.leadMs`. A lead equal to the exit waits for the
 * keyframes' own end; a shorter lead is a timer on the same clock, which
 * leaves the exit running underneath the flight's first frames.
 */
export async function stageContent(
  layer: HTMLElement,
  plan: ClosePlan,
  isCurrent: () => boolean = () => true,
): Promise<boolean> {
  if (plan.sequenced && plan.leadMs > 0) {
    await playContentExit(layer, plan.leadMs);
    if (!isCurrent()) return false;
  }

  if (plan.sequenced) layer.dataset.exit = "flight";

  return true;
}

function playContentExit(layer: HTMLElement, leadMs: number): Promise<void> {
  layer.dataset.exit = "content";

  // Reading the animations flushes style, so the exit exists to be waited on.
  // With none running (nothing to leave) the flight starts at once.
  const running = (layer.getAnimations?.({ subtree: true }) ?? []).some(
    (animation) => (animation as CSSAnimation).animationName === "wd-view-out",
  );

  // The exit keeps running underneath the flight's first frames: the wait is a
  // timer, so a stopped frame loop cannot hold the flight back.
  return new Promise<void>((resolve) => {
    if (!running) {
      resolve();
      return;
    }

    window.setTimeout(resolve, leadMs);
  });
}

/* ------------------------------- the flight ------------------------------ */

type Morph = ReturnType<typeof animate>;

export type CloseFlight = {
  /** The panel's own motion; the caller owns stopping it. */
  flight: Morph;
  /** The panel's landing dissolve, when the plan has one. */
  dissolve: Morph | null;
  /** Resolves when the nav has landed, or at the flight's own duration. */
  nav: Promise<void>;
  /** The longest the flight may take: its duration, or the reduced fade. */
  seconds: number;
};

/**
 * Stage 2: the flight. Called at the moment it starts, with the origin box
 * measured now. The panel (or the Back ghost's copy) and the nav both start
 * here, so they share one clock whichever path closed.
 */
export function startFlight(args: {
  panel: HTMLElement;
  plan: ClosePlan;
  /** Where the panel is going; null when nothing is on screen to land on. */
  box: Box | null;
  /** The panel's untransformed layout box. */
  layout: Box;
  /** The rise open's close: sink below the viewport by `y`, carrying the nav. */
  rise?: { y: number };
}): CloseFlight {
  const { panel, plan, box, layout, rise } = args;
  const seconds = closeSeconds(plan);

  // The nav returns on the same timing as the panel. Both waits are capped at
  // that timing so a stopped frame loop cannot strand the drawer over a blank
  // page: the route change is the promise that matters. With an origin to
  // land on, the nav is carried by the panel's top edge (started below, once
  // the panel's flight exists); everywhere else it flies on its own.
  const flyNav = (carry?: NavCarry) =>
    landWithin(
      plan.reduce
        ? moveNav("home", "fade")
        : moveNav("home", "flip", CLOSE.flight, carry),
      seconds,
    );

  if (plan.reduce) {
    const nav = flyNav();

    return {
      flight: animate(
        panel,
        { opacity: 0 },
        { duration: CLOSE.fadeS, ease: "easeOut" },
      ),
      dissolve: null,
      nav,
      seconds,
    };
  }

  if (rise) {
    // The mirror of the open: one primitive (rise.ts). The panel's offset is the
    // nav's clock, the grow reverses from the live scale, the cards come back.
    const timing = {
      seconds: CLOSE.flight.duration,
      ease: CLOSE.flight.ease as Bezier,
    };
    panel.style.transformOrigin = "50% 0";
    const liveY = liveOffset(panel);
    startGrow(panel, liveScale(panel), riseStartScale(panel), timing, 0, {
      from: liveY,
      to: rise.y,
    });
    void fadeCards(1, timing.seconds, timing.ease);
    const flight = riseFlight(panel, liveY, rise.y, timing);
    const nav = flyNav(carryFrom(panel, flight.finished));

    return { flight, dissolve: null, nav, seconds };
  }

  if (!box) {
    const nav = flyNav();

    // Nothing to land on: the flight still runs, shrinking in place about the
    // centre of what is actually on screen.
    panel.style.transformOrigin = visibleCentre(panel.getBoundingClientRect(), {
      width: window.innerWidth,
      height: window.innerHeight,
    });

    return {
      flight: animate(panel, { opacity: 0, scale: CLOSE_SCALE }, CLOSE.flight),
      dissolve: null,
      nav,
      seconds,
    };
  }

  // The pose maps the panel's top-left corner onto the origin's: the origin
  // must be that corner whatever state the panel was opened in.
  panel.style.transformOrigin = "left top";

  // The dissolve is created first so the flight is the panel's last animation.
  const dissolve = animate(
    panel,
    { opacity: [1, 0] },
    {
      duration: plan.dissolveMs / 1000,
      delay: CLOSE.flight.duration - plan.dissolveMs / 1000,
      ease: "easeOut",
    },
  );
  const flight = animate(panel, flipFrom(box, layout), CLOSE.flight);
  const nav = flyNav(carryFrom(panel, flight.finished));

  return { flight, dissolve, nav, seconds };
}
