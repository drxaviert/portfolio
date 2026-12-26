"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from "react";
import { createPortal, flushSync } from "react-dom";
import { openLightbox, pauseInline } from "@/components/media/audio-state";
import { PositionDots } from "@/components/ui/position-dots";
import { openStrip } from "@/components/canvas/viewer-swipe";
import type { MediaManifest } from "@/lib/media-types";
import { pagePlace, useZoomSwipe } from "./use-zoom-swipe";
import {
  createMorph,
  onPage,
  restRadius,
  type Clock,
  type Piece,
} from "./zoom-morph";
import { coverBox, picturePose, type Box, type View } from "./zoom-pose";
import { ZoomPiece } from "./zoom-piece";
import {
  stagePages,
  turnRole,
  updateStage,
  type StageAction,
  type ZoomStage,
} from "./zoom-turn";
import "./media-zoom.css";
import { readMs, readToken } from "@/lib/motion-tokens";
import { prefersReducedMotion } from "@/lib/reduced-motion";

/**
 * Click an image or video in a case study to enlarge it. A video plays on in
 * the lightbox as a muted loop with no controls (`loopMuted`, the canvas
 * viewer's contract). ArrowLeft / ArrowRight step through the study's other
 * media and wrap at both ends; `MediaZoomProvider` supplies the reading order.
 * One frame goes from the old piece's size to the new one's while the two change
 * inside it (zoom-turn.ts, zoom-morph.ts).
 * The dots at the foot of the screen (position-dots.tsx) say so, and step on a
 * click; they stand in one place, whatever the picture. A finger swipes through them (use-zoom-swipe.ts): the pieces stand side by side
 * on a strip, a screen apart, and only the current one is mounted without touch.
 *
 * The thumbnail (`children`, rendered on the server) sits inside a button. The
 * lightbox is a native modal <dialog> in a portal: the top layer, the inert
 * page behind, focus on the dialog itself and back on the button. The picture
 * FLIPs between the thumbnail's rect and its fitted rect, `transform` only, on
 * the full-view dialog's timing from docs/design-system/motion.md ("Daily
 * painting card"): 450ms in-out cubic in, 300ms the same curve out, backdrop 250ms
 * in and 300ms out (CSS, keyed on `data-status`). Reduced motion swaps the
 * flight for a 150ms opacity crossfade.
 *
 * A drifting thumbnail (parallax.css) shows a cropped, slid picture, so the
 * flight has a second part on the same clock: the picture inside the lightbox
 * frame goes from the thumbnail's crop to whole, and back (zoom-pose.ts).
 */

// 450ms in-out cubic, not the 700ms quint: the quint front-loaded ~38% of the
// travel into the first frame and then crawled, which read as a lurch.
const OPEN_MS = 450;
const CLOSE_MS = 300; // --duration-medium-5
const REDUCED_MS = 150; // the dialog's reduced-motion crossfade
const OPEN_EASE = "cubic-bezier(0.65, 0, 0.35, 1)"; // in-out cubic
const CLOSE_EASE = "cubic-bezier(0.65, 0, 0.35, 1)"; // the open curve, same path back
const EXIT_BACKSTOP_MS = 1500;
const DECODE_CAP_MS = 250; // never hold a flight or a step longer than this for a decode

/** Pressing one of these is the control's business, never a dismiss. */
const CONTROLS = "button, .position-dots, .video-controls";

/** The pose that puts the lightbox picture exactly over the thumbnail. */
function flightFrom(thumb: DOMRect, frame: DOMRect) {
  const sx = thumb.width / frame.width;
  const sy = thumb.height / frame.height;
  const dx = thumb.left - frame.left;
  const dy = thumb.top - frame.top;

  return `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`;
}

/** Resolves when `ready` does or fails, and at the cap at the latest. */
const atMost = (ready: Promise<unknown> | undefined) =>
  Promise.race([
    Promise.resolve(ready).catch(() => undefined),
    new Promise<void>((resolve) => window.setTimeout(resolve, DECODE_CAP_MS)),
  ]);

/**
 * Whether the current piece is most of what is on screen. In a step two lie on
 * each other: the one on top decides, by how far it has faded.
 */
