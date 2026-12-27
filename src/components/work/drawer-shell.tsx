"use client";

import { useReducedMotion } from "motion/react";
import { usePathname } from "next/navigation";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { MouseEvent as ReactMouseEvent, ReactNode } from "react";
import { SmoothScroll } from "@/components/motion/smooth-scroll";
import {
  layerArrived,
  pressedOutside,
  pressThrough,
} from "@/components/overlay/press";
import { navigatingByKeyboard } from "@/components/nav/input-modality";
import {
  DOCK_SELECTOR,
  registerReaderClose,
} from "@/components/nav/nav-flight";
import { BeforeSwap } from "./before-swap";
import { DrawerActionsProvider, useEscToClose } from "./drawer-actions";
import { DrawerRestoreContext } from "./drawer-restore-context";
import { CLOSE } from "./close-choreography";
import { DRAWER_TITLE_ID } from "./drawer-title";
import {
  capsuleElement,
  drawerSectionOf,
  navItemElement,
  laidOut,
  visibleCard,
  useDrawerMorph,
} from "./use-morph";
import {
  trackScrollOffsets,
  snapshotElement,
  writeScrollOffsets,
} from "./view-snapshot";
import { useOverlayBehaviour } from "./use-overlay-behaviour";
import { isDrawerPath } from "@/lib/drawer-routes";
// The panel's own timing tokens: every route needs them, not only the pages
// whose content happens to import this sheet (entrance.test.ts).
import "./entrance.css";
import "./drawer-shell.css";

/**
 * One view inside the panel: the route it belongs to and the children it was
 * rendered with. Held as a snapshot so a swap always paints two distinct views.
 */
type DrawerEntry = { key: string; node: ReactNode };

/** How long after a step-back lands its burst of Esc presses stops counting. */
const ESC_BURST_MS = 350;

/**
 * The one drawer: `/work` and every `/work/<slug>` are this panel.
 *
 * It is the project reader's shell, generalised. The panel, the inset, the
 * radius, the shadow, the backdrop, the nav flight and both FLIPs are exactly
 * the reader's (`reader.css`, `use-morph.ts`); what changes is the content.
 * Switching a study, or stepping back to the index, cross-fades the content
 * inside a panel that does not move.
 *
 * One instance serves every `/work*` URL because the routes share this segment:
 * the pages below swap, the shell does not. A direct load arrives with the
 * panel already in the document, open at rest.
 */
/** A study handing the drawer back to the index (breadcrumb, Esc, Back). */
function leavesStudyForIndex(from: string, to: string): boolean {
  const section = studySection(from);

  return section !== null && to === section;
}

/** The section root a study route belongs to (`/play/x` -> `/play`), or null. */
function studySection(pathname: string): string | null {
  const match = /^\/(work|play)\/./.exec(pathname);

  return match ? `/${match[1]}` : null;
}

/**
 * Take focus off whatever is inside `view`, before the router swaps it out.
 *
 * Removing the focused element from the document makes the browser run a
 * synchronous style update to settle focus, in the middle of React's commit and
 * before the new view is in place; the new view is then styled and laid out a
 * second time. Releasing focus one step earlier (the click, the Esc) leaves a
 * single style pass for the frame's own rendering update. The shell moves
 * focus to the incoming title once it has landed (`focusTitle`).
 */
function releaseFocusIn(view: HTMLElement | null): void {
  const active = document.activeElement;

  if (view && active instanceof HTMLElement && view.contains(active)) {
    active.blur();
  }
}

