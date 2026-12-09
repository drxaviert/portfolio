import { animate } from "motion/react";
import { moveNav } from "@/components/nav/nav-flight";
import type { NavFlightTiming } from "@/components/nav/nav-flight";
import {
  CLOSE_SCALE,
  flipFrom,
  landWithin,
  visibleCentre,
} from "./morph";
import type { Box } from "./morph";
import { slideDrawer } from "./slide-flight";
import { DRAWER_CLOSE_EASE, DRAWER_CLOSE_S } from "./carousel-step";

/**
 * The one close choreography. Every way out of the drawer (the button, Esc, the
 * backdrop, a home link, the Work capsule, a close during the open, the Back
 * ghost) runs this same procedure, so a fix or a retune lands on all of them
 * and a future close path gets the behaviour by calling it.
 *
 * The model: the panel IS the card it is flying to. Nothing is sequenced that
 * can overlap, and nothing cuts.
 *
 *   t=0           content leaves (`wd-view-out`, CONTENT_MS, accelerate) with
 *                 panel, scrim and nav still. SKIPPED when the drawer is still
 *                 opening: there is no rest pose to hold, so the flight reverses
 *                 from the current pose at once and the content leaves with it.
 *   t=LEAD_MS     flight starts: the panel FLIPs to the origin, the scrim fades
 *                 from where it is (not from 1), the nav flies home on the same
 *                 timing, the card it lands on holds its face. Content is still
 *                 finishing its exit (overlap).
 *   t=FLIGHT-DISSOLVE_MS
 *                 the panel dissolves (opacity 1 -> 0, ease-out)
 *                 while the card's face dissolves in (0 -> 1, no translate or
 *                 blur - it is under a still-visible panel) on the same clock.
 *                 This replaces the one-frame opacity cut and the face's own
 *                 blur-in, so the landing is one continuous change.
 *   t=landing     route leaves, phase settles closed.
 *
 * Reduced motion: no sequencing, no flight - the panel's own 120ms fade and the
 * nav's 120ms fade, as before.
 *
 * The slide variant (pf-3x9.106, dev only) keeps this procedure and swaps the
 * flight: the open's timeline played backwards from where the drawer is
 * (slide-flight.ts), the content leaving as it starts, no landing card.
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
  /** The landing cross-dissolve, over the last 110ms of the flight (the panel is within ~9% of the card). */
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
  /**
   * The slide variant: where on its timeline the drawer is when the close
   * starts. null is the shipped scale close (and reduced motion).
   */
  slideFrom: number | null;
};

/**
 * What a close does, decided once from the state it starts in. `opening` is a
 * close that interrupts the open: the panel is mid-flight, not at rest.
 */
export function planClose(input: {
  reduce: boolean;
  hasLayer: boolean;
  opening: boolean;
  /** Set when the slide variant is on (see `ClosePlan.slideFrom`). */
  slideFrom?: number | null;
}): ClosePlan {
  const sequenced = !input.reduce && input.hasLayer;
  const slideFrom = input.reduce ? null : (input.slideFrom ?? null);

  return {
    reduce: input.reduce,
    sequenced,
    // The slide starts slowly (the open's curve backwards), so a lead before
    // it is dead time: the content leaves over the first frames of the slide.
    leadMs: input.opening || slideFrom !== null ? 0 : CLOSE.leadMs,
    dissolveMs: input.reduce || slideFrom !== null ? 0 : CLOSE.dissolveMs,
    slideFrom,
  };
}

/** How long a copy may stay on screen when the frame loop stalls. */
export function closeCapMs(plan: ClosePlan): number {
  return (
    (plan.slideFrom ?? CLOSE.flight.duration * 1000) +
    CLOSE.slackMs +
    (plan.sequenced && plan.leadMs > 0 ? CLOSE.contentCapMs : 0)
  );
}