function isSeen(track: HTMLElement | null): boolean {
  const top = track?.querySelector<HTMLElement>("[data-top]");
  if (!top) return true;
  const covers = !(parseFloat(getComputedStyle(top).opacity) < 0.5);
  return covers === top.hasAttribute("data-current");
}

/** The step's timing, from the stylesheet. Read when a step is asked for. */
function readClock(dialog: HTMLElement | null): Clock {
  return {
    ms: readMs("--zoom-step", dialog) ?? 300,
    ease: readToken("--zoom-step-ease", dialog) || "ease-out",
    fadeMs: readMs("--zoom-step-fade", dialog) ?? 180,
    fadeEase: readToken("--zoom-step-fade-ease", dialog) || "ease-out",
  };
}

/** The drawn picture inside a media frame: the image or the clip itself. */
function assetOf(frame: HTMLElement): HTMLElement | null {
  return frame.querySelector<HTMLElement>(".media-asset");
}

/**
 * What a thumbnail shows right now: its frame, and the pose of the picture in it
 * (null when the picture simply fills the frame).
 */
type ThumbView = {
  frame: DOMRect;
  picture: string | null;
  /** The whole picture, cropped parts included. */
  box: Box;
};

function thumbView(
  host: HTMLElement | null,
  media: MediaManifest,
): ThumbView | null {
  const thumb = host?.querySelector<HTMLElement>(".media") ?? host;
  if (!thumb) return null;

  const frame = thumb.getBoundingClientRect();
  const asset = assetOf(thumb)?.getBoundingClientRect();
  const box = coverBox(asset ?? frame, media);

  return { frame, picture: asset ? picturePose(frame, box) : null, box };
}

/** A piece's proportions, for the stylesheet to fit it to the screen. */
const shapeOf = ({ width, height }: MediaManifest) =>
  ({ "--zoom-w": width, "--zoom-h": height }) as CSSProperties;

/**
 * What the opening flight shows of a piece: its frame and the picture in it, two
 * transforms on their way.
 */
function flightView({ page, frame, media }: Piece): View {
  const now = frame.getBoundingClientRect();
  const asset = assetOf(frame)?.getBoundingClientRect() ?? now;

  return {
    frame: onPage(page, now),
    picture: onPage(page, coverBox(asset, media)),
    radius: (restRadius() * now.width) / (frame.offsetWidth || now.width),
  };
}

/** A close from the middle of a step, in the one frame that is on screen. */
function flyHome(
  morph: ReturnType<typeof createMorph>,
  frame: HTMLElement,
  shown: ZoomEntry | undefined,
  thumb: ThumbView,
): Animation | null {
  const page = frame.parentElement;
  if (!page || !shown) return null;

  return morph.home(
    { page, frame, media: shown.media },
    {
      frame: onPage(page, thumb.frame),
      picture: onPage(page, thumb.box),
      // As the flight from rest ends: its corners are scaled with the frame.
      radius: (restRadius() * thumb.frame.width) / (frame.offsetWidth || 1),
    },
    { duration: CLOSE_MS, easing: CLOSE_EASE, fill: "forwards" },
  );
}

type ZoomEntry = {
  host: HTMLDivElement;
  media: MediaManifest;
  alt: string;
};

type ZoomGroup = {
  register: (entry: ZoomEntry) => () => void;
  list: () => ZoomEntry[];
};

const ZoomGroupContext = createContext<ZoomGroup | null>(null);

/**
 * Where one entry sits in reading order. Normally that is DOM order, which is
 * also the Tab order. A masonry row is the exception: it deals its figures into
 * columns, so the DOM runs column by column. Each cell carries the index it had
 * in the source, and all cells share the row as their anchor, so the row's
 * figures step 1, 2, 3 in the order they were written.
 */
function readingAnchor(host: HTMLElement): {
  anchor: Element;
  index: number;
} {
  const cell = host.closest<HTMLElement>("[data-masonry-index]");

  if (!cell) return { anchor: host, index: 0 };

  return {
    anchor: cell.closest("[data-masonry]") ?? cell,
    index: Number(cell.dataset.masonryIndex) || 0,
  };
}

