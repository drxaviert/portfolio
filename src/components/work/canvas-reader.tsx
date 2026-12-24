"use client";

import { useReducedMotion } from "motion/react";
import dynamic from "next/dynamic";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { readCanvasReturn } from "@/components/canvas/return-memory";
import type { BreathSettings } from "@/components/canvas/breathing";
import { EXIT, escapeDecision } from "@/components/canvas/exit";
import type { HoverSettings } from "@/components/canvas/hover";
import type {
  CanvasItem,
  InfiniteCanvasHandle,
  LensSettings,
} from "@/components/canvas/infinite-canvas";
import type { Box } from "@/components/work/morph";
import type { WorkMeta } from "@/lib/work";
import { markPerf, perfEnabled } from "@/components/canvas/perf";
import { RingHoverPointer } from "@/components/home/ring-pointer";
import { RingLayers } from "@/components/home/ring-hover";
import { Breadcrumb } from "./breadcrumb";
import { useDrawerActions } from "./drawer-actions";
import { DRAWER_TITLE_ID } from "./drawer-title";
import "@/components/home/ring-hover.css";
import "./canvas-reader.css";

/**
 * The canvas (three.js) and the viewer load as their own chunks, so the
 * drawer's route prefetch does not pull three.js in. Both are client-only.
 * PerfHud is dev-only: the `NODE_ENV` test folds to false in a production
 * build, so its dynamic import never survives it.
 */
const InfiniteCanvas = dynamic(
  () =>
    import("@/components/canvas/infinite-canvas").then((m) => m.InfiniteCanvas),
  { ssr: false },
);
const FocusViewer = dynamic(
  () => import("@/components/canvas/focus-viewer").then((m) => m.FocusViewer),
  { ssr: false },
);
const PerfHud =
  process.env.NODE_ENV !== "production"
    ? dynamic(() =>
        import("@/components/canvas/perf-hud").then((m) => m.PerfHud),
      )
    : null;

const LOCKED_LENS: LensSettings = {
  mode: "globe",
  strength: 0.23,
  boost: 0.3,
  vignette: 0.25,
};

const LOCKED_BREATH: BreathSettings = {
  amplitude: 0.06,
  periodMs: 5000,
};

const LOCKED_HOVER: HoverSettings = {
  scale: 1.08,
};

type ViewerState = {
  index: number;
  startAt?: number;
  openRect?: Box;
  /** The media is the focused WebGL plane; the viewer is chrome only. */
  canvasOwned?: boolean;
  /** Mounted already open, on a return to the canvas (pf-h2p.67). */
  restored?: "canvas" | "slide";
};

/** The viewer the canvas was left with, if a work was open full screen. */
function returnedViewer(items: CanvasItem[]): ViewerState | null {
  const open = readCanvasReturn()?.open;
  if (!open) return null;

  const index = items.findIndex((item) => item.key === open.key);
  if (index < 0) return null;

  return {
    index,
    canvasOwned: true,
    restored: open.slide ? "slide" : "canvas",
  };
}

/** The Navigation API, where the browser has it (not in TS's DOM lib yet). */
type TraverseEvent = Event & {
  navigationType: string;
  cancelable: boolean;
  destination: { url: string; key: string };
};

type NavigationLike = EventTarget & {
  traverseTo: (key: string) => { finished: Promise<unknown> };
};

/**
 * How the reader is leaving: the grid's per-tile fade, the open tile's fade
 * (viewer up), a plain fade when the canvas cannot play either (no WebGL), or
 * the pills' quick exit: the content layers fade and defocus, the background stays.
 */
type Leaving = "canvas" | "viewer" | "fade" | "quick";

/** The chrome leaves first, accelerating: it is going, not arriving. */
const CHROME_OUT_EASE = "cubic-bezier(0.55, 0, 1, 0.45)";
/** The tile fade's ease-in, the /work title exit curve (exit.ts easeFade). */
const TILE_FADE_EASE = "cubic-bezier(0.4, 0, 1, 1)";
/** No canvas to play the exit (WebGL failed): the reader just fades. */
const FALLBACK_FADE_MS = 200;
/**
 * The canvas exit's defocus. `wd-view-out` (the case-study exit) ends on 8px,
 * which reads on thin text; the canvas holds dark, low-frequency photo tiles
 * that barely change at 8px, so the same exit looked weaker. 16px makes it read
 * as clearly. The case-study exit stays at 8px.
 */
