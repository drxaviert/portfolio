"use client";

import { animate, releaseElement, useReducedMotion } from "motion/react";
import { useRouter } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { carryFrom, flipFrom, landWithin, toBox } from "./morph";
import {
  CLOSE,
  clearScrim,
  closeCapMs,
  planClose,
  seedScrim,
  stageContent,
  startFlight,
} from "./close-choreography";
import { isDrawerPath, isSectionRoot } from "@/lib/drawer-routes";
import {
  getDestination,
  onDestination,
  setDestination,
} from "@/lib/nav-destination";
import type { Box } from "./morph";
import { CAROUSEL_EASE, CAROUSEL_OPEN_S } from "./carousel-step";
import { announceOverlayClosing, announceOverlayOpened } from "./overlay-exit";
import {
  DOCK_SELECTOR,
  SLOT_SELECTOR,
  moveNav,
  registerDockAnimate,
} from "@/components/nav/nav-flight";
import type { NavFlightTiming } from "@/components/nav/nav-flight";
import {
  readScrollOffsets,
  snapshotElement,
  writeScrollOffsets,
} from "./view-snapshot";
import { DRAWER_NAV } from "@/lib/drawer-routes";
import {
  riseStartScale,
  clearRise,
  fadeCards,
  freezeGrow,
  liveOffset,
  liveScale,
  restoreCards,
  riseFlight,
  riseOffset,
  panelOpenSeconds,
  riseTiming,
  startGrow,
} from "./rise";
import { entersWithPanel } from "./enter-with-panel";

/**
 * The one drawer over every `/work*` URL: the panel, its backdrop and its two
 * flights.
 *
 * Mounted once (the intercepted slot keys the drawer constantly), so the panel
 * never remounts: a study, another study and the index are all the same panel,
 * and only its content changes. The morph is therefore an opening and a closing
 * and nothing else.
 *
 * Both have one origin, the nav's Work capsule, whatever was clicked: the panel
 * grows out of it and every close, Back included, returns into it. A homepage
 * card that was clicked stays where it is under the scrim.
 *
 * The dock's flights run on this module's motion, so it lends the function
 * before any of them can start. Keeping the import here — rather than in
 * nav-dock.tsx — is what keeps motion out of the home route's first-load JS.
 */
registerDockAnimate(animate);

/**
 * The drawer's phase. `closed` is the shell not on screen (the router hides a
 * cached tree and the phase says so); the other three are the visible states,
 * and the open/close flights are the only way between them.
 */
export type DrawerPhase = "closed" | "opening" | "open" | "closing";

/**
 * The slice of the Navigation API this file uses. Chrome and Safari ship it;
 * Firefox does not, so a missing `window.navigation` simply leaves Back without
 * the reverse flight (the route still changes, as it always did).
 */
type NavigationApi = {
  addEventListener: (
    type: "navigate",
    handler: (event: NavigationEvent) => void,
  ) => void;
  removeEventListener: (
    type: "navigate",
    handler: (event: NavigationEvent) => void,
  ) => void;
};

type NavigationEvent = {
  navigationType: string;
  canIntercept: boolean;
  /** A study held this traversal to play its own exit; it retries it after. */
  defaultPrevented: boolean;
  destination: { url: string };
  intercept: (options: { handler: () => Promise<void> }) => void;
};

/**
 * Content entrance: held while the panel morphs, released before it lands.
 * `settled`: already visible, and the entrance must not replay. It belongs to
 * the one route it was said of (`settledRoute`): the next page still enters.
 */
export type RevealState = "pending" | "on" | "settled";

type Morph = ReturnType<typeof animate>;

export const FADE_S = CLOSE.fadeS;
/**
 * The content entrance starts this long before the panel lands, so reading does
 * not wait for the flight: 700ms into the 1000ms rise, 60ms into a phone's 360ms.
 * A study and About do not wait at all: they enter with the panel
 * (enter-with-panel.ts). This is the index pages' and the canvas study's.
 */
const REVEAL_LEAD_S = 0.3;

/** How long into an open of `seconds` this panel's content is released, in ms. */
function releaseMs(panel: HTMLElement, seconds: number): number {
  if (entersWithPanel(panel)) return 0;

  return Math.max(seconds - REVEAL_LEAD_S, 0) * 1000;
}

/** From this viewport width the drawer is the desktop one: the rise open and close. */
const DESKTOP_MIN = 768;

/**
 * The capsule open's timing: the panel FLIPs out of the nav's Work capsule on
 * the carousel step's 900ms. Every open under 768 takes it, on the phone's own
 * length (entrance.css `--wd-open-duration`), and so does a desktop page with no
 * home row for the nav; every other desktop open is the rise (rise.ts).
 * The capsule open as it shipped is archived at `archive/drawer-capsule-open`.
 */
const OPEN_TIMING: NavFlightTiming = {
  duration: CAROUSEL_OPEN_S,
  ease: CAROUSEL_EASE,
};

function capsuleTiming(panel: HTMLElement): NavFlightTiming {
  return {
    ...OPEN_TIMING,
    duration: panelOpenSeconds(panel) ?? OPEN_TIMING.duration,
  };
}

/**
 * Whether an element is actually on screen with a box: laid out (not
 * `display: none`), not `visibility: hidden`, and not zero-sized. A card can be
 * in the DOM and painted nowhere — a resize across the stacked/carousel
 * breakpoint swaps which copy is on screen — and a 0x0 origin is a collapse to
 * a point, not a morph.
 */
