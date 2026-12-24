"use client";

import { AnimatePresence, animate, motion } from "motion/react";
import Link from "next/link";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { flushSync } from "react-dom";
import { useReducedMotion } from "@/components/home/use-reduced-motion";
import { MediaImage } from "@/components/media/media-image";
import { MediaVideo } from "@/components/media/media-video";
import { focalStyle } from "@/lib/media-focal";
import type { Box } from "@/components/work/morph";
import { bindViewerSwipe } from "./bind-viewer-swipe";
import type { SwipeHost } from "./bind-viewer-swipe";
import type { CanvasItem, CanvasStill, CloseTarget } from "./infinite-canvas";
import { projectHref, projectLabel } from "./items";
import { StripMedia } from "./strip-media";
import { TRANSITION, fitBox } from "./transition";
import { PAN_TUNING } from "./use-pan";
import {
  VIEWER_SWIPE,
  openStrip,
  stripCentres,
  swipeRoom,
  updateStrip,
} from "./viewer-swipe";
import type { StripAction } from "./viewer-swipe";
import "./focus-viewer.css";

const FOCUSABLE =
  'a[href], button:not([disabled]), video[controls], [tabindex]:not([tabindex="-1"])';

const SERVER_VIEWPORT: { width: number; height: number } = {
  width: 1440,
  height: 900,
};
let viewportSnapshot = SERVER_VIEWPORT;

/** Hydration-safe viewport: the server snapshot keeps the first render equal. */
function readViewport(): { width: number; height: number } {
  if (typeof window === "undefined") return SERVER_VIEWPORT;

  const width = window.innerWidth;
  const height = window.innerHeight;

  if (viewportSnapshot.width !== width || viewportSnapshot.height !== height) {
    viewportSnapshot = { width, height };
  }

  return viewportSnapshot;
}

function subscribeViewport(onChange: () => void): () => void {
  window.addEventListener("resize", onChange);
  return () => window.removeEventListener("resize", onChange);
}

function serverViewport(): { width: number; height: number } {
  return SERVER_VIEWPORT;
}

const COARSE = "(any-pointer: coarse)";

