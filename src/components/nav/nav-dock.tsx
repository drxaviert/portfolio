"use client";

import { usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { MouseEvent } from "react";
import type { animate as motionAnimate } from "motion/react";
import { HomeNav } from "@/components/home/home-nav";
import { HeadSlingshot } from "@/components/nav/head-slingshot-host";
import { useReducedMotion } from "@/components/home/use-reduced-motion";
import { carryFromStart } from "@/components/work/rise";
import { mq } from "@/lib/breakpoints";
import { isDrawerPath } from "@/lib/drawer-routes";
import { getDestination } from "@/lib/nav-destination";
import {
  SLOT_SELECTOR,
  getDockAnimate,
  hasReaderClose,
  registerNavDock,
  requestReaderClose,
} from "./nav-flight";
import type {
  NavCarry,
  NavDockState,
  NavFlightMode,
  NavFlightTiming,
} from "./nav-flight";
import {
  MORPH_CLOSE_S,
  MORPH_EASE,
  MORPH_OPEN_S,
} from "@/components/work/morph";
import { useNavAutohide } from "./nav-autohide";
import { NavMotionBlur, beginNavBlur, endNavBlur } from "./nav-motion-blur";
// Starts tracking keyboard navigation before the drawer's code has loaded.
import "./input-modality";
// Watches every press from the first one on: the first click of a double-click
// comes before the overlay it opens has loaded.
import "@/components/overlay/press";
import "./nav-dock.css";

/** Half of the 120ms reduced-motion crossfade. */
const FADE_S = 0.06;
const SNAP_PX = 0.5;
/** The satellite's exit after a phone dock's state change (orb-player.css). */
const LEAVE_MS = 120;

/**
 * A node's top in document space from layout alone. `offsetTop` ignores
 * transforms, so the entrance's first-frame rise does not read as a position:
 * the slot is still `translate: 0 7px` when the dock first measures it.
 */
function layoutTop(node: HTMLElement): number {
  let top = 0;
  let current: HTMLElement | null = node;

  while (current) {
    top += current.offsetTop;
    current = current.offsetParent as HTMLElement | null;
  }

  return top;
}

/**
 * The carry: one primitive for both directions. The nav's offset is a function
 * of the panel's live offset `y` from its rest and of nothing else, so the nav
 * has no timing of its own and always keeps the settled gap G to the panel's
 * top edge while carried. `span` is the full distance between the nav's two
 * rest spots (css px of the nav).
 *
 *   open  - y falls from above span to 0: the nav waits at its home until the
 *           edge reaches span, then rides it: offset from the reader rest
 *           `min(span, y)`.
 *   close - y rises from 0 (or from where an interrupted open left it): the nav
 *           rides it from the first frame until it is home, then stops dead
 *           while the panel runs on: offset from the home rest `min(0, y - span)`.
 *
 * The x and scale it also has to travel (nonzero only at the laptop widths)
 * follow the remaining distance `r`. When the panel flight settles, so does the nav.
 *
 * How it runs. The panel's flight is a Web Animation: y moves linearly in its
 * eased progress, and `min`/`clamp` of a linear function is piecewise linear
 * with one break. So the nav is a Web Animation too: the panel's own duration
 * and easing, keyframes at the break, started at the panel's current time. It
 * is composited, so a long task on the main thread (the drawer's content
 * rendering mid-flight) cannot stall it the way it stalled a requestAnimationFrame
 * loop that wrote the nav's transform each frame (pf-3x9.114). Until the
 * panel's animation exists (Motion starts it a tick after `animate()`), and for
 * a flight that is not a two-keyframe Web Animation, the frame loop carries it.
 */
function startCarry(
  el: HTMLElement,
  carry: NavCarry,
  from: {
    dir: "open" | "close";
    span: number;
    centerFull: number;
    scaleFull: number;
    zoom: number;
  },
): Flight & { finished: Promise<void>; position: () => number } {
  const { dir, span, centerFull, scaleFull, zoom } = from;
  // The panel's offset is in its own zoomed space; the nav's transform is in the
  // zoom of the state it is in now (the home state's zoom can differ).
  const toNav = carry.zoom / zoom;
  const offset = (y: number) =>
    dir === "open" ? Math.min(span, y) : Math.min(0, y - span);
  const pose = (ty: number) => {
    const r = Math.min(1, Math.max(0, Math.abs(ty) / span));

    return `translate(${(centerFull * r) / zoom}px, ${ty}px) scale(${1 + (scaleFull - 1) * r})`;
  };
  const position = () => offset(carry.edge() * toNav);
  let raf = 0;
  let nav: Animation | null = null;
  let settle: () => void = () => undefined;
  const finished = new Promise<void>((resolve) => {
    settle = resolve;
  });

  // The nav's Web Animation, from the panel's. Null when there is none yet.
  const ride = () => {
    const track = carry.track?.();
    const effect = track?.animation.effect;
    if (!track || !effect) return null;

    const { from: y0, to: y1 } = track;
    const a = y0 * toNav;
    const b = y1 * toNav;
    // Where the clamp changes: y reaches span.
    const knee = b === a ? NaN : (span - a) / (b - a);
    const offsets = knee > 0 && knee < 1 ? [0, knee, 1] : [0, 1];
    const timing = effect.getTiming();
    const animation = el.animate(
      offsets.map((offset_) => ({
        offset: offset_,
        transform: pose(offset(a + (b - a) * offset_)),
      })),
      {
        duration: timing.duration,
        delay: timing.delay,
        endDelay: timing.endDelay,
        easing: timing.easing,
        fill: "both",
      },
    );
    animation.playbackRate = track.animation.playbackRate;
    // Share the panel's start, not its current time: the nav may be built a
    // task after the panel's animation started, and a copied currentTime would
    // keep that lag for the whole flight (40ms behind at 4x CPU). A panel
    // animation still waiting for its first frame has no start yet; the nav
    // is waiting for the same frame.
    if (track.animation.startTime !== null) {
      animation.startTime = track.animation.startTime;
    }

    return animation;
  };

  const write = () => {
    el.style.transform = pose(position());
  };
  const loop = () => {
    nav = ride();
    if (nav) {
      // The animation owns the transform now; the inline pose it started from
      // is what it falls back to if it is ever cancelled.
      write();
      return;
    }
    write();
    raf = requestAnimationFrame(loop);
  };
  const stop = () => {
    cancelAnimationFrame(raf);
    // Hold the pose it reached: the caller takes the inline transform over (a
    // reversal re-measures it, a landing clears it).
    if (nav) {
      try {
        el.style.transform = pose(position());
      } catch {
        // The panel's flight is already gone; the inline pose stands.
      }
      nav.cancel();
      nav = null;
    }
    settle();
  };
  loop();
  void carry.until.then(stop, stop);

  return {
    stop,
    complete: stop,
    finished,
    position,
  };
}

type Flight = Pick<ReturnType<typeof motionAnimate>, "stop" | "complete">;

/**
 * The homepage's nav, and the drawer's, as one element. It lives in the root
 * layout, so a soft navigation never remounts it: hover Glide, the theme
 * toggle and the phase picker keep their state when the drawer opens.
 *
 * At rest on the home route it is placed absolutely over the empty slot the
 * home layout reserves (`[data-nav-slot]`), so the page looks and scrolls
 * exactly as before. In the reader it is fixed at the panel's nav position. On a
 * phone (`mq.phoneNav`) both are one bottom dock and nothing below runs. The
 * move between the two is a FLIP: measure where it appears, switch state,
 * compensate with a transform, then animate that transform to zero in sync with
 * the panel morph. Nothing here goes through React state per frame.
 */
export function NavDock() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const pathname = usePathname();
  // `/work` and every study in it are one drawer: the nav sits in its row for
  // all of them, and crosses that boundary once, not per URL.
  const readerRoute = isDrawerPath(pathname);
  // Read once: later pathname changes must not snap the nav while a flight or
  // the reader owns it. The live state is the DOM attribute, which the flights
  // write directly.
  const [initial] = useState<NavDockState>(() =>
    readerRoute ? "reader" : "home",
  );
  const stateRef = useRef<NavDockState>(initial);
  const flyingRef = useRef<Flight | null>(null);
  const alignHomeRef = useRef<(() => void) | null>(null);

  const fly = useCallback(
    async (
      to: NavDockState,
      mode: NavFlightMode,
      timing?: NavFlightTiming,
      carry?: NavCarry,
    ) => {
      const el = ref.current;
      if (!el) return;
      if (stateRef.current === to && !flyingRef.current) return;

      // The satellite reads this attribute, so its exit starts on the same
      // frame as the nav's return instead of waiting for the route change that
      // lands after the flight.
      if (to === "reader") {
        delete el.dataset.navLeaving;
      } else {
        el.dataset.navLeaving = "true";
      }

      // Nothing has loaded the reader in this document, so there is no motion to
      // fly with and no drawer to fly into: take the new place at once.
      const animate = getDockAnimate();
      if (!animate) {
        el.style.removeProperty("top");
        el.style.removeProperty("transform");
        el.style.removeProperty("transform-origin");
        el.style.removeProperty("opacity");
        el.dataset.navState = to;
        stateRef.current = to;
        if (to === "home") alignHomeRef.current?.();
        delete el.dataset.navLeaving;
        return;
      }

      // The phone dock is in one place in both states (nav-dock.css), so there
      // is nothing to fly and nothing to fade: the state changes under a nav
      // that stands still. A flight still running (the window was dragged
      // across the breakpoint) is let go first.
      if (window.matchMedia(mq.phoneNav).matches) {
        flyingRef.current?.stop();
        flyingRef.current = null;
        endNavBlur();
        for (const name of ["top", "transform", "transform-origin", "opacity"])
          el.style.removeProperty(name);
        el.dataset.navState = to;
        stateRef.current = to;
        if (to === "home") {
          window.setTimeout(() => {
            if (stateRef.current === "home") delete el.dataset.navLeaving;
          }, LEAVE_MS);
        }
        return;
      }

      const fromRect = el.getBoundingClientRect();
      flyingRef.current?.stop();
      flyingRef.current = null;

      if (mode === "fade") {
        const out = animate(
          el,
          { opacity: 0 },
          { duration: FADE_S, ease: "easeOut" },
        );
        flyingRef.current = out;
        await out.finished.catch(() => undefined);

        el.style.removeProperty("top");
        el.style.removeProperty("transform");
        el.style.removeProperty("transform-origin");
        el.dataset.navState = to;
        stateRef.current = to;

        const fadeIn = animate(
          el,
          { opacity: 1 },
          { duration: FADE_S, ease: "easeOut" },
        );
        flyingRef.current = fadeIn;
        await fadeIn.finished.catch(() => undefined);

        if (flyingRef.current !== fadeIn) return;
        flyingRef.current = null;
        delete el.dataset.navLeaving;
        if (to === "home") alignHomeRef.current?.();
        return;
      }

      // Switching state moves the element's CSS box; measure where it would
      // paint untransformed, then start from where it appears right now.
      //
      // The home dock is `zoom`ed by --home-fit; the reader dock is scaled by
      // --fit with the individual `scale` property (globals.css fit-scale rule,
      // origin 50% 0). The flight's inline `transform` composes with it
      // without a wrapper: per CSS the individual `scale` is applied after
      // `transform` and both share the transform-origin, which is the same
      // "50% 0" written below (and --fit-origin in nav-dock.css). So the flight
      // transform always lives inside the dock's scale or zoom, hence the /zoom
      // on the travel, where zoom is measured as rect width / offsetWidth and
      // is the same number for either mechanism. The measured boxes are still
      // carried as a scale so a width difference between states cannot snap.
      // A carried open needs the home row it rides from, measured while the dock
      // still has its aligned `top` and before it switches state.
      el.style.transform = "none";
      const homeRect =
        carry && to === "reader" && stateRef.current === "home"
          ? el.getBoundingClientRect()
          : null;
      el.style.removeProperty("top");
      el.style.removeProperty("transform-origin");
      // A carried close needs the reader's rest spot, not where the nav is now.
      const restRect =
        carry && to === "home" ? el.getBoundingClientRect() : null;
      el.dataset.navState = to;
      stateRef.current = to;
      const targetRect = el.getBoundingClientRect();
      const delta = fromRect.top - targetRect.top;
      const centerDelta =
        fromRect.left +
        fromRect.width / 2 -
        (targetRect.left + targetRect.width / 2);
      const scale =
        targetRect.width > 0 ? fromRect.width / targetRect.width : 1;
      // The dock is zoomed by --fit in both states now, so the measured
      // positions are painted pixels while the transform is written inside the
      // zoomed element. Divide the travel back into its coordinate space.
      const zoom = el.offsetWidth > 0 ? targetRect.width / el.offsetWidth : 1;
      const startTransform = `translate(${centerDelta / zoom}px, ${delta / zoom}px) scale(${scale})`;

      // Pin the first painted frame to the old box before starting; Motion's
      // first keyframe then continues from exactly where the switch left it.
      el.style.transformOrigin = "50% 0";
      el.style.transform = startTransform;

      const fallback: NavFlightTiming =
        to === "reader"
          ? { duration: MORPH_OPEN_S, ease: MORPH_EASE }
          : { duration: MORPH_CLOSE_S, ease: "easeIn" };

      const spec = timing ?? fallback;

      // The drawer carries the nav, both ways. Taken only when it starts
      // exactly where the rule puts it, so an interrupted or unusual start
      // falls back to the ordinary flight instead of jumping.
      let carried: ReturnType<typeof startCarry> | null = null;
      const k = carry ? carry.zoom / zoom : 1;
      if (carry && to === "reader" && homeRect) {
        // Open: the nav rides from the home row. The full span is home to the
        // drawer's row (not where the nav is now), so a rise that starts with
        // the nav already in the panel's top row, and a reopen mid-close, are
        // both carried from the first frame. Taken only when the nav starts
        // exactly where the rule puts it.
        const span = (homeRect.top - targetRect.top) / zoom;
        if (carryFromStart({ span, edge: carry.edge(), k, zoom, delta })) {
          carried = startCarry(el, carry, {
            dir: "open",
            span,
            centerFull:
              homeRect.left +
              homeRect.width / 2 -
              (targetRect.left + targetRect.width / 2),
            scaleFull:
              targetRect.width > 0 ? homeRect.width / targetRect.width : 1,
            zoom,
          });
        }
      } else if (carry && restRect && restRect.top < targetRect.top) {
        // Close: from the first frame the nav keeps the gap to the edge.
        const span = (targetRect.top - restRect.top) / zoom;
        const start = Math.min(0, carry.edge() * k - span) * zoom;
        if (Math.abs(start - delta) <= 1.5) {
          carried = startCarry(el, carry, {
            dir: "close",
            span,
            centerFull:
              restRect.left +
              restRect.width / 2 -
              (targetRect.left + targetRect.width / 2),
            scaleFull:
              targetRect.width > 0 ? restRect.width / targetRect.width : 1,
            zoom,
          });
        }
      }

      const flight: Flight =
        carried ??
        animate(
          el,
          { transform: [startTransform, "translate(0px, 0px) scale(1)"] },
          spec,
        );
      flyingRef.current = flight;

      // Rides the flight from its first painted frame to the moment it settles:
      // it reads the bar's live velocity and paints a Y blur, and never changes
      // the flight itself. Started after `animate` so the first read already
      // includes the flight's own starting transform, and the state switch just
      // before it does not read as a frame of travel.
      beginNavBlur(
        el,
        spec.duration,
        carried ? () => carried.position() * zoom : undefined,
      );

      // A resize mid-flight lands the move, the way the panel's morph does.
      const finish = () => flight.complete();
      window.addEventListener("resize", finish);
      await (
        carried
          ? carried.finished
          : (flight as ReturnType<typeof motionAnimate>).finished
      ).catch(() => undefined);
      window.removeEventListener("resize", finish);

      // An interrupted flight must not take the blur off its successor.
      if (flyingRef.current !== flight) return;

      flyingRef.current = null;
      endNavBlur();
      el.style.removeProperty("transform");
      el.style.removeProperty("transform-origin");
      delete el.dataset.navLeaving;
      if (to === "home") alignHomeRef.current?.();

      // Motion writes the final keyframe as an inline style on the frame after
      // `finished` resolves; clear it again so no identity transform lingers.
      requestAnimationFrame(() => {
        if (!flyingRef.current) {
          el.style.removeProperty("transform");
          el.style.removeProperty("transform-origin");
        }
      });
    },
    [],
  );

  const toReader = useCallback(
    (mode: NavFlightMode, timing?: NavFlightTiming, carry?: NavCarry) =>
      fly("reader", reduce ? "fade" : mode, timing, carry),
    [fly, reduce],
  );
  const toHome = useCallback(
    (mode: NavFlightMode, timing?: NavFlightTiming, carry?: NavCarry) =>
      fly("home", reduce ? "fade" : mode, timing, carry),
    [fly, reduce],
  );

  useLayoutEffect(
    () => registerNavDock({ toReader, toHome }),
    [toReader, toHome],
  );

  // The CSS formula mirrors the home layout; this keeps the placement exact by
  // reading the slot itself, and corrects the CSS if the two ever drift.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;

    const align = () => {
      const slot = document.querySelector<HTMLElement>(SLOT_SELECTOR);
      if (!slot || stateRef.current !== "home" || flyingRef.current) return;
      // The phone dock is fixed to the viewport (nav-dock.css): there is no slot
      // top to follow. An inline top from a wider window would move it.
      if (getComputedStyle(el).position === "fixed") {
        el.style.removeProperty("top");
        return;
      }

      const slotTop = layoutTop(slot);
      const navTop = layoutTop(el);

      if (Math.abs(slotTop - navTop) > SNAP_PX) {
        el.style.top = `${slotTop}px`;
      }
    };

    alignHomeRef.current = align;
    align();
    window.addEventListener("resize", align);

    return () => {
      alignHomeRef.current = null;
      window.removeEventListener("resize", align);
    };
  }, []);

  // Leaving the reader without a flight (browser Back, a direct load's logo)
  // still has to put the nav back over the home slot.
  useEffect(() => {
    if (readerRoute || stateRef.current === "home") return;

    // A Back exit's ghost owns the nav: the close choreography flies it home
    // with the ghost panel (use-morph.ts playBackExit -> startFlight), on the
    // same timing, and holds it still through the content stage. This is only
    // the fallback for a ghost that never got to fly (a stalled frame loop).
    if (document.querySelector("[data-exit-ghost]")) {
      const fallback = window.setTimeout(() => {
        if (stateRef.current !== "home" && !flyingRef.current) {
          void fly("home", "fade");
        }
      }, 1500);

      return () => window.clearTimeout(fallback);
    }

    void fly("home", "fade");
  }, [readerRoute, fly]);

  // Entering one without an open morph (browser Forward restores a study entry
  // without remounting the panel) still has to put the nav in the drawer: the
  // morph is the only other thing that moves it there. A normal open has already
  // set the state by the time this runs, so it is a no-op there.
  useEffect(() => {
    if (!readerRoute || stateRef.current === "reader") return;

    void toReader("flip");
  }, [readerRoute, toReader]);

  // Capture, not bubble: Next's Link starts routing in its own click handler,
  // which would otherwise outrun the motions below.
  function onClickCapture(event: MouseEvent<HTMLDivElement>) {
    if (event.defaultPrevented || event.button !== 0) return;

    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) {
      return;
    }

    const target = event.target as Element;
    const logo = target.closest('a[href="/"]');

    // On the homepage the logo is the page already on screen. Keep it a no-op
    // link: no new history entry, and no scroll jump for a visitor who clicks
    // the orb while scrolled down. While another page is on its way it is not a
    // no-op: the router takes it, and the later tap wins.
    if (pathname === "/" && logo) {
      if ((getDestination() ?? "/") !== "/") return;

      event.preventDefault();
      return;
    }

    // In the drawer the logo is the way home: it closes the whole drawer, with
    // the reverse morph, instead of navigating behind it. "Work" is the drawer's
    // own section: from a study it goes to the index (a normal link, which the
    // shell cross-fades), and on the index it is the page already on screen.
    // A second tap while it closes (the nav is home by then, the route is not)
    // joins that close.
    if (stateRef.current === "reader" || readerRoute) {
      if (!logo) return;
      if (!hasReaderClose()) return;

      event.preventDefault();
      event.stopPropagation();
      requestReaderClose();
    }
  }

  useNavAutohide(ref, pathname);

  // The dock is the site's nav; the /dev prototype routes draw their own
  // chrome, and the dock's reader rules would cover their corners (T16 M3).
  const devRoute = pathname.startsWith("/dev");
  if (devRoute) return null;

  return (
    <>
      <NavMotionBlur />
      {/* The slingshot host IS the dock element (one div), so `.wd-nav-dock >
          nav` still matches. The dock persists in the root layout, so one
          instance serves every route and a head left away stays away. */}
      <HeadSlingshot
        hostRef={ref}
        className="wd-nav-dock"
        data-nav-dock=""
        data-layer="nav"
        data-nav-state={initial}
        onClickCapture={onClickCapture}
      >
        <HomeNav />
      </HeadSlingshot>
    </>
  );
}