const QUICK_FADE_BLUR_PX = 16;

/**
 * The pills' exit is the study-to-index exit (drawer-shell.css `wd-view-out`):
 * `--duration-short-4` on `--ease-accelerate`, read from the same tokens, with
 * its blur (not its 7px drop).
 */
function quickFade(): { duration: number; easing: string } {
  const root = getComputedStyle(document.documentElement);
  const raw = root.getPropertyValue("--duration-short-4").trim();
  const duration = parseFloat(raw) * (raw.endsWith("ms") ? 1 : 1000);

  return {
    duration: Number.isFinite(duration) ? duration : 160,
    easing: root.getPropertyValue("--ease-accelerate").trim() || "ease-in",
  };
}

/** One layer out on the pills' exit: fades and defocuses, no move. */
function quickOut(element: HTMLElement): Animation {
  const { duration, easing } = quickFade();

  return element.animate(
    [
      { opacity: getComputedStyle(element).opacity, filter: "blur(0px)" },
      { opacity: 0, filter: `blur(${QUICK_FADE_BLUR_PX}px)` },
    ],
    { duration, easing, fill: "forwards" },
  );
}

/** The viewer's own chrome, which leaves with the bottom pill. */
const VIEWER_CHROME = ".cv-viewer__caption, .cv-viewer__close";

/** Fade one chrome element out from whatever pose it is in right now. */
function chromeOut(element: HTMLElement, reduce: boolean): Animation {
  const from = getComputedStyle(element);

  return element.animate(
    reduce
      ? [{ opacity: from.opacity }, { opacity: 0 }]
      : [
          {
            opacity: from.opacity,
            transform: from.transform === "none" ? "none" : from.transform,
            filter: from.filter === "none" ? "blur(0px)" : from.filter,
          },
          { opacity: 0, transform: "translateY(4px)", filter: "blur(4px)" },
        ],
    {
      duration: reduce ? EXIT.reducedFadeMs : EXIT.chromeDurationMs,
      easing: reduce ? "linear" : CHROME_OUT_EASE,
      fill: "forwards",
    },
  );
}

/**
 * The live Work Playground study: the approved canvas prototype inside the
 * existing WorkDrawer, with the dev panel removed and the locked defaults.
 *
 * The canvas fills the panel, not the viewport, so the drawer's inset, radius,
 * morph and close all still own the surface. The viewer is the same full-screen
 * FocusViewer the prototype used. The route's Activity copy stops the canvas
 * (paused) whenever this study is not the current route, and the InfiniteCanvas
 * effect disposes the WebGL context on unmount.
 */
