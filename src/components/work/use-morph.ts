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
import type { RefObject } from "react";
import { flipFrom, landWithin, toBox } from "./morph";
import {
  CLOSE,
  clearScrim,
  closeCapMs,
  dropLanding,
  planClose,
  revealLanding,
  seedScrim,
  stageContent,
  startFlight,
} from "./close-choreography";
import type { Morph } from "./close-choreography";
import { drawerVariant } from "./drawer-variant";
import { slideDrawer, slideTime } from "./slide-flight";
import { SLIDE_MS } from "./slide-model";
import {
  DRAWER_SECTIONS,
  isDrawerPath,
  isSectionRoot,
} from "@/lib/drawer-routes";
import type { Box } from "./morph";
import { CAROUSEL_EASE, CAROUSEL_OPEN_S } from "./carousel-step";
import {
  announceOverlayClosing,
  announceOverlayOpened,
} from "./overlay-exit";
import { DOCK_SELECTOR, SLOT_SELECTOR, moveNav, registerDockAnimate } from "@/components/nav/nav-flight";
import type { NavFlightTiming } from "@/components/nav/nav-flight";
import { readScrollOffsets, snapshotElement, writeScrollOffsets } from "./view-snapshot";

/**
 * The one drawer over every `/work*` URL: the panel, its backdrop and its two
 * flights.
 *
 * Mounted once (the intercepted slot keys the drawer constantly), so the panel
 * never remounts: a study, another study and the index are all the same panel,
 * and only its content changes. The morph is therefore an opening and a closing
 * and nothing else.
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
 * `settled`: already visible, and the entrance must not replay.
 */
export type RevealState = "pending" | "on" | "settled";

export const FADE_S = CLOSE.fadeS;
/**
 * The content entrance starts this long before the panel lands, so reading does
 * not wait for the flight: 300ms into the 900ms open.
 */
/** Links that open a drawer section, one attribute selector per section. */
const DRAWER_LINK_SELECTOR = DRAWER_SECTIONS.map(
  (section) => `a[href^="${section}"]`,
).join(",");

const REVEAL_LEAD_S = 0.3;

/**
 * The drawer's motion, timed once. The shape never changes - the panel FLIPs out
 * of its origin, the content is revealed near the landing, the nav flies between
 * its two rows - and every part runs on carousel-step.ts: the open on the home
 * carousel's 900ms step, the close on Stripe's 300ms `ease`. The nav is handed the same pair (nav-flight.ts) so it
 * cannot drift from the panel.
 */
const OPEN_TIMING: NavFlightTiming = {
  duration: CAROUSEL_OPEN_S,
  ease: CAROUSEL_EASE,
};

