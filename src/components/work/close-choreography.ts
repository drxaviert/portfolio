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
 * The model: a close mirrors the open it follows. From 768 the panel rose from
 * below the viewport, so it sinks back below it, carrying the nav (rise.ts).
 * Below 768, and on a page with no home row for the nav, it grew out of the
 * nav's Work capsule, so it goes back into it. Nothing is sequenced that can
 * overlap, and nothing cuts.
 *
 *   t=0           content leaves (`wd-view-out`, CONTENT_MS, accelerate) with
 *                 panel, scrim and nav still. SKIPPED when the drawer is still
 *                 opening: there is no rest pose to hold, so the flight reverses
 *                 from the current pose at once and the content leaves with it.
 *   t=LEAD_MS     flight starts: the panel sinks, or FLIPs to the capsule. The
 *                 scrim fades from where it is (not from 1), the nav goes home
 *                 on the same timing and, after a sink, the home cards fade
 *                 back in. Content is still finishing its exit (overlap).
 *   t=FLIGHT-DISSOLVE_MS
 *                 capsule only: the panel dissolves (opacity 1 -> 0, ease-out),
 *                 so the landing is one continuous change, not a cut. A sunk
 *                 panel is off screen and stays opaque.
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
  /** The shortest a carried-on flight may be: a few frames, never a cut. */
  minFlightS: 0.06,
  /** Reduced motion's fade, for the panel and the nav. */
  fadeS: 0.12,
  /** How long past the nominal flight a stalled frame loop may hold a copy. */
  slackMs: 260,
  /** The content phase's own cap: its exit plus slack. */
  contentCapMs: 160 + 300,
  /** Content-exit time before the flight starts: it overlaps the exit's last 60ms. */
  leadMs: 100,
  /** The landing dissolve on the capsule, over the last 110ms of the flight. */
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
  /** The flight's timing: whole, or what a close already flying has left. */
  flight: NavFlightTiming;
};

/**
 * What a close does, decided once from the state it starts in. `opening` is a
 * close that interrupts the open: the panel is mid-flight, not at rest.
 */
export function planClose(input: {
  reduce: boolean;
  hasLayer: boolean;
  opening: boolean;
  /** Carries on a close that has already run this long (ms), as Back's copy. */
  closedFor?: number;
}): ClosePlan {
  const sequenced = !input.reduce && input.hasLayer;
  const ran = input.closedFor ?? 0;
  const flown = Math.max(ran - CLOSE.leadMs, 0) / 1000;

  return {
    reduce: input.reduce,
    sequenced,
    leadMs: input.opening ? 0 : Math.max(CLOSE.leadMs - ran, 0),
    dissolveMs: input.reduce ? 0 : CLOSE.dissolveMs,
    // Mid-flight the panel is already moving: it only has to slow down.
    flight:
      flown > 0
        ? {
            duration: Math.max(CLOSE.flight.duration - flown, CLOSE.minFlightS),
            ease: [0, 0, 0.58, 1],
          }
        : CLOSE.flight,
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
  return plan.reduce ? CLOSE.fadeS : plan.flight.duration;
}

/**
 * Where each of the scrim's two fades starts, out and in. Two names, because a
 * turn-round seeds the next fade while the one it ends is still painting: with
 * one, that fade would jump for the frame before the phase flips.
 */
export type ScrimStart = "--wd-scrim-from" | "--wd-scrim-in-from";

/**
 * The scrim fades from where it is. A close that interrupts the open would
 * otherwise restart it from 1 (`wd-backdrop-out` has no memory of the running
 * `wd-backdrop-in`), a visible jump. Read BEFORE the phase flips to closing.
 */
export function seedScrim(
  from: ParentNode,
  to: HTMLElement,
  start: ScrimStart = "--wd-scrim-from",
): void {
  const backdrop = from.querySelector<HTMLElement>(".wd-expand-backdrop");
  if (!backdrop) return;

  const value = parseFloat(getComputedStyle(backdrop).opacity);

  if (Number.isFinite(value)) {
    to.style.setProperty(start, String(value));
  }
}

export function clearScrim(layer: HTMLElement | null | undefined): void {
  layer?.style.removeProperty("--wd-scrim-from");
  layer?.style.removeProperty("--wd-scrim-in-from");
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
  /** False when the nav already belongs to another flight. */
  nav?: boolean;
}): CloseFlight {
  const { panel, plan, box, layout, rise, nav: movesNav = true } = args;
  const seconds = closeSeconds(plan);

  // The nav returns on the same timing as the panel. Both waits are capped at
  // that timing so a stopped frame loop cannot strand the drawer over a blank
  // page: the route change is the promise that matters. With an origin to
  // land on, the nav is carried by the panel's top edge (started below, once
  // the panel's flight exists); everywhere else it flies on its own.
  const flyNav = (carry?: NavCarry) =>
    movesNav
      ? landWithin(
          plan.reduce
            ? moveNav("home", "fade")
            : moveNav("home", "flip", plan.flight, carry),
          seconds,
        )
      : Promise.resolve();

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
      seconds: plan.flight.duration,
      ease: plan.flight.ease as Bezier,
    };
    panel.style.transformOrigin = "50% 0";
    const liveY = liveOffset(panel);
    startGrow(panel, liveScale(panel), riseStartScale(panel), timing, {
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
      flight: animate(panel, { opacity: 0, scale: CLOSE_SCALE }, plan.flight),
      dissolve: null,
      nav,
      seconds,
    };
  }

  // The pose maps the panel's top-left corner onto the origin's: the origin
  // must be that corner whatever state the panel was opened in.
  panel.style.transformOrigin = "left top";

  // The dissolve is created first so the flight is the panel's last animation.
  const shown = parseFloat(getComputedStyle(panel).opacity);
  const dissolve = animate(
    panel,
    { opacity: [Number.isFinite(shown) ? shown : 1, 0] },
    {
      duration: Math.min(plan.dissolveMs / 1000, plan.flight.duration),
      delay: Math.max(plan.flight.duration - plan.dissolveMs / 1000, 0),
      ease: "easeOut",
    },
  );
  const flight = animate(panel, flipFrom(box, layout), plan.flight);
  const nav = flyNav(carryFrom(panel, flight.finished));

  return { flight, dissolve, nav, seconds };
}