export function laidOut(element: HTMLElement): boolean {
  if (element.getClientRects().length === 0) return false;
  if (window.getComputedStyle(element).visibility === "hidden") return false;

  const rect = element.getBoundingClientRect();

  return rect.width > 0 && rect.height > 0;
}

/**
 * The card for `slug` that is on screen right now, or nothing: where focus goes
 * back to when the capsule is not on screen. Several copies can exist (the
 * stacked card, the carousel's cards).
 */
export function visibleCard(slug: string): HTMLElement | null {
  return (
    Array.from(
      document.querySelectorAll<HTMLElement>(`[data-work-card="${slug}"]`),
    ).find(laidOut) ?? null
  );
}

/** The nav's "Work" capsule: the drawer's one origin. */
export function capsuleElement(): HTMLElement | null {
  return document.querySelector<HTMLElement>(
    `${DOCK_SELECTOR} a[aria-label="Work"]`,
  );
}

/** The nav items that open a drawer section, by the section's route root. */
const NAV_LABEL: Record<string, string> = {
  "/work": "Work",
  "/play": "Play",
  "/about": "About",
};

/** The drawer section a pathname belongs to (`/play/x` -> `/play`), or null. */
export function drawerSectionOf(pathname: string): string | null {
  const match = /^\/(work|play|about)(?:\/|$)/.exec(pathname);

  return match ? `/${match[1]}` : null;
}

/**
 * The nav item that opens `section`: where focus goes back to when the drawer
 * closes. The drawer's flight origin is always the Work capsule, but focus
 * returns to the item that matches the section being closed.
 */
export function navItemElement(section: string | null): HTMLElement | null {
  const label = section ? NAV_LABEL[section] : undefined;
  if (!label) return null;

  return document.querySelector<HTMLElement>(
    `${DOCK_SELECTOR} a[aria-label="${label}"]`,
  );
}

/**
 * The capsule's box as it sits on the homepage, not as it sits in the drawer:
 * where a close lands, since the nav flies home alongside it.
 *
 * While the drawer is open the live rect is the drawer's row, and between 768
 * and 1279 that row differs from home in x, width and zoom, not only in height.
 * So the home box is measured on a hidden copy of the dock in its home state,
 * which leaves the real dock, and any flight on it, alone. A page with no home
 * slot has nowhere else for the nav to be: the live rect.
 */
export function capsuleBox(): Box | null {
  const capsule = capsuleElement();
  if (!capsule) return null;

  const live = toBox(capsule.getBoundingClientRect());
  const dock = document.querySelector<HTMLElement>(DOCK_SELECTOR);
  const slot = document.querySelector<HTMLElement>(SLOT_SELECTOR);

  if (!dock || !slot) return live;

  const probe = dock.cloneNode(true) as HTMLElement;
  probe.removeAttribute("data-nav-dock");
  probe.removeAttribute("style");
  probe.dataset.navState = "home";
  probe.style.visibility = "hidden";
  probe.inert = true;
  dock.after(probe);

  const base = probe.getBoundingClientRect();
  const copy = probe.querySelector('a[aria-label="Work"]');
  const home = copy ? toBox(copy.getBoundingClientRect()) : live;
  probe.remove();

  // Vertically the slot is the truth: the dock is aligned to it at runtime.
  return {
    ...home,
    top: slot.getBoundingClientRect().top + home.top - base.top,
  };
}

/**
 * Convert a painted (post-scale) box into the drawer layer's own layout space.
 * The xl drawer is the only desktop drawer and is scaled by --fit; its panel
 * offsets and transforms are written in that pre-scale space.
 */
function drawerBox(box: Box): Box {
  // During a Back exit the router has already hidden the live layer, which then
  // measures 0 wide and would read as unzoomed: take the one on screen (the
  // exit's copy).
  const layers = [
    ...document.querySelectorAll<HTMLElement>(".wd-expand-layer"),
  ];
  const layer = layers.find((one) => one.offsetWidth > 0) ?? layers[0];
  if (!layer) return box;

  const rect = layer.getBoundingClientRect();
  const zoom = layer.offsetWidth ? rect.width / layer.offsetWidth : 1;

  if (zoom === 1) return box;

  return {
    left: box.left / zoom,
    top: box.top / zoom,
    width: box.width / zoom,
    height: box.height / zoom,
  };
}

/**
 * The panel's untransformed layout box. `offsetLeft`/`offsetTop` ignore the
 * transform, so a close during the open morph still knows where the panel will
 * settle on screen.
 */
function layoutBox(panel: HTMLElement): Box {
  const rect = panel.getBoundingClientRect();

  return {
    left: panel.offsetLeft,
    top: panel.offsetTop,
    width: panel.offsetWidth || rect.width,
    height: panel.offsetHeight || rect.height,
  };
}

function setPose(
  panel: HTMLElement,
  pose: { x: number; y: number; scaleX: number; scaleY: number },
) {
  panel.style.transformOrigin = "top left";
  panel.style.transform = `translate(${pose.x}px, ${pose.y}px) scale(${pose.scaleX}, ${pose.scaleY})`;
}

/**
 * The content of a close that turns round comes back from what it shows, not
 * from full: read its live state now, before the close's own styles are
 * cleared, and play it to rest from there.
 */