/** The flight's duration, or the reduced-motion fade's: how long to wait on it. */
export function closeSeconds(plan: ClosePlan): number {
  if (plan.reduce) return CLOSE.fadeS;

  return plan.slideFrom === null
    ? CLOSE.flight.duration
    : plan.slideFrom / 1000;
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

/* --------------------------- the landing card --------------------------- */

/**
 * The homepage card a close flies to keeps its face (poster, title) at 0
 * while the panel covers it - it is covered from the first flight frame, so
 * nothing is seen to go. `data-wd-land="dissolve"` is one CSS animation (`wd-card-dissolve`, opacity only)
 *     that waits out `--wd-dissolve-delay` at 0 and runs `--wd-dissolve-dur`,
 *     on the same frame the panel's own dissolve starts, so the two share a
 *     clock and the face is never blurred in a second time after landing.
 * Only one card is ever held.
 */
let landing: HTMLElement | null = null;
const LAND_CAP_MS = 600;

// A hold never outlives the longest close by much: whatever ends the close
// without reaching its landing (an unmount, a stopped frame loop) brings the
// card back rather than leaving it invisible.
const HOLD_CAP_MS = 1500;
let holdTimer = 0;

export function dropLanding() {
  window.clearTimeout(holdTimer);
  if (!landing) return;

  clearLanding(landing);
  landing = null;
}

function clearLanding(card: HTMLElement) {
  delete card.dataset.wdLand;
  card.style.removeProperty("--wd-dissolve-delay");
  card.style.removeProperty("--wd-dissolve-dur");
}

/** Starts the face's dissolve on the flight's clock; clears itself when done. */
function dissolveLanding(card: HTMLElement | null, plan: ClosePlan) {
  dropLanding();
  if (!card || !card.isConnected) return;

  const delayMs = CLOSE.flight.duration * 1000 - plan.dissolveMs;

  card.dataset.wdLand = "dissolve";
  card.style.setProperty("--wd-dissolve-delay", `${delayMs}ms`);
  card.style.setProperty("--wd-dissolve-dur", `${plan.dissolveMs}ms`);
  landing = card;
  holdTimer = window.setTimeout(dropLanding, HOLD_CAP_MS);
}

/** The panel is gone: let the dissolve finish and clear itself. */
export function revealLanding() {
  const card = landing;
  if (!card) return;

  window.clearTimeout(holdTimer);
  landing = null;

  const clear = () => {
    window.clearTimeout(timer);
    card.removeEventListener("animationend", onEnd);
    if (card.dataset.wdLand === "dissolve") clearLanding(card);
  };
  const onEnd = (event: AnimationEvent) => {
    if (event.animationName === "wd-card-dissolve") clear();
  };
  const timer = window.setTimeout(clear, LAND_CAP_MS);

  card.addEventListener("animationend", onEnd);
}

/* ------------------------------- the flight ------------------------------ */

export type Morph = Pick<
  ReturnType<typeof animate>,
  "stop" | "complete" | "finished"
>;

/**
 * The slide's scrim keeps the close's own fade and plays it at the end, the
 * mirror of the open, where it comes in first. A close shorter than the fade
 * (it interrupted the open early) fades over what time it has.
 */
function timeScrim(layer: HTMLElement | null, totalMs: number): void {
  if (!layer) return;

  const fadeMs = Math.min(CLOSE.flight.duration * 1000, totalMs);

  layer.dataset.motion = "slide";
  layer.style.setProperty("--wd-scrim-dur", `${fadeMs}ms`);
  layer.style.setProperty("--wd-scrim-delay", `${totalMs - fadeMs}ms`);
}

export type CloseFlight = {
  /** The panel's own motion; the caller owns stopping it. */
  flight: Morph;
  /** The panel's landing dissolve, when the plan has one. */
  dissolve: ReturnType<typeof animate> | null;
  /** Resolves when the nav has landed, or at the flight's own duration. */
  nav: Promise<void>;
  /** The longest the flight may take: its duration, or the reduced fade. */
  seconds: number;
};

/**
 * Stage 2: the flight. Called at the moment it starts, with the origin box
 * measured now. The panel (or the Back ghost's copy), the nav and the landing
 * card all start here, so they share one clock whichever path closed.
 */
export function startFlight(args: {
  panel: HTMLElement;
  plan: ClosePlan;
  /** Where the panel is going; null when nothing is on screen to land on. */
  box: Box | null;
  /** The panel's untransformed layout box. */
  layout: Box;
  /** The card the flight lands on, when it lands on a card (not the capsule). */
  landingCard: HTMLElement | null;
}): CloseFlight {
  const { panel, plan, box, layout, landingCard } = args;
  const seconds = closeSeconds(plan);

  if (plan.slideFrom !== null) {
    timeScrim(
      panel.closest<HTMLElement>(".wd-expand-layer"),
      plan.slideFrom,
    );
    const flight = slideDrawer(panel, "closed", plan.slideFrom);

    // The nav is part of the slide itself, and the card underneath never left,
    // so there is nothing to dissolve or hand over.
    return {
      flight,
      dissolve: null,
      nav: landWithin(flight.finished, seconds),
      seconds,
    };
  }

  // The nav returns on the same timing as the panel. Both waits are capped at
  // that timing so a stopped frame loop cannot strand the drawer over a blank
  // page: the route change is the promise that matters.
  const nav = landWithin(
    plan.reduce
      ? moveNav("home", "fade")
      : moveNav("home", "flip", CLOSE.flight),
    seconds,
  );

  if (plan.reduce) {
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

  if (!box) {
    // Nothing to land on: the flight still runs, shrinking in place about the
    // centre of what is actually on screen.
    panel.style.transformOrigin = visibleCentre(panel.getBoundingClientRect(), {
      width: window.innerWidth,
      height: window.innerHeight,
    });

    return {
      flight: animate(
        panel,
        { opacity: 0, scale: CLOSE_SCALE },
        CLOSE.flight,
      ),
      dissolve: null,
      nav,
      seconds,
    };
  }

  // The card under the flight holds its face at 0 until the dissolve.
  dissolveLanding(landingCard, plan);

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

  return { flight, dissolve, nav, seconds };
}