function compareReadingOrder(a: HTMLElement, b: HTMLElement) {
  const left = readingAnchor(a);
  const right = readingAnchor(b);

  if (left.anchor === right.anchor) return left.index - right.index;

  return left.anchor.compareDocumentPosition(right.anchor) &
    Node.DOCUMENT_POSITION_FOLLOWING
    ? -1
    : 1;
}

/**
 * The study's media in reading order, so an open lightbox can step through it.
 * The MDX body sits inside one provider; each `MediaZoom` registers its
 * thumbnail on mount, and the group orders them when the lightbox opens (see
 * `readingAnchor`: source order inside a masonry row, DOM order elsewhere).
 * Mount order is not reading order: React may mount siblings in any order, and
 * the article can re-render underneath an open dialog.
 */
export function MediaZoomProvider({ children }: { children: ReactNode }) {
  const registry = useRef(new Map<HTMLDivElement, ZoomEntry>());

  const group = useMemo<ZoomGroup>(
    () => ({
      register(entry) {
        registry.current.set(entry.host, entry);

        return () => {
          registry.current.delete(entry.host);
        };
      },
      list() {
        return [...registry.current.values()]
          .filter((entry) => entry.host.isConnected)
          .sort((a, b) => compareReadingOrder(a.host, b.host));
      },
    }),
    [],
  );

  return (
    <ZoomGroupContext.Provider value={group}>
      {children}
    </ZoomGroupContext.Provider>
  );
}

/** Which piece is current, what is mounted beside it, and a step on its way. */
type ZoomView = ZoomStage & { entries: ZoomEntry[] };

const NOTHING: ZoomView = { entries: [], strip: openStrip(0, 0), turn: null };