export function CanvasReader({
  meta,
  items,
  edgeBlur = true,
}: {
  meta: WorkMeta;
  items: CanvasItem[];
  /** `?edgeblur=off`: the prototype's A/B view without the effect. */
  edgeBlur?: boolean;
}) {
  // A work left full screen is open again, from the same save the canvas reads.
  const [viewer, setViewer] = useState<ViewerState | null>(() =>
    returnedViewer(items),
  );
  const [viewerClosing, setViewerClosing] = useState(false);
  const [viewerStepped, setViewerStepped] = useState(
    () => viewer?.restored === "slide",
  );
  const [canvasPending, setCanvasPending] = useState(false);
  /** "settled": a return visit, the chrome is simply there. */
  // Read at mount so a return visit never paints a hidden pill first.
  const [chrome, setChrome] = useState<"pending" | "in" | "settled">(() =>
    readCanvasReturn() ? "settled" : "pending",
  );
  const canvasRef = useRef<InfiniteCanvasHandle | null>(null);
  const pathname = usePathname();
  const active = pathname === `/work/${meta.slug}`;
  const shownViewer = active ? viewer : null;
  const canvasViewing = Boolean(shownViewer?.canvasOwned) && !viewerStepped;
  const actions = useDrawerActions();
  const reduce = useReducedMotion() ?? false;
  const rootRef = useRef<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const [leaving, setLeaving] = useState<Leaving | null>(null);
  const [wasActive, setWasActive] = useState(active);
  const leavingRef = useRef(false);
  const fadesRef = useRef<Animation[]>([]);
  const viewerUpRef = useRef(false);
  /** Our own retried traversal, let through once the exit has played. */
  const retryRef = useRef<string | null>(null);
  /** Whether the study is on screen now, read when a held exit finishes. */
  const activeRef = useRef(active);
  /** Drops the running exit's hand-off (the cap timer and the held action). */
  const cancelLeaveRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    viewerUpRef.current = shownViewer !== null || viewerClosing;
  }, [shownViewer, viewerClosing]);

  // Coming back to the study (the route's Activity shows it again): the reader
  // drops its exit state; the canvas restores where it was, with no intro.
  if (active !== wasActive) {
    setWasActive(active);
    if (active) {
      const back = returnedViewer(items);
      setLeaving(null);
      setViewer(back);
      setViewerStepped(back?.restored === "slide");
      setViewerClosing(false);
      setCanvasPending(false);
    }
    // The hidden copy must not replay the chrome entrance when shown again.
    else setChrome((now) => (now === "in" ? "settled" : now));
  }

  useEffect(() => {
    activeRef.current = active;

    if (active) {
      leavingRef.current = false;
      retryRef.current = null;
      delete rootRef.current?.dataset.left;
      for (const fade of fadesRef.current) fade.cancel();
      fadesRef.current = [];
    }

    // The study left (another navigation won, e.g. Back during a Home exit) or
    // unmounted: a held action must not navigate a second time from there.
    return () => {
      activeRef.current = false;
      cancelLeaveRef.current?.();
      cancelLeaveRef.current = null;
    };
  }, [active]);

  /**
   * Play the exit, then run `go` (the drawer's close, step-back or the held
   * traversal). The chrome leaves first; the tiles then fade in place on a
   * per-tile stagger. With the viewer up only the open tile fades. `quick` (the
   * breadcrumb links and project chip: each content layer fades and defocuses
   * on the study-to-index exit's tokens) skips all of that. The cap
   * keeps the route moving if frames stop (a hidden tab). If the study is no
   * longer active when the exit ends, `go` is dropped.
   */
  const leave = useCallback(
    (go: () => void, quick = false) => {
      if (leavingRef.current) return;
      leavingRef.current = true;

      const fades: Animation[] = [];
      const root = rootRef.current;
      const viewerUp = viewerUpRef.current;
      const animates = Boolean(root && typeof root.animate === "function");

      // The chrome goes first: the bottom pill, and with the viewer up its
      // caption, title chip and close button, all on the same beat.
      if (!quick && root && animates) {
        const chrome = [
          barRef.current,
          ...(viewerUp
            ? root.querySelectorAll<HTMLElement>(VIEWER_CHROME)
            : []),
        ];

        for (const element of chrome) {
          if (element) fades.push(chromeOut(element, reduce));
        }
      }

      let done: Promise<unknown> | null = null;
      let mode: Leaving = "fade";

      if (quick) {
        // The content leaves; the background (the panel surface the
        // transparent canvas sits on) stays put. Each layer fades and defocuses
        // on its own: a filter on the reader itself would also turn it into
        // the containing block of the fixed viewer.
        const layers = [
          root?.querySelector<HTMLElement>(".cv-reader__stage"),
          barRef.current,
          ...(viewerUp
            ? (root?.querySelectorAll<HTMLElement>(
                `${VIEWER_CHROME}, .cv-viewer__frame`,
              ) ?? [])
            : []),
        ];

        if (animates) {
          for (const layer of layers) {
            if (layer) fades.push(quickOut(layer));
          }
          done = Promise.all(fades.map((fade) => fade.finished));
          mode = "quick";
        }
      } else if (viewerUp) {
        // The open tile is the one tile on screen: it fades in place on the
        // grid's per-tile timing, with no stagger offset. The canvas owns it
        // while it is the focused plane; after an Arrow step it is the DOM
        // slide. The grid behind stays hidden either way.
        done = canvasRef.current?.fadeOpen() ?? null;
        const frame = root?.querySelector<HTMLElement>(
          ".cv-viewer__frame[data-current]",
        );

        if (!done && frame && animates) {
          const fade = frame.animate(
            [{ opacity: getComputedStyle(frame).opacity }, { opacity: 0 }],
            {
              delay: reduce ? 0 : EXIT.tileDelayMs,
              duration: reduce ? EXIT.reducedFadeMs : EXIT.fadeMs,
              easing: reduce ? "linear" : TILE_FADE_EASE,
              fill: "both",
            },
          );

          fades.push(fade);
          done = fade.finished;
        }

        if (done) mode = "viewer";
      } else {
        done = canvasRef.current?.exit() ?? null;
        if (done) mode = "canvas";
      }

      if (!done && root && animates) {
        const fade = root.animate(
          [{ opacity: getComputedStyle(root).opacity }, { opacity: 0 }],
          {
            duration: reduce ? EXIT.reducedFadeMs : FALLBACK_FADE_MS,
            easing: "ease-in",
            fill: "forwards",
          },
        );

        fades.push(fade);
        done = fade.finished;
      }

      fadesRef.current = fades;
      setLeaving(mode);

      let went = false;
      const once = () => {
        if (went) return;
        went = true;
        window.clearTimeout(cap);
        cancelLeaveRef.current = null;
        if (!activeRef.current) return;
        // The end state, set on the DOM at once (not via React) so the
        // drawer's swap copy, taken as the route changes, carries it.
        if (root) root.dataset.left = "";
        go();
      };
      const cap = window.setTimeout(once, EXIT.capMs);
      cancelLeaveRef.current = () => {
        went = true;
        window.clearTimeout(cap);
      };

      void (done ?? Promise.resolve()).then(once, once);
    },
    [reduce],
  );

  // The pills (breadcrumb links, project chip) share the quick fade: the
  // content layers out in 160ms, then the route. Reduced motion goes straight there.
  const leaveQuick = useCallback(
    (go: () => void) => (reduce ? go() : leave(go, true)),
    [leave, reduce],
  );

  // Esc on the idle grid plays the exit, then runs the drawer's own Esc. The
  // guard runs inside the drawer's window (bubble) listener, so a popover that
  // took Esc first (ThemeToggle's document listeners call preventDefault)
  // still wins, and the exit always comes before the drawer acts. The viewer
  // and the tile selection keep their own Esc.
  const guardEscape = actions?.guardEscape;
  const exitDrawer = actions?.exit;

  useEffect(() => {
    if (!active || !guardEscape || !exitDrawer) return;

    const go = exitDrawer;

    return guardEscape(() => {
      const decision = escapeDecision({
        viewerOpen: viewerUpRef.current,
        tileSelected: canvasRef.current?.tileSelected() ?? false,
        leaving: leavingRef.current,
      });

      if (decision === "pass") return false;
      if (decision === "exit") leave(go);
      return true;
    });
  }, [active, exitDrawer, guardEscape, leave]);

  // Browser Back/Forward away from the study: the traversal is held (the
  // Navigation API lets a same-document traverse be cancelled), the exit
  // plays, then the same history entry is traversed to again and the drawer's
  // own handling takes it from there. Next's router never sees the held
  // attempt: a cancelled traverse fires no popstate. Where the traverse cannot
  // be cancelled (no Navigation API, or no user activation), the drawer's own
  // close plays as before. Capture, so this runs before the drawer's listener.
  useEffect(() => {
    if (!active) return;

    const navigation = (window as unknown as { navigation?: NavigationLike })
      .navigation;
    if (!navigation) return;

    const nav = navigation;

    function onNavigate(raw: Event) {
      const event = raw as TraverseEvent;
      if (event.navigationType !== "traverse") return;

      const { key, url } = event.destination;

      if (retryRef.current === key) {
        retryRef.current = null;
        return;
      }

      if (new URL(url).pathname === window.location.pathname) return;
      if (!event.cancelable) return;
      // The exit already ran (or is running): this is its own hand-off. The
      // drawer's stepBack and close both leave by router.back(), a traverse
      // like Back's; holding it again would strand the route.
      if (leavingRef.current) return;

      event.preventDefault();
      leave(() => {
        retryRef.current = key;
        void nav.traverseTo(key).finished.catch(() => undefined);
      });
    }

    nav.addEventListener("navigate", onNavigate, { capture: true });
    return () =>
      nav.removeEventListener("navigate", onNavigate, { capture: true });
  }, [active, leave]);

  const openViewer = useCallback(
    (
      index: number,
      startAt?: number,
      openRect?: Box,
      canvasOwned?: boolean,
    ) => {
      if (perfEnabled) {
        markPerf("react-open-state", {
          index,
          canvasOwned: Boolean(canvasOwned),
        });
      }
      setViewerClosing(false);
      setViewerStepped(false);
      setCanvasPending(Boolean(canvasOwned));
      setViewer({ index, startAt, openRect, canvasOwned });
    },
    [],
  );

  const closeViewer = useCallback(() => {
    setViewer(null);
    setViewerClosing(false);
    setViewerStepped(false);
    setCanvasPending(false);
  }, []);

  const markCanvasOpened = useCallback(() => {
    if (perfEnabled) markPerf("chrome-visible");
    setCanvasPending(false);
  }, []);

  const markIntroStarted = useCallback((settled?: boolean) => {
    setChrome(settled ? "settled" : "in");
  }, []);

  // A canvas that cannot start its clock (no WebGL, or a failed effect) still
  // needs its chrome. The intro start arrives by 2.5s at the latest; this is
  // the no-intro fallback, not a second entrance beat.
  useEffect(() => {
    const timer = window.setTimeout(
      () => setChrome((now) => (now === "pending" ? "in" : now)),
      3000,
    );
    return () => window.clearTimeout(timer);
  }, []);

  const markViewerClosing = useCallback(
    (index: number, time?: number, canvasOwned?: boolean) => {
      setViewerClosing(true);
      return canvasRef.current?.closeTo(index, time, canvasOwned) ?? null;
    },
    [],
  );

  const markViewerLanded = useCallback(() => {
    canvasRef.current?.landClose();
  }, []);

  const markViewerReopened = useCallback(() => {
    canvasRef.current?.cancelClose();
  }, []);

  const markViewerReopenLanded = useCallback(() => {
    setViewerClosing(false);
  }, []);

  const takeStill = useCallback(
    () => canvasRef.current?.openStill() ?? null,
    [],
  );

  const measureStage = useCallback(
    () => stageRef.current?.getBoundingClientRect() ?? null,
    [],
  );

  const showItem = useCallback((index: number) => {
    canvasRef.current?.viewerShows(index);
  }, []);

  const markViewerReady = useCallback(() => {
    canvasRef.current?.handoff();
  }, []);

  return (
    <div
      ref={rootRef}
      className="cv-reader"
      data-leaving={leaving ?? undefined}
      data-viewing={shownViewer && !viewerClosing ? "" : undefined}
      data-canvas-viewing={canvasViewing ? "" : undefined}
      data-closing={viewerClosing || undefined}
      data-chrome={items.length === 0 ? undefined : chrome}
    >
      <h1 id={DRAWER_TITLE_ID} tabIndex={-1} className="cv-reader__title">
        {meta.title}
      </h1>

      <div ref={stageRef} className="cv-reader__stage">
        <InfiniteCanvas
          ref={canvasRef}
          items={items}
          paused={shownViewer !== null || !active}
          lens={LOCKED_LENS}
          breath={LOCKED_BREATH}
          hover={LOCKED_HOVER}
          edgeBlur={edgeBlur}
          edgeBlurSuppressed={shownViewer !== null}
          onOpen={openViewer}
          onCanvasOpened={markCanvasOpened}
          onIntroStart={markIntroStarted}
        />
      </div>

      <RingHoverPointer />
      <div
        ref={barRef}
        className="cv-reader__pill cv-reader__bottom-bar ring-host"
        data-ring-scale=""
      >
        <RingLayers fill="bg-surface-container-low" />
        <Breadcrumb title={meta.title} leave={leaveQuick} />
        <span className="cv-reader__bottom-divider" aria-hidden="true" />
        <span className="cv-reader__bottom-hint">
          Drag or scroll <span aria-hidden="true">·</span> Click to open
        </span>
      </div>

      {PerfHud ? <PerfHud /> : null}

      {items.length > 0 ? (
        <FocusViewer
          open={shownViewer !== null}
          items={items}
          initialIndex={shownViewer?.index ?? 0}
          startAt={shownViewer?.startAt}
          openRect={shownViewer?.openRect}
          canvasOwned={shownViewer?.canvasOwned}
          pending={canvasPending}
          onReady={markViewerReady}
          onClosing={markViewerClosing}
          onCloseLanded={markViewerLanded}
          onReopen={markViewerReopened}
          onReopenLanded={markViewerReopenLanded}
          onClosed={closeViewer}
          onProject={leaveQuick}
          onShow={showItem}
          restored={shownViewer?.restored}
          takeStill={takeStill}
          measureStage={measureStage}
          onStep={() => {
            setViewerStepped(true);
            canvasRef.current?.releaseOpen();
          }}
        />
      ) : null}
    </div>
  );
}