export function cardSelector(slug: string): string {
  return `[data-work-card="${slug}"]`;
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
 * The card element for a study. Several copies can exist (the stacked card, the
 * carousel's cards). The laid-out one is preferred; a no-layout DOM (jsdom, and
 * the carousel's own measuring) still gets the first copy.
 */
export function cardElement(slug: string): HTMLElement | null {
  const candidates = Array.from(
    document.querySelectorAll<HTMLElement>(cardSelector(slug)),
  );

  return candidates.find(laidOut) ?? candidates[0] ?? null;
}

/** The card for `slug` that is on screen right now, or nothing. */
export function visibleCard(slug: string): HTMLElement | null {
  return Array.from(
    document.querySelectorAll<HTMLElement>(cardSelector(slug)),
  ).find(laidOut) ?? null;
}

/** The nav's "Work" capsule: the drawer's origin when it opens on the index. */
export function capsuleElement(): HTMLElement | null {
  return document.querySelector<HTMLElement>(
    `${DOCK_SELECTOR} a[aria-label="Work"]`,
  );
}

/**
 * The capsule's box as it sits on the homepage, not as it sits in the drawer.
 * While the drawer is open the nav has flown into its top row, so the capsule's
 * live rect is far from the slot it came from; the dock's own home slot gives
 * the offset back, and a close then lands where the nav will be once it has
 * flown home.
 */
export function capsuleBox(): Box | null {
  const capsule = capsuleElement();
  if (!capsule) return null;

  if (drawerVariant() === "capsule") {
    const home = homeCapsuleBox();
    if (home) return home;
  }

  const box = toBox(capsule.getBoundingClientRect());
  const dock = document.querySelector<HTMLElement>(DOCK_SELECTOR);
  const slot = document.querySelector<HTMLElement>(SLOT_SELECTOR);

  if (!dock || !slot) return box;

  const home = slot.getBoundingClientRect().top - dock.getBoundingClientRect().top;

  return home === 0 ? box : { ...box, top: box.top + home };
}

/**
 * The capsule's home box, measured on a hidden copy of the dock in its home
 * state. Between 768 and 1279 the home nav differs from the drawer's row in x,
 * width and zoom, not only in height, so shifting the live rect lands beside the
 * capsule. A copy leaves the real dock, and any flight on it, alone.
 *
 * Capsule variant only for now: the shipped index close has the same miss.
 */
function homeCapsuleBox(): Box | null {
  const dock = document.querySelector<HTMLElement>(DOCK_SELECTOR);
  const slot = document.querySelector<HTMLElement>(SLOT_SELECTOR);
  if (!dock || !slot) return null;

  const probe = dock.cloneNode(true) as HTMLElement;
  probe.removeAttribute("data-nav-dock");
  probe.removeAttribute("style");
  probe.dataset.navState = "home";
  probe.style.visibility = "hidden";
  probe.inert = true;
  dock.after(probe);

  const base = probe.getBoundingClientRect();
  const box = probe
    .querySelector('a[aria-label="Work"]')
    ?.getBoundingClientRect();
  probe.remove();

  if (!box || box.width === 0) return null;

  // Vertically the slot is the truth: the dock is aligned to it at runtime.
  return {
    left: box.left,
    top: slot.getBoundingClientRect().top + box.top - base.top,
    width: box.width,
    height: box.height,
  };
}

/**
 * Where this drawer opened from: the study's card, or the nav's "Work" capsule
 * when the drawer opened on the index. Only an element with a box counts — a
 * hidden copy of the card is not somewhere a morph can land — and a study with
 * no card on screen still leaves from the capsule: the drawer came from
 * somewhere on screen, and the nav is what the visitor touched.
 *
 * The capsule variant (pf-3x9.106, dev only) has one origin: always the
 * capsule, whatever was clicked. This is its only switch - the open, the close,
 * Back and the landing card (none, for a capsule) all resolve through here.
 */
export function findOrigin(slug: string | null): HTMLElement | null {
  if (slug && drawerVariant() !== "capsule") {
    const card = visibleCard(slug);
    if (card) return card;
  }

  return capsuleElement();
}

/** The source element, measured now. Close calls this again for the live rect. */
export function findCard(slug: string): Box | null {
  const card = cardElement(slug);

  return card ? drawerBox(toBox(card.getBoundingClientRect())) : null;
}

/**
 * Convert a painted (post-zoom) box into the drawer layer's own layout space.
 * The xl drawer is the only desktop drawer and is zoomed by --fit; its panel
 * offsets and transforms are written in that pre-zoom space.
 */
function drawerBox(box: Box): Box {
  const layers = [
    ...document.querySelectorAll<HTMLElement>(".wd-expand-layer"),
  ];
  // During a Back exit the router has already hidden the live layer, which then
  // measures 0 wide and reads as unzoomed: take the one on screen (the copy).
  // Capsule variant only for now: the shipped Back exit has the same miss.
  const layer =
    drawerVariant() === "capsule"
      ? (layers.find((candidate) => candidate.offsetWidth > 0) ?? layers[0])
      : layers[0];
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
 * Where a slide close starts on its timeline: the live point when it interrupts
 * the open, the end (at rest) otherwise. null when the scale variant is on.
 */
function slideStart(panel: HTMLElement, phase: DrawerPhase): number | null {
  if (drawerVariant() !== "slide") return null;

  return phase === "opening" ? slideTime(panel) : SLIDE_MS;
}

/** The history depth of the drawer's current entry, when it carries one. */
function readDepth(): number {
  const depth = window.history.state?.workDepth;

  return typeof depth === "number" ? depth : 0;
}

export function useDrawerMorph(
  panelRef: { current: HTMLElement | null },
  options: {
    /** The study on screen; null on the index. */
    slug: string | null;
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
  /** What the drawer opened from, for the post-close focus return. */
  originRef: RefObject<HTMLElement | null>;
  /** Bumped when a returning full-screen route resumes the drawer at rest. */
  restoreToken: number;
} {
  const { slug, route, resting = false, restoreOnShow } = options;
  const router = useRouter();
  const reduce = useReducedMotion() ?? false;

  /** The element the drawer grew out of, for the post-close focus return. */
  const originRef = useRef<HTMLElement | null>(null);
  const mountedRef = useRef(true);

  /** This entry's history state and what it grew out of. */
  type Entry = {
    inApp: boolean;
    depth: number;
    origin: HTMLElement | null;
    kind: "card" | "capsule" | null;
  };

  /**
   * The whole lifecycle in one place: the phase, the generation that owns it,
   * the flight that is running, the close a second close shares, the reveal
   * timer, and the entry's history and origin.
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
    dissolve: ReturnType<typeof animate> | null;
    closing: Promise<void> | null;
    revealTimer: number;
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
    entry: { inApp: false, depth: 0, origin: null, kind: null },
  });
  /** Clips the close froze: they were playing, and a re-entry plays them on. */
  const heldVideos = useRef<HTMLVideoElement[]>([]);
  const [phase, setPhase] = useState<DrawerPhase>(initialPhase);
  const [reveal, setReveal] = useState<RevealState>(resting ? "on" : "pending");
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
      dropLanding();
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
      m.flight?.stop();
      m.flight = null;
      m.dissolve?.cancel();
      m.dissolve = null;
      m.closing = null;

      if (m.revealTimer) {
        window.clearTimeout(m.revealTimer);
        m.revealTimer = 0;
      }

      // A close freezes the playing clips on the frame they show (no reset), so
      // the content that is leaving reads as inert from the first frame. Any
      // transition but the settling `closed` lets them run again.
      if (next === "closing") {
        heldVideos.current = [
          ...(panelRef.current?.querySelectorAll("video") ?? []),
        ].filter((video) => !video.paused);
        for (const video of heldVideos.current) video.pause();
      } else if (next !== "closed") {
        dropLanding();
        // The content exit belongs to the close that started it.
        const layer =
          panelRef.current?.closest<HTMLElement>(".wd-expand-layer");
        if (layer) {
          delete layer.dataset.exit;
          // The scrim's start value belongs to the close that seeded it.
          clearScrim(layer);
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
      }

      m.phase = next;
      setPhase(next);

      if (revealNext) setReveal(revealNext);

      return m.generation;
    },
    [panelRef],
  );

  /** This entry's history state and what it grew out of. */
  const readEntry = useCallback((): Entry => {
    const inApp = window.history.state?.workOverlay === true;
    const depth = readDepth();
    const origin = findOrigin(slug);
    const kind = origin
      ? origin === capsuleElement()
        ? "capsule"
        : "card"
      : null;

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

    return { inApp, depth, origin, kind };
  }, [slug]);

  /** The open is over: the panel is at rest and the content is readable. */
  const commitOpen = useCallback(
    (generation: number) => {
      const m = machine.current;

      if (m.generation !== generation) return;

      if (m.revealTimer) {
        window.clearTimeout(m.revealTimer);
        m.revealTimer = 0;
      }

      m.flight = null;
      m.phase = "open";
      setPhase("open");
      setReveal("on");

      const panel = panelRef.current;
      panel?.style.removeProperty("transform");
      panel?.style.removeProperty("opacity");

      announceOverlayOpened();
    },
    [panelRef],
  );

  /**
   * Fly the panel to rest from `box`, under `generation`. A resume continues
   * from the box the close was showing; an entry starts from its origin.
   */
  const flyOpen = useCallback(
    (generation: number, box: Box | null, mode: "entry" | "resume") => {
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
        // A resumed close is already visible; do not blank it to fade it back.
        if (mode === "entry") panel.style.opacity = "0";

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

      const slide = drawerVariant() === "slide";
      const layer = panel.closest<HTMLElement>(".wd-expand-layer");
      if (layer && !slide) delete layer.dataset.motion;

      // The slide starts from below the viewport, not from a box.
      if (!box && !slide) {
        commitOpen(generation);
        return;
      }

      if (mode === "entry") {
        // The content starts arriving under the landing panel rather than after
        // it, so the drawer is readable at the moment the flight ends.
        m.revealTimer = window.setTimeout(
          () => {
            if (m.generation === generation && mountedRef.current) {
              setReveal("on");
            }
          },
          (OPEN_TIMING.duration - REVEAL_LEAD_S) * 1000,
        );
      } else {
        setReveal("on");
      }

      if (slide) {
        if (layer) layer.dataset.motion = "slide";
        // A resume turns the interrupted close round where it is.
        const flight = slideDrawer(
          panel,
          "open",
          mode === "resume" ? slideTime(panel) : 0,
        );
        m.flight = flight;
        void flight.finished.then(() => commitOpen(generation));
        return;
      }

      // The scale variant needs the box it grows out of (checked above).
      setPose(panel, flipFrom(box as Box, layoutBox(panel)));

      const flight = animate(
        panel,
        { x: 0, y: 0, scaleX: 1, scaleY: 1 },
        OPEN_TIMING,
      );
      m.flight = flight;
      void flight.finished.then(() => commitOpen(generation));

      // The nav is the same element on both sides: it flies from the homepage
      // row into the drawer's row with the morph, on the drawer's own timing.
      void moveNav("reader", "flip", OPEN_TIMING);
    },
    [panelRef, reduce, commitOpen],
  );

  /**
   * Open this entry. `resume` is a close the visitor interrupted: the panel
   * grows from the box it is showing, and the content stays. `entry` is a
   * fresh one: it starts from whatever was clicked and its content arrives on
   * the reveal near the landing.
   */
  const enter = useCallback(
    (mode: "entry" | "resume", visual: Box | null = null) => {
      const m = machine.current;
      const entry = readEntry();
      m.hidden = false;
      m.entry = entry;
      originRef.current = entry.origin;

      // The close's inline pose (and its transparent end state) belongs to the
      // abandoned transition; this one starts from a measured box instead.
      const panel = panelRef.current;
      // A close interrupted inside its landing dissolve leaves the panel
      // part-transparent: carry that into the reopen and fade it back, instead
      // of snapping it opaque.
      const carried =
        mode === "resume" && panel ? parseFloat(getComputedStyle(panel).opacity) : 1;
      panel?.style.removeProperty("opacity");
      panel?.style.removeProperty("transform");

      historyRef.current.route = route;
      historyRef.current.popped = false;
      historyRef.current.prev = null;

      // A reopen brings the scrim back from where the close had it, not from
      // clear (the slide holds it at full for most of the close).
      const layer = panel?.closest<HTMLElement>(".wd-expand-layer");
      const backdrop = layer?.querySelector<HTMLElement>(".wd-expand-backdrop");
      if (layer && backdrop && mode === "resume" && drawerVariant() === "slide") {
        layer.style.setProperty(
          "--wd-scrim-in-from",
          getComputedStyle(backdrop).opacity,
        );
      } else {
        layer?.style.removeProperty("--wd-scrim-in-from");
      }

      const generation = commit(
        "opening",
        mode === "entry" ? "pending" : "on",
      );
      const box =
        visual ??
        (entry.origin && laidOut(entry.origin)
          ? toBox(entry.origin.getBoundingClientRect())
          : null);

      flyOpen(generation, box ? drawerBox(box) : null, mode);

      if (panel && carried < 0.99) {
        void animate(
          panel,
          { opacity: [carried, 1] },
          { duration: FADE_S, ease: "easeOut" },
        );
      }
    },
    [commit, flyOpen, panelRef, readEntry, route],
  );

  /**
   * A new entry arrived while the shell was closing or closed (a click during
   * the close flight, a route change back into `/work*`). The generation bump
   * abandons the close; a close still flying is resumed from the panel's
   * current box, a finished one opens from this entry's origin.
   */
  const reenter = useCallback(() => {
    const m = machine.current;
    const panel = panelRef.current;
    // The content phase of a sequenced close holds the panel at rest: it
    // resumes from its (full) box like a flight, not from the card.
    const flying =
      m.phase === "closing" &&
      (m.flight !== null ||
        panel?.closest<HTMLElement>(".wd-expand-layer")?.dataset.exit ===
          "content");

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

        m.flight?.stop();
        m.flight = null;
        m.closing = null;
        dropLanding();
        m.hidden = false;
        m.phase = "open";
        m.entry = readEntry();
        originRef.current = m.entry.origin;
        /* eslint-disable react-hooks/set-state-in-effect -- The router has just
           shown this tree; the drawer has to be at rest in this commit, before
           the route transition captures the new page. A timer or microtask
           would land after the snapshot. */
        setPhase("open");
        setReveal("settled");
        setRestoreToken((token) => token + 1);
        /* eslint-enable react-hooks/set-state-in-effect */
        markResting();
      } else {
        enter("entry");
      }
    } else if (resting && !restingRef.current) {
      restingRef.current = true;
      m.entry = readEntry();
      originRef.current = m.entry.origin;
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
    watchForHide,
  ]);

  // A resize mid-morph jumps to the end; after that the panel is pure CSS, so
  // the new viewport just reflows it and close measures the origin again.
  useEffect(() => {
    if (phase !== "opening") return;

    const onResize = () => machine.current.flight?.complete();
    window.addEventListener("resize", onResize);

    return () => window.removeEventListener("resize", onResize);
  }, [phase]);

  // A route change while the drawer is closed or closing is a re-entry that
  // never left `/work*` (the visitor came back before the close landed): the
  // new entry opens. Otherwise it is a navigation inside the drawer: count its
  // depth and record what the entry behind it is, for stepBack.
  useEffect(() => {
    const history = historyRef.current;
    if (history.route === route) return;

    const m = machine.current;

    if (m.phase === "closing" || m.phase === "closed") {
      reenter();
      return;
    }

    const previous: "index" | "study" =
      isSectionRoot(history.route) ? "index" : "study";

    history.route = route;
    history.prev = previous;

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
    else router.push(`/${section}`);
  }, [router]);

  /**
   * The live box of what the drawer grew out of, resolved again at close. The
   * element recorded at open may have gone, or been hidden by a resize across
   * the stacked/carousel breakpoint; a card that is on screen now wins, then the
   * nav's capsule. Nothing means the close takes the scale-and-fade path rather
   * than collapsing the panel into a zero-size point.
   */
  /** The card the flight lands on, when it lands on a card (not the capsule). */
  const landingCard = useCallback((): HTMLElement | null => {
    const entry = machine.current.entry;

    if (
      entry.kind !== "capsule" &&
      entry.origin &&
      entry.origin.isConnected &&
      laidOut(entry.origin)
    ) {
      return entry.origin;
    }

    const again = findOrigin(slug);

    return again && again !== capsuleElement() && laidOut(again) ? again : null;
  }, [slug]);

  const originBox = useCallback((): Box | null => {
    const entry = machine.current.entry;

    if (entry.origin && laidOut(entry.origin)) {
      const box =
        entry.kind === "capsule"
          ? capsuleBox()
          : toBox(entry.origin.getBoundingClientRect());

      return box ? drawerBox(box) : null;
    }

    const again = findOrigin(slug);
    if (!again || !laidOut(again)) return null;

    const box =
      again === capsuleElement()
        ? capsuleBox()
        : toBox(again.getBoundingClientRect());

    return box && box.width > 0 && box.height > 0
      ? drawerBox(box)
      : null;
  }, [slug]);

  /**
   * Browser Back out of the drawer. The router owns the commit — by the time a
   * popstate lands the URL has already left `/work*` and React is about to
   * unmount the panel — so the reverse morph runs on a copy: the layer is
   * cloned while it is still on screen, the copy flies to the origin (or fades
   * and shrinks when there is none), and the real tree goes as it must.
   *
   * Resolves when the copy is gone (or at the cap), so a Navigation API
   * interception can hold the route until the flight has played.
   */
  const playBackExit = useCallback((): Promise<void> => {
    const m = machine.current;
    if (m.phase !== "open" && m.phase !== "opening") return Promise.resolve();

    const panel = panelRef.current;
    const layer = panel?.closest<HTMLElement>(".wd-expand-layer");
    if (!panel || !layer || layer.dataset.exitGhost !== undefined) {
      return Promise.resolve();
    }

    const copy = snapshotElement(layer);
    const copyPanel = copy.querySelector<HTMLElement>(".wd-reader-panel");
    if (!copyPanel) return Promise.resolve();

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
      revealLanding();
      finish();
    };
    // The same choreography as the real close (close-choreography.ts): the copy
    // is only a picture of the drawer, so the plan, the content stage, the
    // flight, the nav and the landing are the one procedure. The scrim starts
    // where the live one is, so a Back during the open does not jump it.
    const plan = planClose({
      reduce,
      hasLayer: true,
      opening: m.phase === "opening",
      slideFrom: slideStart(panel, m.phase),
    });
    if (plan.slideFrom !== null) copy.dataset.motion = "slide";
    seedScrim(layer, copy);
    const cap = window.setTimeout(remove, closeCapMs(plan));

    const fly = () => {
      const box = reduce || plan.slideFrom !== null ? null : originBox();
      const { flight } = startFlight({
        panel: copyPanel,
        plan,
        box,
        layout: layoutBox(copyPanel),
        landingCard: box ? landingCard() : null,
      });

      void flight.finished.then(remove, remove).catch(() => undefined);
    };

    void stageContent(copy, plan).then(() => {
      fly();
    });

    return gone;
  }, [landingCard, originBox, panelRef, reduce]);

  // Navigation is the route's own signal, and the only one that fires for a
  // same-URL push (clicking Work while already on /work), which never changes
  // the pathname. A traversal leaving /work* flies the ghost; a navigation
  // into /work* while the drawer is not open is the visitor coming back.
  useEffect(() => {
    const navigation = (window as unknown as { navigation?: NavigationApi })
      .navigation;

    if (!navigation) return;

    function onNavigate(event: NavigationEvent) {
      if (event.defaultPrevented) return;

      const destination = new URL(event.destination.url);
      const m = machine.current;

      if (!isDrawerPath(destination.pathname)) {
        if (event.navigationType !== "traverse" || !event.canIntercept) return;

        const exit = playBackExit();
        event.intercept({ handler: () => exit });
        return;
      }

      if (m.phase === "opening" || m.phase === "open") return;

      // A different /work route re-renders the shell and the route effect
      // opens that entry; a same-URL push fires no route change at all, so it
      // is handled here. The event runs inside the router's own history write
      // (Next syncs history from an insertion effect), where a React update is
      // not allowed: let the commit finish first.
      if (destination.pathname !== window.location.pathname) return;

      queueMicrotask(() => {
        const current = machine.current;
        if (current.phase === "opening" || current.phase === "open") return;
        if (!isDrawerPath(window.location.pathname)) return;

        reenter();
      });
    }

    navigation.addEventListener("navigate", onNavigate);

    return () => navigation.removeEventListener("navigate", onNavigate);
  }, [playBackExit, reenter]);

  // Without the Navigation API there is no event for a same-URL push, so the
  // click itself is the signal: a link back to this exact entry, while the
  // drawer is closing, is the visitor reopening it. (A link to a different
  // /work route re-renders the shell, and the route effect opens that entry.)
  // The API is left as the only path where it exists.
  useEffect(() => {
    if ((window as unknown as { navigation?: unknown }).navigation) return;

    function onClick(event: MouseEvent) {
      if (event.button !== 0) return;
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
        return;
      }

      const target = event.target;
      if (!(target instanceof Element)) return;

      const link = target.closest<HTMLAnchorElement>(DRAWER_LINK_SELECTOR);
      if (!link) return;

      const m = machine.current;
      // Closing, or closed but still on screen while a slow (or lost) route
      // exit lands: either way this click is the re-entry.
      const closedOnScreen = m.phase === "closed" && !m.hidden;
      if (m.phase !== "closing" && !closedOnScreen) return;
      if (link.getAttribute("href") !== window.location.pathname) return;

      reenter();
    }

    document.addEventListener("click", onClick, true);

    return () => document.removeEventListener("click", onClick, true);
  }, [reenter]);

  /**
   * Play the reverse morph, then settle closed and ask the route to leave. The
   * shell is off the screen when the flight ends, whatever the router does
   * next: a slow exit lands later, a cancelled one never does, and only a real
   * re-entry signal (a click, or the route coming back) opens it again.
   */
  const close = useCallback(() => {
    const m = machine.current;

    if (m.closing) return m.closing;
    // A hidden shell cannot close: it is not on screen, and the next show opens
    // the new entry. (Its effects are unmounted, so nothing can call this, but
    // the state machine should not depend on that.)
    if (m.hidden) return Promise.resolve();
    if (m.phase !== "opening" && m.phase !== "open") return Promise.resolve();

    const panel = panelRef.current;
    const layer = panel?.closest<HTMLElement>(".wd-expand-layer") ?? null;

    // Decided once, from the state the close starts in (close-choreography.ts):
    // a close that interrupts the open has no rest pose to hold. The scrim is
    // read before the phase flips, while the open's own fade is still running.
    const plan = planClose({
      reduce,
      hasLayer: layer !== null,
      opening: m.phase === "opening",
      slideFrom: panel ? slideStart(panel, m.phase) : null,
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
        if (!live) return;
      }

      // Stage 2: the flight. The carousel settles, and the origin is measured,
      // as it starts; the panel, the nav and the landing card start together.
      announceOverlayClosing();
      const box =
        plan.reduce || plan.slideFrom !== null ? null : originBox();
      const started = startFlight({
        panel,
        plan,
        box,
        layout: layoutBox(panel),
        landingCard: box ? landingCard() : null,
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
      revealLanding();

      // Ask the route to leave. A slow exit lands whenever the router gets
      // there; a cancelled one leaves the route here.
      if (isDrawerPath(window.location.pathname)) {
        // The in-app drawer steps back to the homepage entry in one go: every
        // navigation inside it pushed its own entry above that one. A direct
        // load is the document's own entry and is replaced instead, so Back
        // cannot reopen the drawer.
        if (!m.entry.inApp) {
          router.replace("/");
        } else if (m.entry.depth > 0) {
          window.history.go(-(m.entry.depth + 1));
        } else {
          router.back();
        }
      }

      // The close is over on screen, so settle it: closed and off the screen,
      // with the page released, whether the exit lands now, later, or never.
      // Nothing here may reopen it - only a real re-entry signal (a click, or
      // the route coming back) does that. The layer stays laid out (it is
      // hidden by `visibility`, not `display`) so the next open's FLIP still
      // measures the panel.
      commit("closed");
    })();

    m.closing = closing;

    return closing;
  }, [commit, landingCard, originBox, panelRef, reduce, router]);

  return { phase, reveal, close, stepBack, originRef, restoreToken };
}