export function DrawerShell({
  children,
  resting = false,
  restoreOnShow,
}: {
  children: ReactNode;
  resting?: boolean;
  /** A full-screen route is returning to a drawer that was already open. */
  restoreOnShow?: () => boolean;
}) {
  const pathname = usePathname();
  const section = studySection(pathname);
  const slug = section ? pathname.slice(section.length + 1) : null;
  const onIndex = slug === null;
  const panelRef = useRef<HTMLDivElement | null>(null);
  // The nav section on screen, kept past the close: by the time focus returns
  // the router may already read `/`, but the item to land on is still the one
  // for the section that was closed (/work, /play or /about).
  const navSectionRef = useRef<string | null>(null);
  useEffect(() => {
    navSectionRef.current = drawerSectionOf(pathname) ?? navSectionRef.current;
  }, [pathname]);
  const {
    phase,
    reveal,
    close,
    stepBack,
    isLeaving,
    closingFor,
    restoreToken,
  } = useDrawerMorph(panelRef, {
    route: pathname,
    resting,
    restoreOnShow,
  });
  const reduce = useReducedMotion() ?? false;

  // The view on screen (its route and the children it was rendered with), plus
  // the copy a swap leaves behind. The copy is a DOM snapshot, not a re-render:
  // the page under this layout is a router slot that paints the new route's
  // content in place, so re-rendering the old element would freeze nothing.
  const [view, setView] = useState<DrawerEntry>({
    key: pathname,
    node: children,
  });
  const [enteringKey, setEnteringKey] = useState<string | null>(null);
  /** The incoming view follows a study's exit: its entrance waits for it. */
  const [holdEntrance, setHoldEntrance] = useState(false);
  /** The view that landed under a close still running: held out of sight. */
  const [lateKey, setLateKey] = useState<string | null>(null);
  const viewRef = useRef<HTMLDivElement | null>(null);
  const stackRef = useRef<HTMLDivElement | null>(null);
  const exitRef = useRef<{
    key: string;
    copy: HTMLElement | null;
    scroll: number[];
  } | null>(null);

  // A pathname change is a content swap: keep the view that is on screen and
  // let the new one fade in under it. This is a *cross*-fade — the two views
  // overlap, the panel keeps its box, and no frame is empty. AnimatePresence in
  // mode="wait" could not do it here: the exiting child was the same router
  // slot, so the new study painted at opacity 1, faded out over 160ms, left the
  // panel empty, then faded back in. Adjusting state during render is React's
  // documented pattern for derived state; the DOM copy itself is taken by the
  // layout-effect cleanup below, before the next view paints.
  if (view.key !== pathname) {
    setView({ key: pathname, node: children });
    setEnteringKey(pathname);
    setHoldEntrance(leavesStudyForIndex(view.key, pathname) && !reduce);
    setLateKey(phase === "closing" ? pathname : null);
  } else if (lateKey !== null && phase !== "closing") {
    setLateKey(null);
  }

  // The swap effects below fire on `view.key` alone; the route and the motion
  // preference they read at that moment travel in a ref, declared first so it
  // is current when they run.
  const latest = useRef({ pathname, reduce });
  useLayoutEffect(() => {
    latest.current = { pathname, reduce };
  });

  // Copy the view that is about to go while it is still in the document, as Back
  // does (use-morph.ts): mid-entrance, the copy shows what the view showed.
  const copyRef = useRef<HTMLElement | null>(null);
  const copyLeaving = useCallback((nextKey: string) => {
    const leaving = viewRef.current;
    copyRef.current =
      leaving && isDrawerPath(nextKey) ? snapshotElement(leaving) : null;
  }, []);

  // Hand that copy over, and remember where the view was scrolled.
  //
  // The cleanup runs after React has already detached the old view (measured:
  // `element.isConnected` is false, and a detached scroller reports 0), so the
  // offsets cannot be read at swap time. They are tracked while the view is
  // live instead: a capture listener picks up scrolls from the reader's or the
  // index's own scroll box, and the last values travel with the copy.
  useLayoutEffect(() => {
    const element = viewRef.current;
    if (!element) return;

    // One `scrollTop` read per scroll event, no DOM query: see
    // trackScrollOffsets. The array is composed once, at swap time.
    const tracker = trackScrollOffsets(element);

    return () => {
      tracker.stop();

      const copy = copyRef.current;
      copyRef.current = null;
      if (!copy) return;

      // Only a swap between drawer views (the index, a study, a section
      // panel) gets a copy. The drawer closing, or the shell being hidden
      // after it closed, is not a swap: a copy left behind then would fade
      // over the next open, from a view the visitor has already left.
      if (!isDrawerPath(window.location.pathname)) return;

      // Same route means the drawer itself is going; there is no second view to
      // fade against.
      if (window.location.pathname === view.key) return;

      exitRef.current = {
        key: view.key,
        copy,
        scroll: tracker.read(),
      };
    };
  }, [view.key]);

  // The copy is placed after the commit and fades out on its own clock; the
  // incoming view's fade is the `data-enter` animation in the stylesheet.
  useLayoutEffect(() => {
    const exit = exitRef.current;
    exitRef.current = null;

    const stack = stackRef.current;
    const copy = exit?.copy;

    if (!stack || !copy) return;

    // A study leaving for the index exits on its own beat (drawer-shell.css),
    // timed by the stylesheet; every other swap keeps the plain fade below.
    const { pathname, reduce } = latest.current;
    const toIndex = leavesStudyForIndex(exit.key, pathname) && !reduce;

    // Under a close the old view is already on its way out: the copy carries
    // that exit on from the moment it has reached, or there is nothing left of
    // it to show (reduced motion fades the panel instead).
    const elapsed = closingFor();
    if (elapsed !== null && (reduce || elapsed >= CLOSE.contentMs)) return;
    if (elapsed !== null) {
      copy.style.setProperty("--wd-exit-delay", `${-Math.round(elapsed)}ms`);
    }

    const byStylesheet = toIndex || elapsed !== null;
    const leave = elapsed !== null ? "late" : toIndex ? "index" : "";
    copy.setAttribute("data-leave", leave);
    stack.append(copy);
    // Only now does the copy have a layout box, so this is the first moment a
    // scroll offset can be written without the browser clamping it to 0. It
    // runs in a layout effect, before the frame paints, so the copy never shows
    // its top for a frame.
    writeScrollOffsets(copy, exit.scroll);

    // From 1, or from where the view's own fade-in had got (freezeEntrance).
    const from = copy.style.opacity || 1;
    const fade = byStylesheet
      ? null
      : copy.animate([{ opacity: from }, { opacity: 0 }], {
          duration: 160,
          easing: "cubic-bezier(0.23, 1, 0.32, 1)",
          fill: "forwards",
        });

    const done = () => copy.remove();
    const timer = window.setTimeout(done, 600);
    const running = fade ? [fade] : [];
    const onEnd = (event: Event) => {
      if (event.target === copy) done();
    };

    if (fade) {
      void Promise.allSettled([fade.finished]).then(done);
    } else if (typeof copy.getAnimations !== "function") {
      // No animation engine (a test DOM): nothing will run, nothing to wait for.
      done();
    } else {
      // Such an exit is the stylesheet's animation on the copy itself. Wait
      // for its end event: `copy.getAnimations()` would flush style
      // synchronously, in the middle of the commit (about 100ms at 4x CPU). The
      // timer above is the backstop.
      copy.addEventListener("animationend", onEnd);
      copy.addEventListener("animationcancel", onEnd);
    }

    return () => {
      window.clearTimeout(timer);
      copy.removeEventListener("animationend", onEnd);
      copy.removeEventListener("animationcancel", onEnd);
      for (const animation of running) animation.cancel();
      done();
    };
  }, [closingFor, view.key]);

  /**
   * A step-back starts a route change; bursty presses (Esc, the backdrop, the
   * back link) during it must not each start another one, and the burst's tail
   * must not close the drawer the moment the index lands. A guard holds until
   * the route is the index, then a short window swallows the rest of the same
   * burst; a fresh press after it counts normally. What the tail of a double
   * click or tap lands on is not decided here: press.ts drops it for every
   * layer.
   */
  const steppingRef = useRef(false);
  const stepLandedAt = useRef(Number.NEGATIVE_INFINITY);
  const wasOnIndex = useRef(onIndex);

  // A layout effect: the window is open before the index takes its first click.
  useLayoutEffect(() => {
    if (onIndex && !wasOnIndex.current) stepLandedAt.current = Date.now();

    wasOnIndex.current = onIndex;
    // Any landing ends the step, not only the index: one overtaken by another
    // tap (a next study) must not leave the back link dead on that page.
    steppingRef.current = false;
  }, [onIndex, pathname]);

  // A step-back that a close overtook never lands on the index: let go of its
  // guard, or Esc stays dead in the next study this shell opens.
  useEffect(() => {
    if (phase === "closed") steppingRef.current = false;
  }, [phase]);

  const requestStepBack = useCallback(() => {
    if (steppingRef.current) return;

    steppingRef.current = true;
    releaseFocusIn(viewRef.current);
    stepBack();
  }, [stepBack]);

  const requestExit = useCallback(() => {
    // Already on the way out: there is no study left to step back from, only
    // the close to join.
    if (isLeaving()) {
      void close();
      return;
    }

    if (!onIndex) {
      requestStepBack();
      return;
    }

    // A project steps back to the index first; a press in the same burst does
    // not also close it.
    if (Date.now() - stepLandedAt.current < ESC_BURST_MS) return;

    void close();
  }, [close, isLeaving, onIndex, requestStepBack]);

  // A press on the panel is never a press on the scrim behind it. The panel's
  // content is inert until it lands (no hover may start under a moving page), so
  // the browser hands a press on it to the scrim, which used to close the drawer
  // that was opening. It goes to what the visitor saw there instead.
  const contentRef = useRef<HTMLDivElement | null>(null);
  const onScrimClick = useCallback(
    (event: ReactMouseEvent) => {
      if (pressedOutside(event, panelRef.current)) requestExit();
      else pressThrough(event.nativeEvent, contentRef.current);
    },
    [panelRef, requestExit],
  );

  // A press held across the landing begins on the scrim and ends on the content:
  // the browser gives its click to the layer, the element both share.
  useEffect(() => {
    const layer = contentRef.current?.parentElement;
    if (!layer) return;

    const onClick = (event: MouseEvent) => {
      if (event.target !== layer) return;
      if (pressedOutside(event, panelRef.current)) return;
      pressThrough(event, contentRef.current);
    };

    layer.addEventListener("click", onClick);

    return () => layer.removeEventListener("click", onClick);
  }, [panelRef]);

  // Every page of the drawer arrives a route change after the click that asked
  // for it.
  useLayoutEffect(() => {
    layerArrived();
  }, [view.key]);

  // A link click inside the view starts a swap: release its focus first (see
  // releaseFocusIn).
  useEffect(() => {
    const layer = panelRef.current;
    if (!layer) return;

    const onClick = (event: MouseEvent) => {
      if (
        event.target instanceof Element &&
        event.target.closest("a[href]") &&
        !event.defaultPrevented
      ) {
        releaseFocusIn(viewRef.current);
      }
    };

    layer.addEventListener("click", onClick);

    return () => layer.removeEventListener("click", onClick);
  }, [panelRef]);

  const guardEscape = useEscToClose(requestExit);
  useEffect(() => registerReaderClose(close), [close]);

  useOverlayBehaviour(panelRef, {
    // The shell owns the page while it is on screen: the lock and the inert
    // background are the phase, not separate latches. The homepage is inert
    // from the first frame of the open until the close flight has ended
    // (`closed`), so a keyboard or screen-reader user can never reach it
    // behind the moving drawer (pf-3x9.127). The drawer's own content stays
    // inert until it lands (below), and the nav is outside the home root.
    lockScroll: phase !== "closed",
    lockHome: phase !== "closed",
    // Ambient decoration (horizon shader and CSS loops, cosmic sky, faux-ui
    // scenes) keeps running through the open flight and the close flight and
    // holds only while the drawer rests landed over the page: the same
    // boundary as `hideHome`, so one phase decides "covered" for rendering as
    // well as for layout. The home is visible around and through both flights
    // (scrim 0.4, panel growing from a card), so freezing at their first frame
    // was a visible stop (pf-3x9.126). Held from the landing to the first frame
    // of the close, never while the panel moves. One flag, read by every
    // ambient layer (data-overlay-open).
    covered: phase === "open",
    // The home layer leaves style and layout only while the drawer rests over
    // it: the open flight grows from a measured card and the close flight lands
    // on one, so both need the page laid out (home-cover.ts).
    hideHome: phase === "open",
    // Focus goes back to the nav item of the section being closed (Work, Play
    // or About); the flight itself still lands on the Work capsule. The
    // route change can replace (or keep hidden) the page behind, so the return
    // is one frame late. With the nav's item off screen (under 768) it falls
    // back to the study's card, and never to the body.
    returnFocus: () => {
      // The ring shows only for a visitor moving by keyboard: WebKit matches
      // `:focus-visible` on every scripted focus, so a mouse close (Esc
      // included) would otherwise leave the nav's Work item ringed.
      const focusVisible = navigatingByKeyboard();

      requestAnimationFrame(() => {
        // Development Strict Mode runs this cleanup once on mount, with the
        // drawer still on screen; only a drawer that has really left gives
        // focus back. A closed drawer is kept, hidden, by the router, and the
        // Back exit's copy is only a picture of one.
        const onScreen = [
          ...document.querySelectorAll(
            ".wd-expand-layer:not([data-exit-ghost])",
          ),
        ].some((layer) => layer.getClientRects().length > 0);

        if (onScreen) return;

        // One rule for every section: the nav item that opens the section
        // being closed (Work, Play or About). Only /work has a study card to
        // fall back to; Home is the last resort, never the body.
        const item = navItemElement(navSectionRef.current) ?? capsuleElement();
        const target =
          (item && laidOut(item) ? item : null) ??
          (slug && navSectionRef.current === "/work"
            ? visibleCard(slug)
            : null) ??
          item ??
          document.querySelector<HTMLElement>(
            `${DOCK_SELECTOR} a[aria-label="Home"]`,
          );

        // `focusVisible` ships in Chromium, WebKit and Firefox but not yet in
        // TypeScript's DOM lib.
        const options: FocusOptions & { focusVisible: boolean } = {
          preventScroll: true,
          focusVisible,
        };

        target?.focus(options);
      });
    },
  });

  // The content's first heading takes focus when the drawer lands, and again
  // whenever the content swaps, so a keyboard user is never left on a node that
  // has just been unmounted (the outgoing copy is inert and about to go).
  const focusTitle = useCallback(() => {
    requestAnimationFrame(() => {
      panelRef.current
        ?.querySelector<HTMLElement>(`#${DRAWER_TITLE_ID}`)
        ?.focus({ preventScroll: true });
    });
  }, [panelRef]);

  useEffect(() => {
    if (phase !== "open") return;

    focusTitle();
  }, [focusTitle, phase, view.key]);

  return (
    <div
      className="wd-expand-layer"
      data-phase={phase}
      data-reveal={reveal}
      data-view={onIndex ? "index" : "study"}
      // Each page is its own layer: a double-click that swaps it acts once.
      data-layer={view.key}
    >
      <BeforeSwap viewKey={view.key} onSwap={copyLeaving} />
      <SmoothScroll />
      <div
        className="wd-expand-backdrop"
        aria-hidden="true"
        // On the scrim itself: a phone aims a tap at what has a handler of its
        // own, and gave a tap here to the nearest link in the panel.
        onClick={onScrimClick}
      />

      <div
        ref={contentRef}
        className="wd-expand-content"
        inert={phase !== "open"}
      >
        <div
          ref={panelRef}
          className="wd-reader-panel"
          data-mode="overlay"
          role="dialog"
          // Deliberately not aria-modal: the one nav lives in the root layout,
          // at this panel's sibling, and must stay in the accessibility tree.
          // The homepage is inert and the focus trap holds, so the dialog is
          // modal in behaviour without telling screen readers to hide it.
          aria-labelledby={DRAWER_TITLE_ID}
        >
          <DrawerActionsProvider
            close={close}
            stepBack={requestStepBack}
            exit={requestExit}
            guardEscape={guardEscape}
          >
            <div className="wd-drawer-stack" ref={stackRef}>
              <div
                key={view.key}
                ref={viewRef}
                className="wd-drawer-view"
                data-enter={enteringKey === view.key ? "" : undefined}
                data-late={lateKey === view.key ? "" : undefined}
                data-hold={
                  enteringKey === view.key && holdEntrance ? "" : undefined
                }
                onAnimationEnd={(event) => {
                  if (event.animationName !== "wd-view-in") return;

                  setEnteringKey((key) => (key === view.key ? null : key));
                }}
              >
                <DrawerRestoreContext.Provider value={restoreToken}>
                  {view.node}
                </DrawerRestoreContext.Provider>
              </div>
            </div>
          </DrawerActionsProvider>
        </div>
      </div>
    </div>
  );
}