export function MediaZoom({
  media,
  alt,
  children,
}: {
  media: MediaManifest;
  alt: string;
  children: ReactNode;
}) {
  const group = useContext(ZoomGroupContext);
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<ZoomView>(NOTHING);
  const viewRef = useRef<ZoomView>(NOTHING);
  /** The opening flight is over: the live region may speak. */
  const [landed, setLanded] = useState(false);
  const hostRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const closingRef = useRef(false);
  /** The opening flight: the frame's part and, for a cropped one, the picture's. */
  const openingRef = useRef<Animation[]>([]);
  /** The frame's change of size in a step. */
  const [morph] = useState(createMorph);
  const clockRef = useRef<Clock | null>(null);
  /** A click has started in the open lightbox (`onClickCapture`). */
  const clickedRef = useRef(false);
  /** The last press landed on a control, wherever it was let go. */
  const pressedControlRef = useRef(false);

  const setZoomView = useCallback((next: ZoomView) => {
    viewRef.current = next;
    setView(next);
  }, []);

  /**
   * Focus rests on the dialog, not on Close: a key pressed there would light the
   * ring of a button the reader never went to. Tab still reaches Close.
   */
  const focusDialog = useCallback(
    () => dialogRef.current?.focus({ preventScroll: true }),
    [],
  );

  const dispatch = useCallback(
    (action: StageAction) => {
      const now = viewRef.current;
      const next = updateStage(now, action, now.entries.length);
      if (next !== now) setZoomView({ entries: now.entries, ...next });
    },
    [setZoomView],
  );

  const readStrip = useCallback(
    () => ({
      strip: viewRef.current.strip,
      count: viewRef.current.entries.length,
    }),
    [],
  );

  /** Whether a finger may move the pieces: not before the picture has landed. */
  const swipeState = useCallback(() => {
    const dialog = dialogRef.current;
    if (!dialog || closingRef.current || viewRef.current.entries.length < 2) {
      return "off";
    }
    const flying = openingRef.current.some(
      (animation) => animation.playState === "running",
    );

    return dialog.dataset.status === "open" && !flying ? "ready" : "wait";
  }, []);

  /** The strip the pieces stand on (use-zoom-swipe.ts moves it). */
  const trackRef = useRef<HTMLDivElement>(null);

  /** One piece on or back, in place: the keys and the dots. */
  const stepInPlace = useCallback(
    (by: -1 | 1) => {
      clockRef.current = readClock(dialogRef.current);
      // Before the flight there is no picture to change: the new piece takes the
      // frame that is about to fly.
      const flown = dialogRef.current?.dataset.status === "open";
      dispatch(
        flown
          ? { type: "turn", by, seen: isSeen(trackRef.current) }
          : { type: "step", by },
      );
    },
    [dispatch],
  );

  /**
   * A close or a finger acts on what is on screen. Early in a step that is still
   * the piece before: it is the current one again. In one commit, as both go on
   * to measure or move it.
   */
  const backToSeen = useCallback(() => {
    if (viewRef.current.turn && !isSeen(trackRef.current)) {
      flushSync(() => dispatch({ type: "undo" }));
    }
  }, [dispatch]);

  const grab = useCallback(() => {
    if (!viewRef.current.turn) return;
    backToSeen();
    dispatch({ type: "over" });
  }, [backToSeen, dispatch]);

  const { join, freeze, welcomeTouch } = useZoomSwipe({
    open,
    rootRef: dialogRef,
    trackRef,
    at: view.strip.current.place,
    read: readStrip,
    state: swipeState,
    dispatch,
    grab,
    step: stepInPlace,
  });

  /** The picture is in its place: a finger may move it, a reader is told. */
  const arrive = useCallback(() => {
    setLanded(true);
    welcomeTouch();
  }, [welcomeTouch]);

  useEffect(() => {
    const host = hostRef.current;

    if (!group || !host) return;

    return group.register({ host, media, alt });
  }, [alt, group, media]);

  const requestClose = useCallback(() => {
    if (closingRef.current) return;
    backToSeen();

    const dialog = dialogRef.current;
    const frame = frameRef.current;

    closingRef.current = true;

    const finish = () => {
      closingRef.current = false;
      setOpen(false);
    };

    if (!dialog || !frame) {
      finish();
      return;
    }

    dialog.dataset.status = "close";
    freeze();

    // Fly home only to the thumbnail the lightbox opened from. After an arrow
    // step the picture belongs to another figure, which may be scrolled away,
    // so that close fades in place instead of travelling to an unseen rect.
    const { entries, strip } = viewRef.current;
    const { index } = strip.current;
    const onOpenerThumb =
      entries.length === 0 || entries[index]?.host === hostRef.current;

    // Hand the clip's time back while the thumbnail is still hidden: seek it
    // to where the lightbox will be when the flight lands (the lightbox keeps
    // playing), start it, and reveal it only once it has seeked.
    const zoomed = frame.querySelector("video");
    const thumbVideo = onOpenerThumb
      ? (hostRef.current?.querySelector("video") ?? null)
      : null;
    const thumbHidden =
      onOpenerThumb && hostRef.current?.dataset.flying === "true";
    let thumbReady: Promise<unknown> = Promise.resolve();

    if (
      thumbHidden &&
      zoomed &&
      thumbVideo &&
      Number.isFinite(zoomed.currentTime)
    ) {
      let target = zoomed.currentTime + CLOSE_MS / 1000;

      if (Number.isFinite(zoomed.duration) && zoomed.duration > 0) {
        target %= zoomed.duration;
      }

      thumbReady = new Promise<void>((resolve) => {
        thumbVideo.addEventListener("seeked", () => resolve(), { once: true });
        window.setTimeout(resolve, CLOSE_MS + 100);
      });

      try {
        thumbVideo.currentTime = target;
        void thumbVideo.play().catch(() => undefined);
      } catch {
        // A seek that cannot land keeps the thumbnail's own time.
      }
    }

    // The opener's thumbnail is not the landing spot after an arrow step, so
    // give it back now instead of leaving a hole until the flight ends.
    if (!onOpenerThumb && hostRef.current) {
      delete hostRef.current.dataset.flying;
      void hostRef.current
        .querySelector("video")
        ?.play()
        .catch(() => undefined);
    }

    // After an arrow step, fly to the shown figure's thumbnail when it is on
    // screen; only an unseen one falls back to the in-place fade.
    const shown = entries[index];
    let thumb = shown ? thumbView(shown.host, shown.media) : null;

    if (!onOpenerThumb && thumb) {
      const { width, height, top, right, bottom, left } = thumb.frame;
      const visible =
        width > 0 &&
        height > 0 &&
        bottom > 0 &&
        top < window.innerHeight &&
        right > 0 &&
        left < window.innerWidth;

      if (!visible) thumb = null;
    }

    const reduced = prefersReducedMotion();

    // A close can land during the opening flight. The frame's box is still
    // transformed then, so measure and start from the pose it is showing, and
    // cancel the flight before reading the fitted rect: getBoundingClientRect()
    // includes transforms, and the close would otherwise fly to a rect the size
    // of the halfway picture instead of the thumbnail.
    const opening = openingRef.current;
    openingRef.current = [];
    const flying = opening.length > 0;
    const pose = flying ? getComputedStyle(frame).transform : "none";
    const poseOpacity = flying ? getComputedStyle(frame).opacity || "1" : "1";
    const asset = assetOf(frame);
    const assetPose =
      (flying && asset && getComputedStyle(asset).transform) || "none";

    for (const animation of opening) animation.cancel();
    // In a step the frame is between two sizes, with a picture on its way out
    // still in it: they go home, or fade, as the one thing they look like.
    const changing = morph.active();
    const home =
      changing && thumb && !reduced
        ? flyHome(morph, frame, shown, thumb)
        : null;
    const fitted = frame.getBoundingClientRect();

    const animation =
      typeof frame.animate !== "function"
        ? null
        : home
          ? home
          : changing
            ? trackRef.current!.animate([{ opacity: 1 }, { opacity: 0 }], {
                duration: REDUCED_MS,
                easing: "linear",
                fill: "forwards",
              })
            : reduced || !thumb
              ? frame.animate([{ opacity: poseOpacity }, { opacity: 0 }], {
                  duration: REDUCED_MS,
                  easing: "linear",
                  fill: "forwards",
                })
              : frame.animate(
                  [
                    { transform: pose },
                    { transform: flightFrom(thumb.frame, fitted) },
                  ],
                  { duration: CLOSE_MS, easing: CLOSE_EASE, fill: "forwards" },
                );

    // The picture goes back into the thumbnail's crop on the same clock.
    if (
      animation &&
      !changing &&
      !reduced &&
      asset &&
      thumb &&
      (thumb.picture || assetPose !== "none")
    ) {
      asset.animate(
        [{ transform: assetPose }, { transform: thumb.picture ?? "none" }],
        { duration: CLOSE_MS, easing: CLOSE_EASE, fill: "forwards" },
      );
    }

    if (!animation) {
      finish();
      return;
    }

    let settled = false;
    const settle = () => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      finish();
    };
    const timer = window.setTimeout(settle, EXIT_BACKSTOP_MS);

    void Promise.all([
      animation.finished.catch(() => undefined),
      thumbReady,
    ]).then(settle);
  }, [backToSeen, freeze, morph]);

  const openZoom = useCallback(() => {
    const host = hostRef.current;
    const entries = group?.list() ?? [];
    const at = host ? entries.findIndex((entry) => entry.host === host) : -1;
    const own = host ? { host, media, alt } : null;

    setZoomView(
      at >= 0
        ? {
            entries,
            strip: openStrip(at, entries.length, { loop: true }),
            turn: null,
          }
        : { entries: own ? [own] : [], strip: openStrip(0, 1), turn: null },
    );
    clickedRef.current = false;
    pressedControlRef.current = false;
    setLanded(false);
    setOpen(true);
  }, [alt, group, media, setZoomView]);

  /** False when there is nowhere to go. */
  const step = useCallback(
    (by: -1 | 1) => {
      // A closing picture belongs to the thumbnail it is flying to.
      if (viewRef.current.entries.length < 2 || closingRef.current) {
        return false;
      }

      if (!join(by)) stepInPlace(by);
      return true;
    },
    [join, stepInPlace],
  );

  useLayoutEffect(() => {
    if (!open) return;

    const dialog = dialogRef.current;
    const frame = frameRef.current;

    if (!dialog || !frame) return;

    dialog.dataset.status = "initial";

    if (typeof dialog.showModal === "function") {
      if (!dialog.open) dialog.showModal();
    } else {
      dialog.setAttribute("open", "");
    }

    focusDialog();

    // Commit the initial backdrop state before switching to open, so the
    // browser has a start value to transition from.
    void dialog.getBoundingClientRect();

    // Hold the picture back until the full-res image is decoded: the flight
    // never starts on the blurry placeholder. The thumbnail stays visible
    // meanwhile; it is hidden only once the lightbox picture takes over.
    frame.style.visibility = "hidden";

    let cancelled = false;
    const host = hostRef.current;

    const video = frame.querySelector("video");
    const thumbVideo = host?.querySelector("video") ?? null;
    const handOff = () => thumbVideo?.pause();

    const fly = () => {
      // A close may have started during the decode wait: leave the lightbox
      // hidden and let the close finish; it must not open mid-dismiss.
      if (cancelled || closingRef.current) return;

      // The opener's own manifest, from the list taken when the lightbox opened:
      // the `media` prop would restart this effect when the article re-renders
      // underneath the dialog.
      const opener = viewRef.current.entries.find(
        (entry) => entry.host === host,
      );
      const thumb = opener ? thumbView(host, opener.media) : null;

      // The thumbnail kept playing during the wait: re-read its time so the
      // lightbox starts in step, and let the lightbox carry on from there.
      if (video && thumbVideo) {
        if (video.readyState >= 1) {
          const drift = Math.abs(video.currentTime - thumbVideo.currentTime);

          if (drift > 0.1) {
            try {
              video.currentTime = thumbVideo.currentTime;
            } catch {
              // A seek that cannot land keeps the seeded frame.
            }
          }
        }

        // Hand off only now, at flight start, so a close during the decode
        // wait leaves the thumbnail playing instead of paused forever.
        if (video.paused) {
          video.addEventListener("playing", handOff, { once: true });
        } else {
          thumbVideo.pause();
        }
      }

      frame.style.visibility = "";
      if (host) host.dataset.flying = "true";

      // The scrim fades in on the flight's own frame. Setting it when the
      // dialog opened dims the page for the whole decode wait with nothing
      // moving, which reads as a dim-only beat before the zoom.
      if (dialog.dataset.status === "initial") dialog.dataset.status = "open";

      if (typeof frame.animate !== "function") {
        arrive();
        return;
      }

      if (prefersReducedMotion() || !thumb) {
        openingRef.current = [
          frame.animate([{ opacity: 0 }, { opacity: 1 }], {
            duration: REDUCED_MS,
            easing: "linear",
          }),
        ];
      } else {
        const timing = { duration: OPEN_MS, easing: OPEN_EASE };
        const from = flightFrom(thumb.frame, frame.getBoundingClientRect());
        const asset = assetOf(frame);

        openingRef.current = [
          frame.animate([{ transform: from }, { transform: "none" }], timing),
        ];

        if (thumb.picture && asset) {
          openingRef.current.push(
            asset.animate(
              [{ transform: thumb.picture }, { transform: "none" }],
              timing,
            ),
          );
        }
      }

      void Promise.all(
        openingRef.current.map((animation) => animation.finished),
      ).then(arrive, () => undefined); // cancelled by a close
    };

    const img = frame.querySelector("img");
    let ready: Promise<unknown> = Promise.resolve();

    if (img && typeof img.decode === "function") {
      ready = img.decode().catch(() => undefined);
    } else if (video && thumbVideo) {
      // The lightbox clip is a fresh element that would start at 0: seed it
      // with the thumbnail's time and hold the flight until that frame is up.
      const at = thumbVideo.currentTime;

      ready = new Promise<void>((resolve) => {
        const seek = () => {
          if (Math.abs(video.currentTime - at) < 0.05) {
            resolve();
            return;
          }
          video.addEventListener("seeked", () => resolve(), { once: true });
          try {
            video.currentTime = at;
          } catch {
            resolve();
          }
        };

        if (video.readyState >= 1) seek();
        else video.addEventListener("loadedmetadata", seek, { once: true });
      });
    }

    void atMost(ready).then(fly);

    return () => {
      cancelled = true;
      for (const animation of openingRef.current) animation.cancel();
      openingRef.current = [];
      video?.removeEventListener("playing", handOff);
      if (host) delete host.dataset.flying;
    };
  }, [arrive, focusDialog, open]);

  // A step in place: the old piece holds until the new one's picture (an image, a
  // clip's poster) can be drawn, then the frame goes from one to the other
  // (zoom-morph.ts), then the old piece goes.
  const { turn } = view;
  useLayoutEffect(() => {
    const track = trackRef.current;
    if (!open || !track) return;

    const { entries, strip } = viewRef.current;
    const pieceOf = (selector: string, index: number) => {
      const page = track.querySelector<HTMLElement>(selector);
      const frame = page?.querySelector<HTMLElement>(".wd-lightbox-frame");
      const entry = entries[index];
      return page && frame && entry
        ? { page, frame, media: entry.media }
        : null;
    };
    const to = pieceOf("[data-current]", strip.current.index);
    const from =
      turn && pieceOf("[data-turn]:not([data-current])", turn.from.index);
    if (!turn || !to || !from) {
      morph.release(to);
      return;
    }
    const clock = clockRef.current ?? readClock(dialogRef.current);

    let cancelled = false;
    const next = (action: StageAction) => () => {
      if (!cancelled && !closingRef.current) dispatch(action);
    };

    if (turn.shown) {
      // A step during the opening flight goes on from where the flight has it.
      const opening = openingRef.current;
      openingRef.current = [];
      const seen =
        opening.length > 0 && !morph.active() ? flightView(from) : null;
      for (const animation of opening) animation.cancel();
      const arrived = opening.length > 0 ? arrive : undefined;

      void morph
        .turn(
          { from, to, top: to.page.hasAttribute("data-top") ? to : from },
          clock,
          { seen, still: prefersReducedMotion() },
        )
        .then(next({ type: "over" }))
        .then(arrived);
    } else {
      morph.hold(from, clock);
      const image = to.frame.querySelector("img");
      void atMost(image?.decode?.()).then(next({ type: "show" }));
    }

    return () => {
      cancelled = true;
    };
  }, [arrive, dispatch, morph, open, turn]);

  // A resize moves the places the frame is going between: the step lands.
  useEffect(() => {
    if (!open) return;
    const land = () => {
      if (!morph.active() || closingRef.current) return;
      morph.cancel();
      // At once, or the old piece stands behind the new one for a frame.
      if (viewRef.current.turn?.shown) {
        flushSync(() => dispatch({ type: "over" }));
      }
    };
    window.addEventListener("resize", land);
    return () => {
      window.removeEventListener("resize", land);
      morph.cancel();
    };
  }, [dispatch, morph, open]);

  // The piece that has left may have held the focus (its transport bar).
  const { place } = view.strip.current;
  useLayoutEffect(() => {
    const dialog = dialogRef.current;
    if (!open || !dialog) return;

    const focused = document.activeElement;
    if (!dialog.contains(focused) || trackRef.current?.contains(focused)) {
      focusDialog();
    }
  }, [focusDialog, open, place]);

  useEffect(() => {
    if (!open) return;

    const dialog = dialogRef.current;
    const returnFocus = buttonRef.current;

    // Listening on document puts this ahead of the drawer's window listener,
    // which skips an Escape that is already defaultPrevented: one Esc closes
    // the lightbox, the next one steps the drawer.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        if (!event.repeat) requestClose();
        return;
      }

      if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
      if (event.repeat) return;

      // The dialog covers the reader, so an arrow here never pans or scrolls
      // the page behind it; it steps the gallery and wraps at both ends.
      event.preventDefault();
      if (step(event.key === "ArrowRight" ? 1 : -1)) focusDialog();
    };

    document.addEventListener("keydown", onKeyDown);

    return () => {
      document.removeEventListener("keydown", onKeyDown);

      if (dialog?.open && typeof dialog.close === "function") dialog.close();

      if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
    };
  }, [focusDialog, open, requestClose, step]);

  const { strip } = view;
  const { index } = strip.current;
  const shown = view.entries[index];
  const shownMedia = shown?.media ?? media;
  const shownAlt = shown?.alt ?? alt;
  const hasSiblings = view.entries.length > 1;

  // One sound at a time. A clip with sound keeps the page's own clips down while
  // it is mounted; once there has been one, the lightbox does so until it closes,
  // or a step away would start the thumbnail behind it.
  const hasSound =
    shownMedia.kind === "video" &&
    shownMedia.controls === true &&
    shownMedia.hasAudio;
  const soundRef = useRef<(() => void) | null>(null);
  useEffect(() => {
    if (!open || !hasSound) return;
    soundRef.current ??= openLightbox();
    // The opener hands over to its own copy when the flight starts.
    if (viewRef.current.strip.visited) pauseInline();
  }, [hasSound, index, open]);
  useEffect(() => {
    if (!open) return;
    return () => {
      soundRef.current?.();
      soundRef.current = null;
    };
  }, [open]);

  return (
    <>
      <div className="wd-zoom" ref={hostRef}>
        {children}
        <button
          ref={buttonRef}
          type="button"
          className="wd-zoom-hit"
          aria-label={
            alt ? `Enlarge ${media.kind}: ${alt}` : `Enlarge ${media.kind}`
          }
          aria-haspopup="dialog"
          onClick={openZoom}
        />
      </div>

      {open
        ? createPortal(
            <dialog
              ref={dialogRef}
              className="wd-lightbox"
              data-dots={hasSiblings ? "true" : undefined}
              // The dialog holds the focus, and a name that changes under the
              // focus is read out: with siblings the live region says which.
              aria-label={
                hasSiblings
                  ? "Media viewer"
                  : shownAlt || `Enlarged ${shownMedia.kind}`
              }
              tabIndex={-1}
              onCancel={(event) => event.preventDefault()}
              onPointerDownCapture={(event) => {
                pressedControlRef.current =
                  event.target instanceof Element &&
                  event.target.closest(CONTROLS) !== null;
              }}
              onClickCapture={(event) => {
                // The first click of a double-click opens the dialog under the
                // cursor, so the second one arrives here with `detail` 2 and
                // would close what just opened, or step it when the dots lie
                // there. A multi-click gesture is one open and nothing more.
                if (event.detail <= 1) clickedRef.current = true;
                else if (!clickedRef.current) event.stopPropagation();
              }}
              onClick={(event) => {
                // Pressed on a control and let go beside it: that takes the
                // press back, it does not dismiss.
                if (pressedControlRef.current) return;
                if (event.detail <= 1) requestClose();
              }}
            >
              <div ref={trackRef} className="wd-lightbox-strip">
                {stagePages(view).map((page) => {
                  const entry = view.entries[page.index];
                  const isCurrent = page.id === strip.current.id;
                  const piece = entry?.media ?? media;
                  const role = turnRole(view, page);
                  // The old piece of a step stays where it is on the screen.
                  const { place } = role ? strip.current : page;

                  return (
                    <div
                      key={page.id}
                      className="wd-lightbox-page"
                      data-current={isCurrent || undefined}
                      data-turn={role}
                      data-top={turn?.top === page.id || undefined}
                      inert={!isCurrent}
                      style={{ transform: pagePlace(place) }}
                    >
                      <div
                        ref={isCurrent ? frameRef : undefined}
                        className="wd-lightbox-frame"
                        style={shapeOf(piece)}
                      >
                        <ZoomPiece
                          key={piece.id}
                          media={piece}
                          alt={entry?.alt ?? alt}
                          active={isCurrent && !strip.moving}
                          still={turn !== null}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
              {hasSiblings ? (
                <>
                  <p className="sr-only" aria-live="polite" aria-atomic="true">
                    {landed || strip.visited
                      ? `${index + 1} of ${view.entries.length}: ${shownAlt || shownMedia.kind}`
                      : null}
                  </p>
                  <PositionDots
                    className="wd-lightbox-dots"
                    count={view.entries.length}
                    index={index}
                    onStep={step}
                  />
                </>
              ) : null}
              <button
                type="button"
                className="wd-lightbox-close"
                aria-label="Close"
                onClick={(event) => {
                  event.stopPropagation();
                  requestClose();
                }}
              >
                <svg
                  viewBox="0 0 20 20"
                  width="16"
                  height="16"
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
            </dialog>,
            document.body,
          )
        : null}
    </>
  );
}
