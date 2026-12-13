import { animate, releaseElement } from "motion/react";
import { moveNav } from "@/components/nav/nav-flight";
import type { NavFlightTiming } from "@/components/nav/nav-flight";
import { CAROUSEL_EASE, CAROUSEL_OPEN_S } from "./carousel-step";

/**
 * The camera-pan primitive (pf-3x9.119, prototype).
 *
 * Opening the drawer is one camera move: the homepage and the nav slide up by
 * the nav's own travel (home row to the drawer's row) while the drawer panel
 * rises into place on the same clock. Closing is the same move reversed. The
 * pan distance is never a number here: it is measured live from where the nav
 * dock paints in each state, so a resize or a different --fit needs no case.
 *
 * Every part runs through `panFlight`: three targets (home content, nav, panel),
 * one timing, one measured distance. A reversal reads each target's live
 * translate and continues from there.
 */

export type PanVariant = "capsule" | "below" | "grow";

export const PAN_VARIANTS: readonly PanVariant[] = ["capsule", "below", "grow"];
const STORAGE_KEY = "work-pan";

/** One timing for the whole pan, open and close. */
export const PAN_TIMING: NavFlightTiming = {
  duration: CAROUSEL_OPEN_S,
  ease: CAROUSEL_EASE,
};

/** The variant: `?pan=` wins and is remembered; otherwise the remembered one. */
export function readPanVariant(): PanVariant {
  if (typeof window === "undefined") return "capsule";

  const param = new URLSearchParams(window.location.search).get("pan");

  if (param && (PAN_VARIANTS as readonly string[]).includes(param)) {
    window.localStorage.setItem(STORAGE_KEY, param);
    return param as PanVariant;
  }

  const stored = window.localStorage.getItem(STORAGE_KEY);

  return (PAN_VARIANTS as readonly string[]).includes(stored ?? "")
    ? (stored as PanVariant)
    : "capsule";
}

export function writePanVariant(variant: PanVariant): void {
  window.localStorage.setItem(STORAGE_KEY, variant);
  window.dispatchEvent(new Event("work-pan-change"));
}

/** The pan only exists on the desktop composition (the mobile gate covers <768). */
export function panActive(reduce: boolean): PanVariant | null {
  if (reduce || typeof window === "undefined") return null;
  if (window.innerWidth < 768) return null;

  const variant = readPanVariant();

  return variant === "capsule" ? null : variant;
}

function dock(): HTMLElement | null {
  return document.querySelector<HTMLElement>("[data-nav-dock]");
}

function homeContent(): HTMLElement | null {
  return (
    document
      .querySelector<HTMLElement>("[data-home-frame]")
      ?.closest<HTMLElement>("main") ?? null
  );
}

/**
 * Painted px the nav travels moving into `to`, positive when it moves up.
 * Read by switching the state with no paint between, then putting it back.
 */
export function navTravel(to: "home" | "reader"): number {
  const el = dock();
  if (!el) return 0;

  const state = el.dataset.navState;
  const transform = el.style.transform;
  const from = el.getBoundingClientRect().top;

  el.style.transform = "none";
  el.dataset.navState = to;
  const target = el.getBoundingClientRect().top;
  if (state) el.dataset.navState = state;
  el.style.transform = transform;

  return from - target;
}

/** The live translateY of an element, in its own css px. */
function liveY(el: HTMLElement | null): number {
  if (!el) return 0;
  const transform = getComputedStyle(el).transform;

  return transform && transform !== "none" ? new DOMMatrix(transform).m42 : 0;
}

/** Layer scale (--fit): the panel's css px are this fraction of painted px. */
function layerZoom(panel: HTMLElement): number {
  const layer = panel.closest<HTMLElement>(".wd-expand-layer");

  return layer && layer.offsetWidth > 0
    ? layer.getBoundingClientRect().width / layer.offsetWidth
    : 1;
}

/** Home content's running pan, cleared on settle. */
let homeFlight: ReturnType<typeof animate> | null = null;

export function releaseHome(): void {
  homeFlight?.stop();
  homeFlight = null;

  const el = homeContent();
  if (!el) return;

  releaseElement(el);
  el.style.removeProperty("transform");
}

/** Releases the home content once its own flight lands, never a newer one. */
function settleHome(flight: ReturnType<typeof animate> | null): void {
  void flight?.finished.then(
    () => {
      if (homeFlight === flight) releaseHome();
    },
    () => undefined,
  );
}

/**
 * Home content rides motion's own pipeline, like the panel and the nav, so
 * the three share one clock and one curve to the frame.
 */
function panHome(
  from: number,
  to: number,
  timing: NavFlightTiming,
): ReturnType<typeof animate> | null {
  const el = homeContent();
  releaseHome();
  if (!el) return null;

  releaseElement(el);
  const flight = animate(el, { y: [from, to] }, timing);
  homeFlight = flight;

  return flight;
}

export type PanFlight = {
  /** The panel's animation: what the drawer machine stops, completes, awaits. */
  flight: ReturnType<typeof animate>;
  nav: Promise<void>;
};

/**
 * Open: home and nav go up by the nav's travel, the panel arrives.
 *  below  the panel starts that far down (rest + travel) and rises with them.
 *  grow   the panel starts at the rest place and grows in about the nav row.
 */
export function openPan(panel: HTMLElement, variant: PanVariant): PanFlight | null {
  const travel = navTravel("reader");
  if (travel < 1) return null;

  const zoom = layerZoom(panel);
  releaseElement(panel);
  panel.style.transformOrigin = variant === "grow" ? "50% 0" : "left top";

  // Home rides up with the nav; it starts where the visitor left it.
  const flight = panHome(liveY(homeContent()), -travel, PAN_TIMING);
  settleHome(flight);

  const keys =
    variant === "grow"
      ? { opacity: [0, 1], scale: [0.94, 1] }
      : { y: [travel / zoom, 0] };
  const panelFlight = animate(panel, keys, PAN_TIMING);

  return {
    flight: panelFlight,
    nav: moveNav("reader", "flip", PAN_TIMING),
  };
}

/**
 * Close: the reverse. Targets continue from their live translate, so a close
 * during the open reverses from where each one is, over the share of the
 * distance that is left.
 */
export function closePan(panel: HTMLElement, variant: PanVariant): PanFlight | null {
  const travel = -navTravel("home");
  if (travel < 1) return null;

  const zoom = layerZoom(panel);
  const homeNow = liveY(homeContent());
  // At rest the home content is untransformed: the close starts one travel up.
  const home = homeFlight ? homeNow : -travel;
  const panelNow = liveY(panel) * zoom;
  // The share of the distance still to cover: a close during the open is short.
  const share =
    variant === "grow" ? 1 : Math.min(1, Math.max(0.35, 1 - panelNow / travel));
  const seconds = PAN_TIMING.duration * share;
  const timing = { ...PAN_TIMING, duration: seconds };

  releaseElement(panel);
  panel.style.transformOrigin = variant === "grow" ? "50% 0" : "left top";

  const flight = panHome(home, 0, timing);
  settleHome(flight);

  const keys =
    variant === "grow"
      ? { opacity: [1, 0], scale: [1, 0.94] }
      : { y: [panelNow / zoom, travel / zoom] };

  return {
    flight: animate(panel, keys, timing),
    nav: moveNav("home", "flip", timing),
  };
}