function holdContent(panel: HTMLElement): ((reduce: boolean) => void) | null {
  const view = panel.querySelector<HTMLElement>(
    ".wd-drawer-view:not([data-leave])",
  );
  if (!view || typeof view.animate !== "function") return null;

  const { opacity, transform, filter } = getComputedStyle(view);
  if (parseFloat(opacity) > 0.99) return null;

  return (reduce) => {
    view.animate(
      reduce
        ? [{ opacity }, { opacity: 1 }]
        : [
            { opacity, transform, filter },
            { opacity: 1, transform: "none", filter: "none" },
          ],
      {
        duration: (reduce ? FADE_S : CLOSE.contentMs / 1000) * 1000,
        easing: "ease-out",
      },
    );
  };
}

/** The history depth of the drawer's current entry, when it carries one. */
function readDepth(): number {
  const depth = window.history.state?.workDepth;

  return typeof depth === "number" ? depth : 0;
}

export function useDrawerMorph(
  panelRef: { current: HTMLElement | null },
  options: {
    /** The pathname: a change inside the drawer is one more history entry. */
    route: string;
    /**
     * A direct load: the drawer is already the destination, so it starts in its
     * open resting state with no morph, and the entry is not the in-app overlay
     * (closing replaces it instead of stepping back through history).
     */
    resting?: boolean;
    /**
     * The router hid this tree behind a full-screen route and is showing it
     * again. Returns true once, for the show that should resume at rest without
     * replaying the panel flight or the reader entrance.
     */
    restoreOnShow?: () => boolean;
  },
): {
  phase: DrawerPhase;
  reveal: RevealState;
  close: () => Promise<void>;
  stepBack: () => void;
  /** On the way out, or already off the screen: read live, not from a render. */
  isLeaving: () => boolean;
  /** How long the running close has been at it, in ms; null without one. */
  closingFor: () => number | null;
  /** Bumped when a returning full-screen route resumes the drawer at rest. */
  restoreToken: number;
} {
  const { route, resting = false, restoreOnShow } = options;
  const router = useRouter();
  const reduce = useReducedMotion() ?? false;

  const mountedRef = useRef(true);

  /** This entry's history state. */
  type Entry = {
    inApp: boolean;
    depth: number;
  };

  /**
   * The whole lifecycle in one place: the phase, the generation that owns it,
   * the flight that is running, the close a second close shares, the reveal
   * timer, and the entry's history.
   *
   * Every transition goes through `commit`, which bumps the generation and
   * stops the running flight. An async completion commits only when its own
   * generation is still current, so an abandoned transition leaves nothing
   * behind: the new transition owns the shell from the moment it starts. The
   * phase is never a latch another transition has to clear.
   */
  type Machine = {
    phase: DrawerPhase;
    /** The router hid this tree; the next show opens a new entry. */
    hidden: boolean;
    generation: number;
    flight: Morph | null;
    /** The landing dissolve of a close: the panel's opacity, on the flight's clock. */
    dissolve: Morph | null;
    closing: Promise<void> | null;
    revealTimer: number;
    /** The rise's reveal, on the flight's own clock (follows the speed slider). */
    revealClock: Animation | null;
    /** When the running close started, on the page's clock; null otherwise. */
    closingSince: number | null;
    entry: Entry;
  };

  const initialPhase: DrawerPhase = resting ? "open" : "closed";

  const machine = useRef<Machine>({
    phase: initialPhase,
    hidden: false,
    generation: 0,
    flight: null,
    dissolve: null,
    closing: null,
    revealTimer: 0,
    revealClock: null,
    closingSince: null,
    entry: { inApp: false, depth: 0 },
  });
  /** Clips the close froze: they were playing, and a re-entry plays them on. */
  const heldVideos = useRef<HTMLVideoElement[]>([]);
  const [phase, setPhase] = useState<DrawerPhase>(initialPhase);
  const [reveal, setReveal] = useState<RevealState>(resting ? "on" : "pending");
  /** The page that is back without having left: it does not enter again. */
  const [settledRoute, setSettledRoute] = useState<string | null>(null);
  const arrivedRef = useRef(false);
  useLayoutEffect(() => {
    arrivedRef.current = reveal === "on";
  }, [reveal]);
  const [restoreToken, setRestoreToken] = useState(0);
  const restingRef = useRef(false);

  /** The route this entry is on, and whether the next change is Back/Forward. */
  const historyRef = useRef<{
    route: string;
    popped: boolean;
    prev: "index" | "study" | null;
  }>({ route, popped: false, prev: null });

  // Development StrictMode re-runs effects on mount (setup, cleanup, setup).
  // The entrance timer must survive that: an earlier version cleared it in the
  // effect cleanup, so the timer was lost and the cascade only started at
  // settle - 120ms late. This guard only stops a late fire after unmount.
  useEffect(() => {
    mountedRef.current = true;

    return () => {
      mountedRef.current = false;
    };
  }, []);

  /**
   * The one transition. It owns the generation, the phase and the flight:
   * every caller that starts a new state of the shell goes through here, and
   * whatever was running is cancelled by the bump before it can commit.
   */
  const commit = useCallback(
    (next: DrawerPhase, revealNext?: RevealState) => {
      const m = machine.current;

      m.generation += 1;
      // The rise's grow is a separate animation: freeze it where it is so the
      // next flight reads the pose this one reached.
      if (panelRef.current) freezeGrow(panelRef.current);
      m.flight?.stop();
      m.flight = null;
      m.dissolve?.cancel();
      m.dissolve = null;
      m.closing = null;
      m.closingSince = next === "closing" ? performance.now() : null;

      if (m.revealTimer) {
        window.clearTimeout(m.revealTimer);
        m.revealTimer = 0;
      }
      m.revealClock?.cancel();
      m.revealClock = null;

      // A close freezes the playing clips on the frame they show (no reset), so
      // the content that is leaving reads as inert from the first frame. Any
      // transition but the settling `closed` lets them run again.
      if (next === "closing") {
        heldVideos.current = [
          ...(panelRef.current?.querySelectorAll("video") ?? []),
        ].filter((video) => !video.paused);
        for (const video of heldVideos.current) video.pause();
      } else if (next !== "closed") {
        // The content exit belongs to the close that started it.
        const layer =
          panelRef.current?.closest<HTMLElement>(".wd-expand-layer");
        if (layer) {
          delete layer.dataset.exit;
          // The scrim comes back from where the close left it, or from nothing.
          if (m.phase === "closing") {
            seedScrim(layer, layer, "--wd-scrim-in-from");
          } else {
            clearScrim(layer);
          }
        }
        // Resume only clips of the panel that is still on screen. A clip held
        // by a close that went on to settle belongs to a view that has left:
        // replaying it would sound a detached case-study video under the next
        // drawer to open.
        const panel = panelRef.current;
        for (const video of heldVideos.current) {
          if (!video.isConnected || !panel?.contains(video)) continue;
          void video.play().catch(() => undefined);
        }
        heldVideos.current = [];
      } else {
        // `closed`: the close landed, so nothing it froze may come back.
        heldVideos.current = [];
        clearRise(panelRef.current);
        restoreCards();
      }

      m.phase = next;
      setPhase(next);

      if (revealNext) setReveal(revealNext);

      return m.generation;
    },
    [panelRef],
  );

  /** This entry's history state. */
  const readEntry = useCallback((): Entry => {
    const inApp = window.history.state?.workOverlay === true;
    const depth = readDepth();

    if (inApp) {
      window.history.replaceState(
        {
          ...window.history.state,
          workOverlay: true,
          workDepth: depth,
        },
        "",
      );
    }

    return { inApp, depth };
  }, []);

  /** The open is over: the panel is at rest and the content is readable. */
  const commitOpen = useCallback(
    (generation: number) => {
      const m = machine.current;

      if (m.generation !== generation) return;

      if (m.revealTimer) {
        window.clearTimeout(m.revealTimer);
        m.revealTimer = 0;
      }
      m.revealClock?.cancel();
      m.revealClock = null;

      m.flight = null;
      m.phase = "open";
      setPhase("open");
      setReveal("on");

      const panel = panelRef.current;
      panel?.style.removeProperty("transform");
      panel?.style.removeProperty("opacity");
      clearRise(panel);

      announceOverlayOpened();
    },
    [panelRef],
  );

  /**
   * Fly the panel to rest from `box`, under `generation`. A resume continues
   * from the box the close was showing; an entry starts from the capsule.
   */
  const flyOpen = useCallback(
    (
      generation: number,
      box: Box | null,
      mode: "entry" | "resume",
      rise: { y: number; liveY: number; liveScale: number } | null = null,
      carried = 1,
    ) => {
      const m = machine.current;
      const panel = panelRef.current;

      if (!panel) {
        commitOpen(generation);
        return;
      }

      // Motion caches the transform values it last rendered on this element.
      // A pose written straight to the style - and a close that ran on a ghost
      // never touched this cache - is invisible to that cache, so the next
      // animation can read identity, treat the target as a no-op and settle in
      // a frame. Detach it so the flight reads the DOM again.
      releaseElement(panel);

      if (reduce) {
        // One fade, from what is on screen: nothing for an entry, the opacity
        // the close had reached for a resume. A second animation on the same
        // property would replace this one, and the open waits for its end.
        panel.style.opacity = String(mode === "entry" ? 0 : carried);

        const flight = animate(
          panel,
          { opacity: 1 },
          { duration: FADE_S, ease: "easeOut" },
        );
        m.flight = flight;
        void flight.finished.then(() => commitOpen(generation));
        void moveNav("reader", "fade");
        return;
      }

      if (rise) {
        // The rise (rise.ts): one gesture. The panel starts below the viewport
        // at RISE_SCALE with the nav in its top row, rises to rest on the
        // chosen tokens, and grows while it rises; the nav is carried by the
        // panel's offset from the first frame, the cards fade out with it.
        const timing = riseTiming(panel);
        // The reveal is a Web Animation on the same clock as the flight, not a
        // timer, so a time scale (the speed slider) moves both together.
        m.revealClock?.cancel();
        const release =
          mode === "resume" ? 0 : releaseMs(panel, timing.seconds);
        if (release === 0) {
          // In this same commit, so the content and the rise share a first frame.
          setReveal("on");
        } else {
          const clock = panel.animate([{ opacity: 1 }, { opacity: 1 }], {
            duration: release,
          });
          m.revealClock = clock;
          void clock.finished.then(
            () => {
              if (m.generation === generation && mountedRef.current) {
                setReveal("on");
              }
            },
            () => undefined,
          );
        }

        panel.style.transformOrigin = "50% 0";
        panel.style.transform = `translate(0px, ${rise.liveY}px)`;
        startGrow(panel, rise.liveScale, 1, timing, {
          from: rise.liveY,
          to: 0,
        });
        const flight = riseFlight(panel, rise.liveY, 0, timing);
        m.flight = flight;
        void flight.finished.then(() => commitOpen(generation));
        void fadeCards(0, timing.seconds, timing.ease);
        void moveNav(
          "reader",
          "flip",
          { duration: timing.seconds, ease: timing.ease },
          carryFrom(panel, flight.finished),
        );
        return;
      }

      if (!box) {
        commitOpen(generation);
        return;
      }

      const timing = capsuleTiming(panel);

      const release = mode === "resume" ? 0 : releaseMs(panel, timing.duration);
      if (release === 0) {
        setReveal("on");
      } else {
        // The content starts arriving under the landing panel rather than after
        // it, so the drawer is readable at the moment the flight ends.
        m.revealTimer = window.setTimeout(() => {
          if (m.generation === generation && mountedRef.current) {
            setReveal("on");
          }
        }, release);
      }

      setPose(panel, flipFrom(box, layoutBox(panel)));

      const flight = animate(
        panel,
        { x: 0, y: 0, scaleX: 1, scaleY: 1 },
        timing,
      );
      m.flight = flight;
      void flight.finished.then(() => commitOpen(generation));

      // The nav is the same element on both sides: it flies from the homepage
      // row into the drawer's row with the morph, on the drawer's own timing.
      // The panel's live top edge is the nav's one clock: the nav waits for it,
      // then rides it up (nav-dock.tsx startCarry). Read from the animated
      // transform, so a resume, a reversal or a spring needs no case here.
      void moveNav("reader", "flip", timing, carryFrom(panel, flight.finished));
    },
    [panelRef, reduce, commitOpen],
  );

  /**
   * Open this entry. `resume` is a close the visitor interrupted: the panel
   * grows from the box it is showing, and the content stays. `entry` is a
   * fresh one: it starts from the capsule and its content arrives on the reveal
   * near the landing.
   */
  const enter = useCallback(
    (mode: "entry" | "resume", visual: Box | null = null) => {
      const m = machine.current;
      m.hidden = false;
      m.entry = readEntry();

      // The close's inline pose (and its transparent end state) belongs to the
      // abandoned transition; this one starts from a measured box instead.
      const panel = panelRef.current;
      // A close interrupted while the panel was fading leaves it
      // part-transparent: carry that into the reopen and fade it back, instead
      // of snapping it opaque.
      const carried =
        mode === "resume" && panel
          ? parseFloat(getComputedStyle(panel).opacity)
          : 1;
      const returnContent =
        mode === "resume" && panel ? holdContent(panel) : null;
      // The rise decides here, before the abandoned close's pose is cleared: a
      // resume continues from the live pose; a fresh entry starts below the
      // viewport. Reduced motion, a viewport under 768, or a page with no home
      // row for the nav (rise.ts riseOffset) take the other opens below.
      let rise: { y: number; liveY: number; liveScale: number } | null = null;
      if (panel && !reduce && window.innerWidth >= DESKTOP_MIN) {
        const y = riseOffset(panel);
        if (y !== null) {
          rise =
            mode === "resume"
              ? { y, liveY: liveOffset(panel), liveScale: liveScale(panel) }
              : { y, liveY: y, liveScale: riseStartScale(panel) };
        }
      }
      panel?.style.removeProperty("opacity");
      panel?.style.removeProperty("transform");

      const samePage = historyRef.current.route === route;
      const back = mode === "resume" && samePage && arrivedRef.current;
      // Settling stops the entrance, so a page that entered with the panel only
      // stays settled if it was: its blocks may still be on their way in, and
      // they play on by themselves.
      const playsOn = panel !== null && entersWithPanel(panel);
      setSettledRoute((settled) => (back ? (playsOn ? settled : route) : null));
      historyRef.current.route = route;
      historyRef.current.popped = false;
      historyRef.current.prev = null;

      const generation = commit("opening", mode === "entry" ? "pending" : "on");
      const capsule = capsuleElement();
      const box =
        visual ??
        (capsule && laidOut(capsule)
          ? toBox(capsule.getBoundingClientRect())
          : null);

      flyOpen(generation, box ? drawerBox(box) : null, mode, rise, carried);
      returnContent?.(reduce);

      if (panel && !reduce && carried < 0.99) {
        void animate(
          panel,
          { opacity: [carried, 1] },
          { duration: FADE_S, ease: "easeOut" },
        );
      }
    },
    [commit, flyOpen, panelRef, readEntry, reduce, route],
  );

  /**
   * A new entry arrived while the shell was closing or closed (a click during
   * the close flight, a route change back into `/work*`). The generation bump
   * abandons the close; a close still flying is resumed from the panel's
   * current box, a finished one opens from the capsule.
   */
  const reenter = useCallback(() => {
    const m = machine.current;
    const panel = panelRef.current;
    // Closing is on screen from its first frame to its landing, content phase
    // included: it always resumes from the box it shows.
    const flying = m.phase === "closing";

    enter(
      flying ? "resume" : "entry",
      flying && panel ? toBox(panel.getBoundingClientRect()) : null,
    );
  }, [enter, panelRef]);

  /**
   * The router hid this tree: the shell is closed until the next show opens
   * it. The tree is shown again with its state intact (React Activity keeps
   * it), so the phase has to say the shell is off screen any more.
   */
  const watchForHide = useCallback(
    () => () => {
      if (isDrawerPath(window.location.pathname)) return;

      const m = machine.current;

      // The flag is what the next show reads, synchronously: a microtask is
      // too late if the visitor is already coming back. A layout-effect cleanup
      // also runs inside React's commit, where scheduling an update is not
      // allowed, so the rendered phase catches up just after it.
      m.hidden = true;
      queueMicrotask(() => {
        if (isDrawerPath(window.location.pathname)) return;
        if (m.phase === "closed") return;

        m.phase = "closed";
        setPhase("closed");
      });
    },
    [],
  );

  /** A direct load's resting state: no flight, the homepage never enters. */
  const markResting = useCallback(() => {
    document.documentElement.dataset.entrancePlayed = "true";
    // The FLIP pose is measured from the panel's top-left corner, so a panel
    // carrying the CSS default origin would shrink from its centre and land in
    // the wrong place.
    panelRef.current?.style.setProperty("transform-origin", "left top");
  }, [panelRef]);

  // The entry itself. A hidden tree is shown with the phase saying "closed",
  // so it opens this entry; a direct load rests; StrictMode's second setup
  // finds the phase already opening.
  useLayoutEffect(() => {
    const m = machine.current;

    if (m.hidden || m.phase === "closed") {
      if (restoreOnShow?.()) {
        // A full-screen route is handing the drawer back: it was already open,
        // so resume at rest. Skipping `enter` is what prevents the panel flight
        // and the reader entrance from replaying under the route transition's
        // landing frame.
        if (m.revealTimer) {
          window.clearTimeout(m.revealTimer);
          m.revealTimer = 0;
        }
        m.revealClock?.cancel();
        m.revealClock = null;

        m.flight?.stop();
        m.flight = null;
        m.closing = null;
        m.hidden = false;
        m.phase = "open";
        m.entry = readEntry();
        /* eslint-disable react-hooks/set-state-in-effect -- The router has just
           shown this tree; the drawer has to be at rest in this commit, before
           the route transition captures the new page. A timer or microtask
           would land after the snapshot. */
        setPhase("open");
        setReveal("on");
        setSettledRoute(route);
        setRestoreToken((token) => token + 1);
        /* eslint-enable react-hooks/set-state-in-effect */
        markResting();
      } else {
        enter("entry");
      }
    } else if (resting && !restingRef.current) {
      restingRef.current = true;
      m.entry = readEntry();
      markResting();
    } else if (m.phase === "open") {
      // The open can complete while the tree is hidden (a Back during the
      // flight): the panel ref is gone then, so the pose it left is settled
      // here, on the show, where an open shell means "at rest".
      const panel = panelRef.current;
      panel?.style.removeProperty("transform");
      panel?.style.removeProperty("opacity");
    }

    return watchForHide();
  }, [
    enter,
    markResting,
    panelRef,
    readEntry,
    resting,
    restoreOnShow,
    route,
    watchForHide,
  ]);

  // A resize mid-morph jumps to the end; after that the panel is pure CSS, so
  // the new viewport just reflows it and close measures the capsule again.
  useEffect(() => {
    if (phase !== "opening") return;

    const onResize = () => machine.current.flight?.complete();
    window.addEventListener("resize", onResize);

    return () => window.removeEventListener("resize", onResize);
  }, [phase]);

  // A route change while the drawer is closed or closing is a re-entry that
  // never left `/work*` (the visitor came back before the close landed): the
  // new entry opens. Unless the visitor has asked for home since: that route is
  // one they already left, so the close keeps going over it. Otherwise it is a
  // navigation inside the drawer: count its depth and record what the entry
  // behind it is, for stepBack.
  useEffect(() => {
    const history = historyRef.current;
    if (history.route === route) return;

    const m = machine.current;

    const leaving = m.phase === "closing" || m.phase === "closed";

    if (leaving && getDestination() !== "/") {
      reenter();
      return;
    }

    const previous: "index" | "study" = isSectionRoot(history.route)
      ? "index"
      : "study";

    history.route = route;
    history.prev = previous;
    // The settled page has been left: coming back to it is an entrance again.
    setSettledRoute(null);

    if (history.popped) {
      history.popped = false;
      m.entry.depth = readDepth();
      history.prev = window.history.state?.workPrev ?? null;
    } else {
      m.entry.depth += 1;
    }

    if (!m.entry.inApp) return;

    window.history.replaceState(
      {
        ...window.history.state,
        workOverlay: true,
        workDepth: m.entry.depth,
        workPrev: previous,
      },
      "",
    );
  }, [route, reenter]);

  useEffect(() => {
    function onPopState() {
      historyRef.current.popped = true;
    }

    window.addEventListener("popstate", onPopState);

    return () => window.removeEventListener("popstate", onPopState);
  }, []);

  /**
   * From a project to the index. Only an entry whose own previous entry is the
   * index can step back to it with history; after "Next project" the entry
   * behind is another study, so Back would land there instead of on the index —
   * the index is pushed in that case. Esc and the backdrop on a project call
   * this.
   */
  const stepBack = useCallback(() => {
    const section = /^\/(work|play)\/./.exec(window.location.pathname)?.[1];
    if (!section) return;

    if (window.history.state?.workPrev === "index") router.back();
    else router.push(`/${section}`, DRAWER_NAV);
  }, [router]);

  /**
   * Where a close lands: the capsule's home box, measured at close time so a
   * resize since the open is honoured. No capsule on screen (the dock is hidden
   * under 768) means the close takes the scale-and-fade path rather than
   * collapsing the panel into a zero-size point.
   */
  const originBox = useCallback((): Box | null => {
    const capsule = capsuleElement();
    if (!capsule || !laidOut(capsule)) return null;

    const box = capsuleBox();

    return box && box.width > 0 && box.height > 0 ? drawerBox(box) : null;
  }, []);

  /**
   * Browser Back out of the drawer. The router owns the commit — by the time a
   * popstate lands the URL has already left `/work*` and React is about to
   * unmount the panel — so the reverse morph runs on a copy: the layer is
   * cloned while it is still on screen, the copy flies to the capsule (or fades
   * and shrinks when there is none), and the real tree goes as it must.
   *
   * Resolves when the copy is gone (or at the cap), so a Navigation API
   * interception can hold the route until the flight has played.
   */
  const playBackExit = useCallback((): Promise<void> => {
    const m = machine.current;
    if (m.phase === "closed") return Promise.resolve();

    const panel = panelRef.current;
    const layer = panel?.closest<HTMLElement>(".wd-expand-layer");
    if (!panel || !layer || layer.dataset.exitGhost !== undefined) {
      return Promise.resolve();
    }

    // The rise's live pose, read before the copy exists: a Back mid-open sinks
    // from where the panel is, not from rest.
    const rising = !reduce && window.innerWidth >= DESKTOP_MIN;
    const liveY = rising ? liveOffset(panel) : 0;
    const liveS = liveScale(panel);
    const liveRadius = getComputedStyle(panel).borderTopLeftRadius;

    const copy = snapshotElement(layer);
    const copyPanel = copy.querySelector<HTMLElement>(".wd-reader-panel");
    if (!copyPanel) return Promise.resolve();

    // A Back during a close: the copy carries that close on from where it is,
    // for the time it had left. The close itself still runs, unseen, and it is
    // the one that brings the nav home.
    const generation = m.generation;
    const closedFor =
      m.closingSince === null ? null : performance.now() - m.closingSince;
    if (closedFor !== null) {
      const { transform, opacity } = getComputedStyle(panel);
      copyPanel.style.transform = transform;
      copyPanel.style.opacity = opacity;
      copy.style.setProperty("--wd-exit-delay", `${-Math.round(closedFor)}ms`);
    }
    if (rising) {
      copyPanel.style.transformOrigin = "50% 0";
      copyPanel.style.transform = `translate(0px, ${liveY}px)`;
      copyPanel.style.scale = String(liveS);
      copyPanel.style.translate = `0px ${liveY * (1 - liveS)}px`;
      copyPanel.style.borderRadius = liveRadius;
    }

    // Same order as the content swap: read while the source is still laid out,
    // write after the copy is in the document, or the write clamps to 0.
    const scroll = readScrollOffsets(layer);

    copy.setAttribute("data-exit-ghost", "");
    // The copy keeps the closing phase so the backdrop fades on its own rule,
    // and it must not catch a click while it is only a picture of the drawer.
    copy.dataset.phase = "closing";
    copy.style.pointerEvents = "none";
    document.body.append(copy);
    writeScrollOffsets(copy, scroll);

    let finish: () => void = () => undefined;
    const gone = new Promise<void>((resolve) => {
      finish = () => {
        window.clearTimeout(cap);
        resolve();
      };
    });
    const remove = () => {
      copy.remove();
      if (rising) restoreCards();
      finish();
    };
    // The same choreography as the real close (close-choreography.ts): the copy
    // is only a picture of the drawer, so the plan, the content stage, the
    // flight and the nav are the one procedure. The scrim starts
    // where the live one is, so a Back during the open does not jump it.
    const plan = planClose({
      reduce,
      hasLayer: true,
      opening: m.phase === "opening",
      closedFor: closedFor ?? undefined,
    });
    seedScrim(layer, copy);
    const cap = window.setTimeout(remove, closeCapMs(plan));

    const fly = () => {
      const riseY = rising ? riseOffset(copyPanel) : null;
      const { flight } = startFlight({
        panel: copyPanel,
        plan,
        box: reduce || riseY !== null ? null : originBox(),
        layout: layoutBox(copyPanel),
        rise: riseY !== null ? { y: riseY } : undefined,
        // The nav is not the ghost's once something else has it: the close it
        // continues, or a drawer opened since.
        nav: closedFor === null && m.generation === generation,
      });

      void flight.finished.then(remove, remove).catch(() => undefined);
    };

    void stageContent(copy, plan).then(() => {
      fly();
    });

    return gone;
  }, [originBox, panelRef, reduce]);

  // A traversal leaving /work* flies the ghost, during a close too: the route
  // goes at once and would cut the flight that is on its way home.
  useEffect(() => {
    const navigation = (window as unknown as { navigation?: NavigationApi })
      .navigation;

    if (!navigation) return;

    function onNavigate(event: NavigationEvent) {
      if (event.defaultPrevented) return;

      if (isDrawerPath(new URL(event.destination.url).pathname)) return;
      if (event.navigationType !== "traverse" || !event.canIntercept) return;

      const exit = playBackExit();
      event.intercept({ handler: () => exit });
    }

    navigation.addEventListener("navigate", onNavigate);

    return () => navigation.removeEventListener("navigate", onNavigate);
  }, [playBackExit]);

  // A tap on the very page that is closing changes no route, so the route effect
  // never hears of it: the destination is the signal, and the panel turns round
  // at once. (A different drawer route re-renders the shell, and the route
  // effect opens that entry.) The router announces a link from inside its
  // transition, where a phase change would wait for the navigation: let the
  // task finish first.
  useEffect(
    () =>
      onDestination((pathname) => {
        if (!isDrawerPath(pathname)) return;
        if (pathname !== historyRef.current.route) return;

        queueMicrotask(() => {
          const m = machine.current;
          if (m.hidden || getDestination() !== pathname) return;
          if (m.phase === "opening" || m.phase === "open") return;

          reenter();
        });
      }),
    [reenter],
  );

  /**
   * A close's exit: the one place it touches the route, and only while home is
   * still where the visitor is going. A link tapped since the close started is
   * already navigating, and a `replace("/")` here would throw it away
   * (pf-h2p.42).
   */
  const leaveRoute = useCallback(() => {
    if (!isDrawerPath(window.location.pathname)) return;
    if (getDestination() !== "/") return;

    const { inApp, depth } = machine.current.entry;

    // The in-app drawer steps back to the homepage entry in one go: every
    // navigation inside it pushed its own entry above that one. A direct
    // load is the document's own entry and is replaced instead, so Back
    // cannot reopen the drawer.
    if (!inApp) {
      router.replace("/", DRAWER_NAV);
    } else if (depth > 0) {
      window.history.go(-(depth + 1));
    } else {
      router.back();
    }
  }, [router]);

  /**
   * Play the reverse morph, then settle closed and ask the route to leave. The
   * shell is off the screen when the flight ends, whatever the router does
   * next: a slow exit lands later, a cancelled one never does, and only a real
   * re-entry signal (a click, or the route coming back) opens it again.
   */
  const close = useCallback(() => {
    const m = machine.current;

    // A hidden shell cannot close: it is not on screen, and the next show opens
    // the new entry. (Its effects are unmounted, so nothing can call this, but
    // the state machine should not depend on that.)
    if (m.hidden) return Promise.resolve();

    // Every close asks for home, also one that joins a close already running:
    // a drawer link tapped in between no longer has the last word.
    setDestination("/");

    if (m.closing) return m.closing;
    if (m.phase === "closed") {
      // Closed on screen while a later tap's route is still on its way: this
      // takes it back.
      leaveRoute();
      return Promise.resolve();
    }

    const panel = panelRef.current;
    const layer = panel?.closest<HTMLElement>(".wd-expand-layer") ?? null;

    // Decided once, from the state the close starts in (close-choreography.ts):
    // a close that interrupts the open has no rest pose to hold. The scrim is
    // read before the phase flips, while the open's own fade is still running.
    const plan = planClose({
      reduce,
      hasLayer: layer !== null,
      opening: m.phase === "opening",
    });
    if (layer) seedScrim(layer, layer);

    const generation = commit("closing");

    const closing = (async () => {
      if (!panel) {
        // Nothing to fly: the shell is still closed, never left mid-flight.
        announceOverlayClosing();
        commit("closed");
        return;
      }

      // Stage 1: the content leaves with the panel, the scrim and the nav
      // holding still. A re-entry meanwhile bumps the generation and this close
      // ends here.
      if (layer) {
        const live = await stageContent(
          layer,
          plan,
          () => m.generation === generation,
        );
        // Asked again here: a turn-round can slip in between that answer and
        // this line, and a flight started now would run over it.
        if (!live || m.generation !== generation) return;
      }

      // Stage 2: the flight. The carousel settles, and the capsule is measured,
      // as it starts; the panel and the nav start together.
      announceOverlayClosing();
      // A close mirrors the open it follows: the rise sinks, the capsule open
      // returns to the capsule. The offset is re-measured so a resize since the
      // open is honoured.
      const riseY =
        !plan.reduce && window.innerWidth >= DESKTOP_MIN
          ? riseOffset(panel)
          : null;
      const started = startFlight({
        panel,
        plan,
        box: plan.reduce || riseY !== null ? null : originBox(),
        layout: layoutBox(panel),
        rise: riseY !== null ? { y: riseY } : undefined,
      });
      m.flight = started.flight;
      m.dissolve = started.dissolve;

      const flight = started.flight;
      await Promise.all([
        landWithin(flight.finished, started.seconds),
        started.nav,
      ]);

      // A transition started while this flight ran (a reopen, a new entry):
      // it owns the shell now, so this close must not touch the pose or the
      // route.
      if (m.generation !== generation) return;

      m.flight = null;
      panel.style.removeProperty("transform");
      panel.style.opacity = "0";

      // Ask the route to leave. A slow exit lands whenever the router gets
      // there; a cancelled one leaves the route here.
      leaveRoute();

      // The close is over on screen, so settle it: closed and off the screen,
      // with the page released, whether the exit lands now, later, or never.
      // Nothing here may reopen it - only a real re-entry signal (a click, or
      // the route coming back) does that. The layer stays laid out (it is
      // hidden by `visibility`, not `display`) so the next open's FLIP still
      // measures the panel. The reveal goes back to pending here for the same
      // reason: an open that releases its content at once would otherwise go from
      // "on" to "on", and nothing would enter.
      commit("closed", "pending");
    })();

    m.closing = closing;

    return closing;
  }, [commit, leaveRoute, originBox, panelRef, reduce]);

  const isLeaving = useCallback(() => {
    const { phase: live } = machine.current;

    return live === "closing" || live === "closed";
  }, []);

  const closingFor = useCallback(() => {
    const { closingSince } = machine.current;

    return closingSince === null ? null : performance.now() - closingSince;
  }, []);

  return {
    phase,
    reveal: reveal === "on" && settledRoute === route ? "settled" : reveal,
    close,
    stepBack,
    isLeaving,
    closingFor,
    restoreToken,
  };
}
