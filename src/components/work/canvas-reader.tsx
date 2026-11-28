"use client";

import { useReducedMotion } from "motion/react";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import type { BreathSettings } from "@/components/canvas/breathing";
import { EXIT, escapeDecision } from "@/components/canvas/exit";
import { FocusViewer } from "@/components/canvas/focus-viewer";
import type { HoverSettings } from "@/components/canvas/hover";
import { InfiniteCanvas } from "@/components/canvas/infinite-canvas";
import type {
  CanvasItem,
  InfiniteCanvasHandle,
  LensSettings,
} from "@/components/canvas/infinite-canvas";
import type { Box } from "@/components/work/morph";
import type { WorkMeta } from "@/lib/work";
import { PerfHud } from "@/components/canvas/perf-hud";
import { markPerf, perfEnabled } from "@/components/canvas/perf";
import { Breadcrumb } from "./breadcrumb";
import { useDrawerActions } from "./drawer-actions";
import { READER_TITLE_ID } from "./parts";
import "./canvas-reader.css";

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
};

/** The Navigation API, where the browser has it (not in TS's DOM lib yet). */
type TraverseEvent = Event & {
  navigationType: string;
  cancelable: boolean;
  destination: { url: string; key: string };
};

type NavigationLike = EventTarget & {
  traverseTo: (key: string) => { finished: Promise<unknown> };
};

/** How the reader is leaving: the canvas's reverse intro, or a plain fade. */
type Leaving = "canvas" | "fade";

/** The pill leaves first, accelerating: it is going, not arriving. */
const CHROME_OUT_EASE = "cubic-bezier(0.55, 0, 1, 0.45)";
/** With the viewer up, the reader fades from the pose it is in. */
const VIEWER_FADE_MS = 200;

/**
 * The live Motion & Stills study: the approved canvas prototype inside the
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
  const [viewer, setViewer] = useState<ViewerState | null>(null);
  const [viewerClosing, setViewerClosing] = useState(false);
  const [viewerStepped, setViewerStepped] = useState(false);
  const [canvasPending, setCanvasPending] = useState(false);
  const [chromeIn, setChromeIn] = useState(false);
  const canvasRef = useRef<InfiniteCanvasHandle | null>(null);
  const pathname = usePathname();
  const active = pathname === `/work/${meta.slug}`;
  const shownViewer = active ? viewer : null;
  const canvasViewing = Boolean(shownViewer?.canvasOwned) && !viewerStepped;
  const actions = useDrawerActions();
  const reduce = useReducedMotion() ?? false;
  const rootRef = useRef<HTMLDivElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const [leaving, setLeaving] = useState<Leaving | null>(null);
  const [wasActive, setWasActive] = useState(active);
  const leavingRef = useRef(false);
  const fadesRef = useRef<Animation[]>([]);
  const viewerUpRef = useRef(false);
  /** Our own retried traversal, let through once the exit has played. */
  const retryRef = useRef<string | null>(null);

  useEffect(() => {
    viewerUpRef.current = shownViewer !== null || viewerClosing;
  }, [shownViewer, viewerClosing]);

  // Coming back to the study (the route's Activity shows it again) starts it
  // fresh: the canvas replays its intro, so the reader drops its exit state.
  if (active !== wasActive) {
    setWasActive(active);
    if (active) setLeaving(null);
  }

  useEffect(() => {
    if (!active) return;

    leavingRef.current = false;
    for (const fade of fadesRef.current) fade.cancel();
    fadesRef.current = [];
  }, [active]);

  /**
   * Play the exit, then run `go` (the drawer's close, step-back or the held
   * traversal). The chrome leaves first; the canvas then plays its reverse
   * intro. With the viewer up the canvas is paused under it, so the whole
   * reader fades from where it is instead. The cap keeps the route moving if
   * frames stop (a hidden tab).
   */
  const leave = useCallback(
    (go: () => void) => {
      if (leavingRef.current) return;
      leavingRef.current = true;

      const fades: Animation[] = [];
      const bar = barRef.current;

      if (bar && typeof bar.animate === "function") {
        const from = getComputedStyle(bar);

        fades.push(
          bar.animate(
            reduce
              ? [{ opacity: from.opacity }, { opacity: 0 }]
              : [
                  {
                    opacity: from.opacity,
                    transform:
                      from.transform === "none" ? "none" : from.transform,
                    filter: from.filter === "none" ? "blur(0px)" : from.filter,
                  },
                  {
                    opacity: 0,
                    transform: "translateY(4px)",
                    filter: "blur(4px)",
                  },
                ],
            {
              duration: reduce ? EXIT.reducedFadeMs : EXIT.chromeDurationMs,
              easing: reduce ? "linear" : CHROME_OUT_EASE,
              fill: "forwards",
            },
          ),
        );
      }

      const canvasExit = viewerUpRef.current
        ? null
        : (canvasRef.current?.exit() ?? null);
      let done: Promise<unknown> | null = canvasExit;
      const root = rootRef.current;

      if (!done && root && typeof root.animate === "function") {
        const fade = root.animate(
          [{ opacity: getComputedStyle(root).opacity }, { opacity: 0 }],
          {
            duration: reduce ? EXIT.reducedFadeMs : VIEWER_FADE_MS,
            easing: "ease-in",
            fill: "forwards",
          },
        );

        fades.push(fade);
        done = fade.finished;
      }

      fadesRef.current = fades;
      setLeaving(canvasExit ? "canvas" : "fade");

      let went = false;
      const once = () => {
        if (went) return;
        went = true;
        window.clearTimeout(cap);
        go();
      };
      const cap = window.setTimeout(once, EXIT.capMs);

      void (done ?? Promise.resolve()).then(once, once);
    },
    [reduce],
  );

  // Esc on the idle grid plays the exit, then runs the drawer's own Esc. It
  // listens in the capture phase so it decides before the drawer's window
  // listener; the viewer and the tile selection keep their own Esc.
  useEffect(() => {
    if (!active || !actions) return;

    const exitDrawer = actions.exit;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "Escape" || event.defaultPrevented || event.repeat) {
        return;
      }

      const decision = escapeDecision({
        viewerOpen: viewerUpRef.current,
        tileSelected: canvasRef.current?.tileSelected() ?? false,
        leaving: leavingRef.current,
      });

      if (decision === "pass") return;

      event.preventDefault();
      if (decision === "exit") leave(exitDrawer);
    }

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [actions, active, leave]);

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

  const markIntroStarted = useCallback(() => {
    setChromeIn(true);
  }, []);

  // A canvas that cannot start its clock (no WebGL, or a failed effect) still
  // needs its chrome. The intro start arrives by 2.5s at the latest; this is
  // the no-intro fallback, not a second entrance beat.
  useEffect(() => {
    const timer = window.setTimeout(() => setChromeIn(true), 3000);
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
      data-chrome={items.length === 0 ? undefined : chromeIn ? "in" : "pending"}
    >
      <h1 id={READER_TITLE_ID} tabIndex={-1} className="cv-reader__title">
        {meta.title}
      </h1>

      <div className="cv-reader__stage">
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

      <div ref={barRef} className="cv-reader__pill cv-reader__bottom-bar">
        <Breadcrumb title={meta.title} leave={leave} />
        <span className="cv-reader__bottom-divider" aria-hidden="true" />
        <span className="cv-reader__bottom-hint">
          Drag or scroll <span aria-hidden="true">·</span> Click to open
        </span>
      </div>

      <PerfHud />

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
          onStep={() => {
            setViewerStepped(true);
            canvasRef.current?.releaseOpen();
          }}
        />
      ) : null}
    </div>
  );
}
