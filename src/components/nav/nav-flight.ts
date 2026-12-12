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
 * The drawer carrying the nav, open and close. `edge` reads the panel's live
 * vertical offset from its resting place, in the panel's own (zoomed) css px;
 * `until` settles when the panel's own flight does. The nav's position is
 * derived from it and from nothing else (nav-dock.tsx startCarry).
 */
/** The panel's flight: its animation and the y translation at its two ends. */
export type CarryTrack = { animation: Animation; from: number; to: number };

export type NavCarry = {
  edge: () => number;
  /**
   * The panel's flight as data (null until its Web Animation exists): the nav
   * then runs its own Web Animation on the same timeline, so its frames come
   * from the compositor, not from a main-thread loop that any long task stalls.
   */
  track?: () => CarryTrack | null;
  /** The zoom the panel's css px are in (the layer's --fit). */
  zoom: number;
  until: Promise<unknown>;
};

type NavDockControls = {
  toReader: (
    mode: NavFlightMode,
    timing?: NavFlightTiming,
    carry?: NavCarry,
  ) => Promise<void>;
  toHome: (
    mode: NavFlightMode,
    timing?: NavFlightTiming,
    carry?: NavCarry,
  ) => Promise<void>;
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

export function moveNav(
  to: NavDockState,
  mode: NavFlightMode,
  timing?: NavFlightTiming,
  carry?: NavCarry,
): Promise<void> {
  if (!dock) return Promise.resolve();

  // A dock handed no timing of its own flies on the pinned morph's, so the
  // two-argument call stays the whole story unless a variant overrides it.
  if (to === "reader") {
    if (carry) return dock.toReader(mode, timing, carry);

    return timing ? dock.toReader(mode, timing) : dock.toReader(mode);
  }

  if (carry) return dock.toHome(mode, timing, carry);

  return timing ? dock.toHome(mode, timing) : dock.toHome(mode);
}
