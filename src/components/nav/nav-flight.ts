/**
 * The bridge between the reader (inside the `@modal` slot) and the one nav
 * (inside the root layout). Both are client components but sit in different
 * React trees, so the shell asks for a move here and the dock performs it.
 *
 * Imperative by design, like `overlay-exit.ts`: a flight is measured from the
 * live rect at the moment it starts and never rendered through state, so no
 * component re-renders per frame.
 */

export type NavDockState = "home" | "reader";

/**
 * Motion's `animate`, lent to the dock by the reader. The dock is in the root
 * layout, so importing motion there would put the library in every route's
 * first-load JS — including the home page, which never animates. The reader
 * already imports it (use-morph.ts) and registers it here; a flight only ever
 * runs while the reader is mounting or leaving, so it is always present by then.
 */
export type DockAnimate = typeof import("motion/react").animate;

let dockAnimate: DockAnimate | null = null;

export function registerDockAnimate(animate: DockAnimate | null): void {
  dockAnimate = animate;
}

export function getDockAnimate(): DockAnimate | null {
  return dockAnimate;
}

/** The one nav's root, and the empty slot the home layout reserves for it. */
export const DOCK_SELECTOR = "[data-nav-dock]";
export const SLOT_SELECTOR = "[data-nav-slot]";

/** `flip` is the transform flight; `fade` is the reduced-motion / no-card path. */
export type NavFlightMode = "flip" | "fade";

/**
 * A flight's timing. The drawer owns the curve and duration for every open and
 * close (carousel-step.ts) and hands them over here, so the nav cannot drift
 * away from the panel.
 */
export type NavFlightTiming = {
  duration: number;
  ease: [number, number, number, number] | "easeIn" | "easeOut";
};

/**
 * The nav on loan to a flight that drives it itself (the drawer's slide
 * variant, slide-flight.ts): both resting boxes measured now, the dock left in
 * the drawer's row, and a transform that paints it anywhere between them.
 */
export type NavRide = {
  element: HTMLElement;
  home: DOMRect;
  reader: DOMRect;
  /** The transform that paints the dock over `box` (painted px). */
  transformFor: (box: {
    left: number;
    top: number;
    width: number;
  }) => string;
  /** How the dock stops the flight when something else wants to move it. */
  hold: (stop: () => void) => void;
  /** The flight landed: settle in the state the ride was headed for. */
  finish: () => void;
};

type NavDockControls = {
  ride: (to: NavDockState) => NavRide | null;
  toReader: (mode: NavFlightMode, timing?: NavFlightTiming) => Promise<void>;
  toHome: (mode: NavFlightMode, timing?: NavFlightTiming) => Promise<void>;
};

let dock: NavDockControls | null = null;
/**
 * Whoever owns the close right now, newest first. The overlay registers over a
 * direct load's page reader and, when it lets go, the page reader's own close
 * has to be reachable again.
 */
const closeReaders: (() => void)[] = [];

export function registerNavDock(controls: NavDockControls): () => void {
  dock = controls;

  return () => {
    if (dock === controls) dock = null;
  };
}

/** The reader's close gesture, for the dock that sits outside the panel. */
export function registerReaderClose(close: (() => void) | null): () => void {
  if (!close) {
    closeReaders.length = 0;
    return () => undefined;
  }

  closeReaders.push(close);

  return () => {
    const index = closeReaders.lastIndexOf(close);
    if (index !== -1) closeReaders.splice(index, 1);
  };
}

export function hasReaderClose(): boolean {
  return closeReaders.length > 0;
}

export function requestReaderClose(): void {
  closeReaders[closeReaders.length - 1]?.();
}

export function rideNav(to: NavDockState): NavRide | null {
  return dock?.ride(to) ?? null;
}

export function moveNav(
  to: NavDockState,
  mode: NavFlightMode,
  timing?: NavFlightTiming,
): Promise<void> {
  if (!dock) return Promise.resolve();

  // A dock handed no timing of its own flies on the pinned morph's, so the
  // two-argument call stays the whole story unless a variant overrides it.
  if (to === "reader") {
    return timing ? dock.toReader(mode, timing) : dock.toReader(mode);
  }

  return timing ? dock.toHome(mode, timing) : dock.toHome(mode);
}