function subscribeCoarse(onChange: () => void): () => void {
  const query = window.matchMedia(COARSE);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function readCoarse(): boolean {
  return window.matchMedia(COARSE).matches;
}

/** The video inside the slide for this media, not an exiting neighbour. */
function videoInSlide(
  frame: HTMLElement,
  mediaId: string,
): HTMLVideoElement | null {
  const slide = [...frame.querySelectorAll(".cv-viewer__slide")].find(
    (element) => element.getAttribute("data-media-id") === mediaId,
  );

  return slide?.querySelector("video") ?? null;
}

/**
 * Full-screen media viewer.
 *
 * The open is a FLIP from the clicked tile's rect to the focus box. For a
 * clip, the layer that flies is a still captured from the paused full-res
 * element at the tile's live time; the element itself starts playing only
 * after the flight lands, so no playing 1080p layer is rastered mid-zoom.
 * The canvas keeps the pressed tile until that still is ready, then hands
 * over. On close the full-res layer shrinks back to the clicked tile
 * immediately; the canvas prepares the tile in parallel and only reveals it
 * on the landing frame.
 */
/**
 * The opened view's project chip: a link to the case study, or a plain label
 * for projects without one (Infiniti). A press that travels past the
 * pan's click threshold is a drag, so it does not navigate.
 */
function ProjectChip({
  project,
  onProject,
}: {
  project: string;
  onProject?: (go: () => void) => void;
}) {
  const href = projectHref(project);
  const start = useRef<{ x: number; y: number } | null>(null);
  const linkRef = useRef<HTMLAnchorElement | null>(null);
  /** The exit has played: the next click is the link's own, let it through. */
  const released = useRef(false);
  const label = projectLabel(project);

  if (!href) return <span className="cv-viewer__chip">{label}</span>;

  return (
    <Link
      ref={linkRef}
      href={href}
      className="cv-viewer__chip"
      data-link=""
      onPointerDown={(event) => {
        start.current = { x: event.clientX, y: event.clientY };
      }}
      onClick={(event) => {
        if (released.current) {
          released.current = false;
          return;
        }

        const from = start.current;
        start.current = null;
        if (
          from &&
          Math.hypot(event.clientX - from.x, event.clientY - from.y) >
            PAN_TUNING.click.maxDistancePx
        ) {
          event.preventDefault();
          return;
        }

        // A plain click lets the canvas leave first (its content fades out),
        // then the study arrives. Modified clicks, new tabs and reduced motion
        // follow the link as it is.
        if (
          !onProject ||
          event.defaultPrevented ||
          event.button !== 0 ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ) {
          return;
        }

        event.preventDefault();
        onProject(() => {
          released.current = true;
          linkRef.current?.click();
        });
      }}
    >
      {label}
    </Link>
  );
}

function StepIcon({ d }: { d: string }) {
  return (
    <svg
      viewBox="0 0 20 20"
      width="18"
      height="18"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      <path d={d} />
    </svg>
  );
}

export function FocusViewer({
  items,
  initialIndex,
  startAt,
  openRect,
  open = true,
  canvasOwned = false,
  pending = false,
  onReady,
  onClosing,
  onCloseLanded,
  onReopen,
  onReopenLanded,
  onClosed,
  onStep,
  takeStill,
  measureStage,
  onProject,
  onShow,
  restored,
}: {
  items: CanvasItem[];
  initialIndex: number;
  /** Keep the viewer mounted and hidden between opens. */
  open?: boolean;
  /** The canvas clip's time at the handoff, so the full source starts in sync. */
  startAt?: number;
  /** The clicked tile's visible rect; the full-res layer FLIPs from here. */
  openRect?: Box;
  /**
   * The opened media is the focused WebGL plane, not a DOM layer. The viewer
   * renders only the chrome until the reader steps to another item.
   */
  canvasOwned?: boolean;
  /** The WebGL open is still running; keep the chrome hidden. */
  pending?: boolean;
  /** The viewer has decoded its exact source and is starting the full-res zoom. */
  onReady?: () => void;
  /** Start the close; returns the landing rect and the canvas prep promise. */
  onClosing?: (
    index: number,
    time?: number,
    canvasOwned?: boolean,
  ) => CloseTarget | null;
  /** The viewer landed; reveal the prepared canvas tile before unmounting. */
  onCloseLanded?: () => void;
  /** The close was interrupted; hand the hidden plane back to the canvas. */
  onReopen?: () => void;
  /** The reopen reached the focus box; the canvas cover can be dropped. */
  onReopenLanded?: () => void;
  onClosed: () => void;
  /** The reader stepped off the canvas-owned media onto a DOM slide. */
  onStep?: () => void;
  /** The canvas-owned media as a still, read just before `onStep`. */
  takeStill?: () => CanvasStill | null;
  /**
   * The canvas's box on screen, which its focus box is fitted to. The swipe
   * strip fits to it too, so a take-over does not change the size.
   */
  measureStage?: () => { width: number; height: number } | null;
  /**
   * A plain click on the project chip: play the reader's exit, then run `go`
   * (the navigation to the case study).
   */
  onProject?: (go: () => void) => void;
  /** The item on show, as the viewer opens, steps or swipes. */
  onShow?: (index: number) => void;
  /**
   * Open as it was left (a return to the canvas): settled at once, with no
   * zoom or chrome entrance. "slide": the DOM holds the media.
   */
  restored?: "canvas" | "slide";
}) {
  const slideBack = restored === "slide";
  const count = items.length;
  const [strip, setStrip] = useState(() => openStrip(initialIndex, count));
  const index = strip.current.index;
  const dispatch = useCallback(
    (action: StripAction) =>
      setStrip((current) => updateStrip(current, action, count)),
    [count],
  );
  const viewport = useSyncExternalStore(
    subscribeViewport,
    readViewport,
    serverViewport,
  );
  const [closing, setClosing] = useState(false);
  const [stepped, setStepped] = useState(slideBack);
  const reduce = useReducedMotion();
  const [ready, setReady] = useState(reduce || canvasOwned);
  const [zooming, setZooming] = useState(false);
  const domMedia = open && (!canvasOwned || stepped);
  // The opened video starts only after the zoom lands, so a playing 1080p
  // layer is never rastered while the frame is being transformed. A still
  // layer carries the flight and hands over on the first presented frame.
  const [playback, setPlayback] = useState(reduce || slideBack);
  const [videoVisible, setVideoVisible] = useState(reduce || slideBack);
  const [posterVisible, setPosterVisible] = useState(true);
  /** The clip's exact live frame, so the still and playback start together. */
  const [posterSrc, setPosterSrc] = useState<string | null>(null);
  const [wasOpen, setWasOpen] = useState(open);
  /** The opened piece as the canvas last drew it, once a swipe takes it over. */
  const [still, setStill] = useState<CanvasStill | null>(null);
  const [touched, setTouched] = useState(false);
  const coarse = useSyncExternalStore(subscribeCoarse, readCoarse, () => false);

  if (open !== wasOpen) {
    setWasOpen(open);

    if (open) {
      dispatch({ type: "open", index: initialIndex });
      setStill(null);
      setClosing(false);
      setStepped(slideBack);
      setReady(reduce || canvasOwned);
      setZooming(false);
      setPlayback(reduce || slideBack);
      setVideoVisible(reduce || slideBack);
      setPosterVisible(true);
      setPosterSrc(null);
    }
  }

  // Neighbours exist only where a finger can bring them in, and only once the
  // open has landed, so their posters never compete with it.
  const landed = !pending && ready && !zooming;
  const neighbours =
    open && !reduce && (coarse || touched) && (landed || closing || stepped);
  if (neighbours !== strip.neighbours) {
    dispatch({ type: "neighbours", on: neighbours });
  }

  const [stage, setStage] = useState({ ...SERVER_VIEWPORT, scale: 1 });
  const centres = useMemo(
    () =>
      stripCentres(
        items.map((entry) => entry.media),
        stage,
        viewport.width,
      ).map((centre) => centre / stage.scale),
    [items, stage, viewport.width],
  );

  const overlayRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  /** Where the strip is drawn; written by the finger or the spring only. */
  const stripXRef = useRef(0);
  const springRef = useRef<ReturnType<typeof animate> | null>(null);
  const centresRef = useRef(centres);
  const landedOnRef = useRef({ index: -1, open: false });
  /** The current item changed under a finger: the spring has the strip. */
  const committedRef = useRef(false);
  const swipeRef = useRef<ReturnType<typeof bindViewerSwipe> | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const indexRef = useRef(index);
  const closingRef = useRef(false);
  const openedRef = useRef(false);
  const readyRef = useRef(reduce);
  const landedRef = useRef(false);
  const closeTokenRef = useRef(0);
  const flightRef = useRef<ReturnType<typeof animate> | null>(null);
  const frameFlightRef = useRef<Animation | null>(null);
  const openGenerationRef = useRef(0);
  const openRunRef = useRef({
    cancelled: false,
    timer: 0,
    settle: 0,
    capture: 0,
    poster: 0,
  });

  const item = items[index];
  const media = item?.media;
  /** The still belongs to the item the viewer opened, not a stepped-to one. */
  const openedIndex = initialIndex;
  const initialKey = items[openedIndex]?.key;

  /**
   * Screen px per layout px. The drawer is fitted with css `zoom`
   * (fit-scale.md), so a finger's px and a transform's differ on a phone on its
   * side and on most desktops. The strip is laid out in layout px; every rect
   * and pointer crosses over here.
   */
  const viewScale = useCallback(() => {
    const overlay = overlayRef.current;
    if (!overlay?.offsetWidth) return 1;
    return overlay.getBoundingClientRect().width / overlay.offsetWidth || 1;
  }, []);

  // At the open, not at the first touch: a new measure moves every place on the
  // strip, and that ends the gesture that asked for it.
  useLayoutEffect(() => {
    if (!open) return;

    const box = measureStage?.() ?? viewport;
    const next = { width: box.width, height: box.height, scale: viewScale() };
    // Measured layout, corrected before the paint that would show it.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setStage((current) =>
      current.width === next.width &&
      current.height === next.height &&
      current.scale === next.scale
        ? current
        : next,
    );
  }, [measureStage, open, viewScale, viewport]);

  const placeStrip = useCallback((x: number) => {
    stripXRef.current = x;
    const track = trackRef.current;
    if (track) track.style.transform = `translateX(${x}px)`;
  }, []);

  /** Freeze the strip where it is drawn. */
  const holdStrip = useCallback(() => {
    springRef.current?.stop();
    springRef.current = null;
  }, []);

  const stripOffset = useCallback(
    () => stripXRef.current + (centresRef.current[indexRef.current] ?? 0),
    [],
  );

  const settleStrip = useCallback(
    (velocity: number) => {
      holdStrip();
      const target = -(centresRef.current[indexRef.current] ?? 0);

      if (Math.abs(target - stripXRef.current) < 0.5) {
        placeStrip(target);
        dispatch({ type: "settle" });
        return;
      }

      const spring = animate(stripXRef.current, target, {
        ...VIEWER_SWIPE.SPRING,
        velocity,
        onUpdate: placeStrip,
        onComplete: () => {
          if (springRef.current !== spring) return;
          springRef.current = null;
          placeStrip(target);
          dispatch({ type: "settle" });
        },
      });
      springRef.current = spring;
    },
    [dispatch, holdStrip, placeStrip],
  );

  // The current item is in the middle, except while a swipe's spring is on its
  // way there. An open, an arrow step, a resize or a rotation lands at once.
  // Before the open effect below, which measures the frame.
  useLayoutEffect(() => {
    const before = centresRef.current;
    const last = landedOnRef.current;
    const same =
      last.open === open &&
      (last.index === index || committedRef.current) &&
      centres.every((centre, i) => centre === before[i]);

    committedRef.current = false;
    centresRef.current = centres;
    indexRef.current = index;
    landedOnRef.current = { index, open };
    if (same) return;

    swipeRef.current?.drop();
    holdStrip();
    placeStrip(-(centres[index] ?? 0));
    dispatch({ type: "settle" });
  }, [centres, dispatch, holdStrip, index, open, placeStrip]);

  useEffect(() => {
    readyRef.current = ready;
  }, [ready]);

  // Re-arm the one-shot open machinery when the viewer is shown again. The
  // component itself stays mounted (hidden) so the click never pays its mount.
  useLayoutEffect(() => {
    closeTokenRef.current += 1;
    closingRef.current = false;
    landedRef.current = false;
    openedRef.current = false;
    frameFlightRef.current?.cancel();
    frameFlightRef.current = null;
    flightRef.current?.stop();
    flightRef.current = null;
  }, [open]);

  // The canvas hands over the clicked tile's rect. The viewer starts there,
  // waits for its exact decoded image/video, then zooms the full-res layer to
  // the focus box. The low-res canvas plane is hidden by onReady; there is no
  // low-res -> high-res swap during the zoom.
  useLayoutEffect(() => {
    const generation = ++openGenerationRef.current;
    const run = openRunRef.current;

    const cleanup = () => {
      // Strict Mode runs the effect, cleans it up and runs it again in the
      // same commit. Defer the cancellation one microtask so the remount can
      // claim the run; a real unmount (no later generation) still clears
      // every timer and rAF.
      queueMicrotask(() => {
        if (openGenerationRef.current !== generation) return;
        run.cancelled = true;
        window.clearTimeout(run.timer);
        cancelAnimationFrame(run.settle);
        cancelAnimationFrame(run.capture);
        cancelAnimationFrame(run.poster);
      });
    };

    if (!open) return cleanup;
    if (openedRef.current) return cleanup;
    openedRef.current = true;
    run.cancelled = false;
    run.timer = 0;
    run.settle = 0;
    run.capture = 0;
    run.poster = 0;

    const frame = frameRef.current;
    if (!frame) return cleanup;

    if (canvasOwned) {
      // The WebGL plane is already at the focus box and carries the open;
      // this layer is transparent chrome only.
      frame.style.opacity = "1";
      frame.style.transform = "none";
      readyRef.current = true;
      return cleanup;
    }

    let initial: { x: number; y: number; sx: number; sy: number } | null = null;

    if (openRect && !reduce) {
      const rect = frame.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        initial = {
          x: openRect.left + openRect.width / 2 - (rect.left + rect.width / 2),
          y: openRect.top + openRect.height / 2 - (rect.top + rect.height / 2),
          sx: openRect.width / rect.width,
          sy: openRect.height / rect.height,
        };
        frame.style.transformOrigin = "center";
        frame.style.transform = `translate(${initial.x}px, ${initial.y}px) scale(${initial.sx}, ${initial.sy})`;
      }
    }

    frame.style.opacity = "0";
    setZooming(Boolean(initial));

    let finished = false;

    const finish = () => {
      if (run.cancelled || finished) return;
      finished = true;
      window.clearTimeout(run.timer);
      readyRef.current = true;
      setReady(true);
      onReady?.();
      frame.style.opacity = "1";

      if (!initial || reduce) {
        frame.style.transform = "none";
        setZooming(false);
        setVideoVisible(true);
        setPlayback(true);
        return;
      }

      let lastFrameAt = performance.now();
      let attempts = 0;
      let fastFrames = 0;

      const startWhenPainted = () => {
        if (run.cancelled || closingRef.current) return;

        const now = performance.now();
        const frameMs = now - lastFrameAt;
        lastFrameAt = now;
        attempts += 1;
        fastFrames = frameMs < 20 ? fastFrames + 1 : 0;

        if (fastFrames < 2 && attempts < 12) {
          run.settle = requestAnimationFrame(startWhenPainted);
          return;
        }

        const animation = animate(
          frame,
          {
            x: [initial.x, 0],
            y: [initial.y, 0],
            scaleX: [initial.sx, 1],
            scaleY: [initial.sy, 1],
          },
          {
            duration: TRANSITION.growMs / 1000,
            ease: "easeOut",
            onComplete: () => {
              setZooming(false);
              frame.style.transform = "none";
              // The still is at the clip's live time; start playback only
              // once the frame has landed, so no playing layer is scaled.
              setVideoVisible(true);
              setPlayback(true);
            },
          },
        );
        flightRef.current = animation;
        void animation.finished.then(
          () => {
            if (flightRef.current === animation) flightRef.current = null;
          },
          () => undefined,
        );
      };

      run.settle = requestAnimationFrame(startWhenPainted);
    };

    // Long enough for a throttled full-res asset; the tile stays visible with
    // its press state until this fires.
    run.timer = window.setTimeout(finish, 8000);

    if (media?.kind === "video") {
      const video = videoInSlide(frame, media.id);
      if (!video) {
        finish();
        return cleanup;
      }

      let waited = false;

      // Capture the paused clip's exact live frame as the still the flight
      // paints. Playback resumes from the same frame after the landing, so
      // the full-res layer never changes content mid-zoom.
      const capturePoster = () => {
        if (run.cancelled || waited || closingRef.current) return;
        waited = true;

        run.capture = requestAnimationFrame(() => {
          if (run.cancelled || closingRef.current) return;

          try {
            const sourceWidth = video.videoWidth || media.width;
            const sourceHeight = video.videoHeight || media.height;
            // The focus box is up to 88vw wide. Capture at least 1280px so a
            // wide window stays sharp without encoding the full 4K source.
            const targetWidth = Math.max(
              1280,
              Math.round(window.innerWidth * 0.88),
            );
            const scale = Math.min(1, targetWidth / sourceWidth);
            const canvas = document.createElement("canvas");
            canvas.width = Math.round(sourceWidth * scale);
            canvas.height = Math.round(sourceHeight * scale);
            const context = canvas.getContext("2d");
            if (!context) throw new Error("no 2d context");

            context.drawImage(video, 0, 0, canvas.width, canvas.height);
            const src = canvas.toDataURL("image/jpeg", 0.92);
            const image = new Image();
            image.src = src;

            void image
              .decode()
              .catch(() => undefined)
              .then(() => {
                if (run.cancelled || closingRef.current) return;
                setPosterSrc(src);
                // Let React swap the still, then paint it once before the FLIP.
                run.poster = requestAnimationFrame(() => {
                  run.poster = requestAnimationFrame(finish);
                });
              });
          } catch {
            // Canvas capture is best-effort; the manifest poster is the
            // fallback and the clip starts from the top to match it.
            try {
              video.currentTime = 0;
            } catch {
              // A seek that cannot land keeps the current frame.
            }
            finish();
          }
        });
      };

      const seekAndCapture = () => {
        if (
          startAt === undefined ||
          !Number.isFinite(startAt) ||
          video.readyState < 1
        ) {
          capturePoster();
          return;
        }

        if (Math.abs(video.currentTime - startAt) < 0.05) {
          capturePoster();
          return;
        }

        video.addEventListener("seeked", capturePoster, { once: true });
        try {
          video.currentTime = startAt;
        } catch {
          capturePoster();
        }
      };

      if (video.readyState >= 2) seekAndCapture();
      else video.addEventListener("loadeddata", seekAndCapture, { once: true });

      return cleanup;
    }

    const image = frame.querySelector("img");
    if (image) {
      void image.decode().then(finish).catch(finish);
    } else {
      finish();
    }
    return cleanup;
  }, [canvasOwned, media, onReady, open, openRect, reduce, startAt]);

  // The still stays on top until the clip has presented its first frame, so
  // the first expensive video raster happens behind identical content.
  useEffect(() => {
    if (!videoVisible || !posterVisible || media?.kind !== "video") return;

    const frame = frameRef.current;
    const video = frame ? videoInSlide(frame, media.id) : null;
    if (!video) {
      setPosterVisible(false);
      return;
    }

    if (typeof video.requestVideoFrameCallback !== "function") {
      const timer = window.setTimeout(() => setPosterVisible(false), 180);
      return () => window.clearTimeout(timer);
    }

    let cancelled = false;
    const request = video.requestVideoFrameCallback(() => {
      if (!cancelled) setPosterVisible(false);
    });

    return () => {
      cancelled = true;
      video.cancelVideoFrameCallback?.(request);
    };
  }, [media, posterVisible, videoVisible]);

  /** A rect in viewport space -> the frame's translate/scale FLIP values. */
  const flipToRect = useCallback(
    (rect: Box) => {
      const frame = frameRef.current;
      if (!frame) return null;

      const scale = viewScale();
      const width = frame.offsetWidth || 1;
      const height = frame.offsetHeight || 1;
      const centreX = frame.offsetLeft + width / 2;
      const centreY = frame.offsetTop + height / 2;

      return {
        x: (rect.left + rect.width / 2) / scale - centreX - stripOffset(),
        y: (rect.top + rect.height / 2) / scale - centreY,
        scaleX: rect.width / scale / width,
        scaleY: rect.height / scale / height,
      };
    },
    [stripOffset, viewScale],
  );

  // onClosed commits the overlay as aria-hidden + inert, so focus has to leave
  // it first; the refocus effect below then lands on the canvas surface.
  const finishClose = useCallback(() => {
    const active = document.activeElement;
    if (active instanceof HTMLElement && overlayRef.current?.contains(active)) {
      active.blur();
    }
    onClosed();
  }, [onClosed]);

  const close = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    // Mid-swipe, the close leaves from where the strip is drawn.
    swipeRef.current?.drop();
    holdStrip();

    if (canvasOwned && !stepped) {
      // The WebGL plane owns the shrink. Keep the chrome for the canvas
      // close timeline, then unmount. A null target means the canvas
      // cancelled an in-flight open and the grid is already back.
      const target = onClosing?.(indexRef.current, undefined, true);
      if (!target) {
        finishClose();
        return;
      }

      const token = ++closeTokenRef.current;
      window.setTimeout(
        () => {
          if (token !== closeTokenRef.current) return;
          landedRef.current = true;
          finishClose();
        },
        reduce ? TRANSITION.reducedFadeMs : TRANSITION.closeTotalMs,
      );
      return;
    }

    const frame = frameRef.current;
    if (!frame) {
      finishClose();
      return;
    }

    const video =
      media?.kind === "video" ? videoInSlide(frame, media.id) : null;
    const mediaTime = video ? video.currentTime : undefined;
    // Freeze the viewer frame while the canvas seeks its persistent clip.
    video?.pause();

    const target = onClosing?.(indexRef.current, mediaTime, false) ?? null;

    if (!target || !target.rect) {
      // Closing mid-open, before the viewer was revealed. The canvas has
      // already restored the grid; there is nothing to shrink.
      finishClose();
      return;
    }

    const token = ++closeTokenRef.current;
    const landing = () => {
      if (token !== closeTokenRef.current) return;
      landedRef.current = true;
      onCloseLanded?.();
      finishClose();
    };

    if (reduce) {
      void target.prepared.catch(() => undefined).then(landing);
      return;
    }

    // Stop the open zoom at its current transform, then reverse it to the
    // resting tile rect. Transform only, on the compositor; no layout reads
    // and no state updates per frame. The canvas prep runs in parallel.
    const computedTransform = getComputedStyle(frame).transform;
    flightRef.current?.stop();
    flightRef.current = null;
    frameFlightRef.current?.cancel();
    frameFlightRef.current = null;

    frame.style.transformOrigin = "center";
    frame.style.transform =
      computedTransform === "none" ? "none" : computedTransform;
    frame.style.opacity = "1";

    const end = flipToRect(target.rect);
    if (!end) {
      landing();
      return;
    }

    setZooming(true);
    const animation = frame.animate(
      [
        {
          transform:
            computedTransform === "none"
              ? "translate(0px, 0px) scale(1, 1)"
              : computedTransform,
        },
        {
          transform: `translate(${end.x}px, ${end.y}px) scale(${end.scaleX}, ${end.scaleY})`,
        },
      ],
      {
        duration: TRANSITION.closeShrinkMs,
        easing: "cubic-bezier(0, 0, 0.58, 1)",
        fill: "forwards",
      },
    );
    frameFlightRef.current = animation;

    void Promise.all([
      animation.finished.catch(() => undefined),
      target.prepared.catch(() => undefined),
    ]).then(landing);
  }, [
    canvasOwned,
    finishClose,
    flipToRect,
    holdStrip,
    media,
    onCloseLanded,
    onClosing,
    reduce,
    stepped,
  ]);

  const reopen = useCallback(() => {
    if (!closingRef.current || landedRef.current) return;

    // A click on the shrinking frame reverses the close from its current
    // transform. The canvas keeps the opened plane hidden until the next
    // close starts again.
    closeTokenRef.current += 1;
    closingRef.current = false;
    setClosing(false);

    const frame = frameRef.current;
    const currentTransform = frame ? getComputedStyle(frame).transform : "none";

    frameFlightRef.current?.cancel();
    frameFlightRef.current = null;
    onReopen?.();
    settleStrip(0);

    if (!frame) return;

    const video =
      media?.kind === "video" ? videoInSlide(frame, media.id) : null;
    if (video) void video.play().catch(() => undefined);

    if (reduce) {
      frame.style.transform = "none";
      setZooming(false);
      onReopenLanded?.();
      return;
    }

    frame.style.transformOrigin = "center";
    frame.style.transform =
      currentTransform === "none" ? "none" : currentTransform;
    frame.style.opacity = "1";
    setZooming(true);

    const token = closeTokenRef.current;
    const animation = frame.animate(
      [
        {
          transform:
            currentTransform === "none"
              ? "translate(0px, 0px) scale(1, 1)"
              : currentTransform,
        },
        { transform: "translate(0px, 0px) scale(1, 1)" },
      ],
      {
        duration: 260,
        easing: "cubic-bezier(0, 0, 0.58, 1)",
        fill: "forwards",
      },
    );
    frameFlightRef.current = animation;

    void animation.finished.then(
      () => {
        if (token !== closeTokenRef.current) return;
        frame.style.transform = "none";
        setZooming(false);
        onReopenLanded?.();
      },
      () => undefined,
    );
  }, [media, onReopen, onReopenLanded, reduce, settleStrip]);

  const step = useCallback(
    (direction: number) => {
      if (items.length < 2) return;

      // The first step leaves the canvas-owned media for the DOM viewer so
      // stepping keeps its existing slide behavior.
      onStep?.();
      // A canvas-owned open never runs the DOM video finish path, so the DOM
      // fallback's video layer is still hidden and deferred. The step hands
      // the media to the DOM; reveal and play its video from here.
      setVideoVisible(true);
      setPlayback(true);
      setStepped(true);
      dispatch({ type: "step", by: direction });
    },
    [dispatch, items.length, onStep],
  );

  /** The previous / next buttons: the arrow keys for a screen reader. */
  const stepByButton = (direction: number) => {
    if (!pending && !closingRef.current) step(direction);
  };

  // The gesture reads the latest viewer on every event through this ref; the
  // listeners themselves are bound once per open.
  const swipeHostRef = useRef<SwipeHost | null>(null);
  useLayoutEffect(() => {
    swipeHostRef.current = {
      state: () => {
        if (!open || closingRef.current || items.length < 2) return "off";
        return landed ? "ready" : "wait";
      },
      follows: () => !reduce,
      moving: () => springRef.current !== null,
      // The gesture speaks screen px.
      offset: () => stripOffset() * stage.scale,
      room: () => {
        const room = swipeRoom(centresRef.current, indexRef.current);
        return {
          next: room.next * stage.scale,
          previous: room.previous * stage.scale,
        };
      },
      touched: () => setTouched(true),
      start: () => {
        holdStrip();
        if (!canvasOwned || stepped) return;

        // The WebGL plane hands the opened piece to the DOM, which can slide.
        // In one commit, so no frame is painted with neither (or both).
        const taken = takeStill?.() ?? null;
        flushSync(() => {
          onStep?.();
          setStill(taken);
          setVideoVisible(true);
          setPlayback(true);
          setStepped(true);
          dispatch({ type: "take" });
        });
      },
      place: (offset) =>
        placeStrip(
          offset / stage.scale - (centresRef.current[indexRef.current] ?? 0),
        ),
      release: (by, velocity) => {
        if (by !== 0) {
          committedRef.current = true;
          indexRef.current += by;
          dispatch({ type: "commit", by });
        }
        settleStrip(velocity / stage.scale);
      },
      step,
    };
  });

  useEffect(() => {
    const root = overlayRef.current;
    if (!open || !root) return;

    const latest = () => swipeHostRef.current!;
    const bound = bindViewerSwipe(root, {
      state: () => latest().state(),
      follows: () => latest().follows(),
      moving: () => latest().moving(),
      offset: () => latest().offset(),
      room: () => latest().room(),
      touched: () => latest().touched(),
      start: () => latest().start(),
      place: (offset) => latest().place(offset),
      release: (by, velocity) => latest().release(by, velocity),
      step: (by) => latest().step(by),
    });
    swipeRef.current = bound;

    return () => {
      swipeRef.current = null;
      bound.dispose();
    };
  }, [open]);

  useEffect(() => {
    if (open) overlayRef.current?.focus({ preventScroll: true });
  }, [open]);

  useEffect(() => {
    if (open) onShow?.(index);
  }, [index, onShow, open]);

  useEffect(() => {
    return () => {
      closeTokenRef.current += 1;
      frameFlightRef.current?.cancel();
      flightRef.current?.stop();
      springRef.current?.stop();
    };
  }, []);

  useEffect(() => {
    if (!open) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        event.preventDefault();
        close();
        return;
      }

      if (closingRef.current) return;

      if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
        if (pending || event.target instanceof HTMLVideoElement) return;

        event.preventDefault();
        step(event.key === "ArrowRight" ? 1 : -1);
        return;
      }

      if (event.key !== "Tab") return;

      const root = overlayRef.current;
      if (!root) return;

      const focusable = Array.from(
        root.querySelectorAll<HTMLElement>(FOCUSABLE),
      ).filter((element) => element.getClientRects().length > 0);

      if (focusable.length === 0) {
        event.preventDefault();
        root.focus({ preventScroll: true });
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;

      if (event.shiftKey) {
        if (
          active === first ||
          active === root ||
          !(active instanceof Node) ||
          !root.contains(active)
        ) {
          event.preventDefault();
          last.focus({ preventScroll: true });
        }
        return;
      }

      // The dialog itself holds focus after an open. The drawer's trap does not
      // count it as inside, and would send the first Tab to the breadcrumb.
      if (
        active === last ||
        active === root ||
        !(active instanceof Node) ||
        !root.contains(active)
      ) {
        event.preventDefault();
        first.focus({ preventScroll: true });
      }
    }

    window.addEventListener("keydown", onKeyDown, true);

    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [close, open, pending, step]);

  const wasOpenRef = useRef(open);

  // Focus returns after a close commit, once the canvas is no longer inert.
  // The initial closed mount must not steal focus from the page.
  useEffect(() => {
    const wasOpen = wasOpenRef.current;
    wasOpenRef.current = open;
    if (open || !wasOpen) return;

    requestAnimationFrame(() => {
      if (document.querySelector(".cv-viewer:not([data-hidden])")) return;

      document
        .querySelector<HTMLElement>("[data-canvas-surface]")
        ?.focus({ preventScroll: true });
    });
  }, [open]);

  if (!item || !media) return null;

  const label = media.caption || media.alt || "Media viewer";
  const project = projectLabel(item.project);
  /** What a step announces; most pieces are captioned with the project itself. */
  const title =
    label.toLowerCase() === project.toLowerCase()
      ? project
      : `${project}, ${label}`;
  const chromeVisible = !pending && (reduce || ready);
  const captionIn = open && !closing && (reduce || ready);

  return (
    <div
      ref={overlayRef}
      className="cv-viewer"
      data-lenis-prevent
      data-closing={closing || undefined}
      data-hidden={!open || undefined}
      data-ready={chromeVisible || undefined}
      data-settled={(open && restored) || undefined}
      data-zooming={zooming || undefined}
      data-pending={pending || undefined}
      data-canvas-owned={(canvasOwned && !domMedia) || undefined}
      data-strip={strip.neighbours || undefined}
      data-start-at={startAt !== undefined ? startAt.toFixed(2) : "none"}
      role="dialog"
      aria-modal={open || undefined}
      aria-hidden={!open || undefined}
      aria-label={label}
      inert={!open}
      tabIndex={-1}
    >
      <div className="cv-viewer__backdrop" aria-hidden="true" onClick={close} />

      <div className="cv-viewer__stage">
        <div className="cv-viewer__slot">
          {/* The strip: every frame at its own place on it, moved as one. */}
          <div ref={trackRef} className="cv-viewer__track">
            {strip.pages.map((page) => {
              const entry = items[page.index];
              if (!entry) return null;

              const isCurrent = page.id === strip.current.id;
              const piece = entry.media;
              const onStrip = page.kind === "strip";
              const box = onStrip ? stage : viewport;
              const fitted = fitBox(
                piece.width,
                piece.height,
                box.width,
                box.height,
              );
              const scale = onStrip ? stage.scale : 1;
              const size = {
                width: fitted.width / scale,
                height: fitted.height / scale,
              };

              return (
                <div
                  key={page.id}
                  ref={isCurrent ? frameRef : undefined}
                  className="cv-viewer__frame"
                  data-current={isCurrent || undefined}
                  aria-hidden={!isCurrent || undefined}
                  inert={!isCurrent}
                  style={{
                    width: size.width,
                    height: size.height,
                    translate: `${centres[page.index]}px 0`,
                  }}
                  onClick={
                    isCurrent && closing && domMedia ? reopen : undefined
                  }
                >
                  {!isCurrent || domMedia ? (
                    <div className="cv-viewer__content">
                      <AnimatePresence initial={false}>
                        <motion.div
                          key={entry.key}
                          className="cv-viewer__slide"
                          data-media-id={piece.id}
                          data-media-kind={piece.kind}
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0 }}
                          transition={{
                            duration: reduce ? 0 : 0.18,
                            ease: "easeOut",
                          }}
                        >
                          {onStrip ? (
                            <StripMedia
                              media={piece}
                              width={fitted.width}
                              active={isCurrent && !strip.moving}
                              still={page.index === openedIndex ? still : null}
                            />
                          ) : piece.kind === "image" ? (
                            <MediaImage
                              media={piece}
                              alt={piece.alt}
                              priority
                              fullRes
                              sizes={`${size.width}px`}
                              className="cv-viewer__media"
                            />
                          ) : (
                            <>
                              <div
                                className="cv-viewer__video"
                                data-visible={videoVisible || undefined}
                              >
                                <MediaVideo
                                  media={piece}
                                  alt={piece.alt}
                                  className="cv-viewer__media"
                                  viewerOwned
                                  loopMuted
                                  deferPlayback={
                                    !playback || !isCurrent || strip.moving
                                  }
                                />
                              </div>
                              {posterVisible && entry.key === initialKey ? (
                                <div
                                  className="cv-viewer__poster"
                                  style={{
                                    ...focalStyle(piece.focal),
                                    backgroundImage: `url("${posterSrc ?? piece.poster.jpg}")`,
                                  }}
                                  aria-hidden="true"
                                />
                              ) : null}
                            </>
                          )}
                        </motion.div>
                      </AnimatePresence>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>

        {domMedia ? (
          <motion.p
            key={`${item.key}-project`}
            className="cv-viewer__caption"
            initial={false}
            animate={{
              opacity: closing ? 0 : chromeVisible ? 1 : 0,
            }}
            transition={{
              duration: closing ? 0.15 : reduce ? 0 : 0.18,
              ease: "easeOut",
            }}
          >
            <ProjectChip project={item.project} onProject={onProject} />
          </motion.p>
        ) : (
          <p
            className="cv-viewer__caption"
            style={{
              // The WebGL open owns this branch. The chip rides it: it starts
              // with the grow and lands with the tile, so it ignores the
              // `pending` gate that holds the close button back.
              // Do not swap this for a measured transform that follows the
              // tile: measured in PR #118 (pf-9cv.6 nit 5), flight frames went
              // 61-73ms -> 73-97ms and close 30-49ms -> 55-67ms for one 13px
              // absolutely positioned chip. Position stays CSS-only.
              opacity: captionIn ? 1 : 0,
              translate: captionIn || reduce ? "0 0" : "0 6px",
              transitionProperty: "opacity, translate",
              transitionDuration: reduce
                ? "0ms"
                : `${closing ? TRANSITION.closeCaptionMs : TRANSITION.growMs}ms`,
              transitionTimingFunction: "var(--ease-decelerate)",
              transitionDelay:
                closing || reduce ? "0ms" : `${TRANSITION.growDelayMs}ms`,
            }}
          >
            <ProjectChip project={item.project} onProject={onProject} />
          </p>
        )}
      </div>

      {/* The swipe without a gesture: out of sight until the keyboard reaches
          them, always there for a screen reader. */}
      {items.length > 1 ? (
        <>
          <button
            type="button"
            className="cv-viewer__step"
            data-side="previous"
            aria-label="Previous work"
            onClick={() => stepByButton(-1)}
          >
            <StepIcon d="M12 4l-6 6 6 6" />
          </button>
          <button
            type="button"
            className="cv-viewer__step"
            data-side="next"
            aria-label="Next work"
            onClick={() => stepByButton(1)}
          >
            <StepIcon d="M8 4l6 6-6 6" />
          </button>
          <p className="cv-viewer__live" aria-live="polite">
            {strip.visited && !closing
              ? `${title}, ${index + 1} of ${items.length}`
              : ""}
          </p>
        </>
      ) : null}

      <button
        type="button"
        className="cv-viewer__close"
        aria-label="Close media viewer"
        onClick={close}
      >
        <svg
          viewBox="0 0 20 20"
          width="18"
          height="18"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.6"
          strokeLinecap="round"
          aria-hidden="true"
          focusable="false"
        >
          <path d="M5 5l10 10M15 5L5 15" />
        </svg>
      </button>
    </div>
  );
}
