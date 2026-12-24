"use client";

import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useReducer,
  useRef,
  useState,
  type RefObject,
} from "react";
import { FallbackImg } from "@/components/media/fallback-img";
import { focalStyle } from "@/lib/media-focal";
import { maxStep } from "../carousel/carousel-math";
import type { MediaFocal } from "@/lib/media-types";
import "./feature-cards.css";

/**
 * A card's cover: a flat placeholder, or a poster with an optional video.
 * Ported from the approved feature-cards prototype (pf-3x9.44, since removed).
 */
export type Cover =
  | { placeholder: "bright" | "dark" }
  | {
      poster: string;
      video?: string;
      /** Which part the crop keeps (media-focal.ts); absent means the centre. */
      focal?: MediaFocal;
      placeholder?: undefined;
    };

/**
 * False until the client has filled the cards (feature-cards.tsx). Until then
 * each slide draws a static copy of its face from the server HTML, so a slow
 * load shows the covers; the filled face replaces it in the same commit, and
 * `true` is the default so other mounts of the carousel draw nothing extra.
 */
export const FeatureCardsReady = createContext(true);

/**
 * The server-rendered stand-in for a slide's face: the same markup as the
 * client face, with no video. It is dropped in the commit that mounts the
 * portal faces, so the poster and title stay where they are.
 */
export function FaceFallback({
  title,
  poster,
  focal,
  main,
  near = true,
}: {
  title: string;
  poster?: string;
  focal?: MediaFocal;
  main: boolean;
  near?: boolean;
}) {
  const ready = useContext(FeatureCardsReady);
  if (ready || !poster) return null;
  return (
    <Face
      title={title}
      cover={{ poster, focal }}
      playing={false}
      main={main}
      near={near}
    />
  );
}

/**
 * Whether a card's poster is worth fetching now (pf-h2p.32.3): the visible
 * slots, the one about to come in on a forward step (slot = slots) and the one
 * a back step brings round (the last slot). The other parked cards are laid
 * out under the stack, so `loading="lazy"` would still fetch them; they get
 * their poster once they come near and keep it (Face).
 */
export function posterNear(slot: number, total: number, slots: number) {
  return slot <= slots || slot >= total - 1;
}

/**
 * Whether a card is within one step of the screen (pf-3x9.146), so its poster
 * is worth having before the step starts: every card the furthest step could
 * bring into view, either way round the ring. Fetching at the step's start left
 * the arriving card blank for as long as the request took. One rule for every
 * layout; the client applies it once the front poster is in
 * (feature-cards.tsx), never on a Save-Data connection.
 */
export function posterAhead(slot: number, total: number, slots: number) {
  const reach = maxStep(slots);
  return slot < slots + reach || slot >= total - reach;
}

/**
 * Where each clip stopped, by src. A card that leaves the front slot (or is
 * covered by a drawer) unmounts its <video>, so the next mount of the same clip
 * seeks back here instead of starting at 0:00 (pf-3x9.51). Only the front card
 * ever has a decoder; the rest is one number per clip.
 */
const resumeAt = new Map<string, number>();

export function resumeTime(src: string) {
  return resumeAt.get(src) ?? 0;
}

export function rememberTime(src: string, time: number) {
  if (Number.isFinite(time) && time > 0) resumeAt.set(src, time);
}

/**
 * Puts a clip back at its start (pf-3x9.101): the saved time and the held frame
 * go, so the next mount shows the poster, which is the clip's own first frame.
 * Run while a drawer fully covers the card, so the change is never seen. Mounted
 * held copies of that clip redraw (the canvas empties) through the listeners.
 */
const resetListeners = new Set<() => void>();
/** Clips just reset: the next stop of their element holds no frame. */
const discard = new Set<string>();

export function resetClip(src: string) {
  resumeAt.delete(src);
  // A clip still mounted under the drawer (feature-cards.tsx underDrawer) stops
  // next, and must not draw its frame back over the reset.
  discard.add(src);
  const canvas = frames.get(src);
  if (canvas) canvas.width = canvas.height = 0;
  frames.delete(src);
  for (const listener of resetListeners) listener();
}

/**
 * The last frame each clip showed (pf-3x9.59). A clip that stops (its card left
 * the front, or a drawer covers the cards) unmounts its <video>, and the poster
 * underneath is the clip's first frame, which read as the card snapping back to
 * the start. So the unmounting <video> draws its current frame onto a canvas
 * here, and the card shows that until the clip plays again. One small canvas per
 * clip (18), sized to the card at its pixel ratio and capped at FRAME_MAX_WIDTH.
 *
 * A clip from another origin taints the canvas. A tainted canvas still shows
 * fine; only reading it back is blocked, and nothing here reads it
 * (no getImageData or toDataURL), so the media host needs no CORS headers.
 */
const frames = new Map<string, HTMLCanvasElement>();
const FRAME_MAX_WIDTH = 960;
/** A clip this close to its start still shows the poster's own frame. */
const FIRST_FRAME_S = 0.05;

/** Whether a clip has a held frame to show. */
export function hasFrame(src: string) {
  return frames.has(src);
}

/** Drops every held frame (the carousel is going away). */
export function clearFrames() {
  for (const canvas of frames.values()) canvas.width = canvas.height = 0;
  frames.clear();
}

/**
 * Draws `video`'s current frame into the clip's held canvas. Skipped while the
 * element has no frame to draw (not loaded, or still seeking to the saved time),
 * which keeps the older frame, still the one `resumeAt` matches. Also skipped for
 * a clip that is still on its first frame with nothing held: that frame is the
 * poster already (a warmed card that never played), so the copy would only cost
 * a draw inside the open commit (pf-3x9.115.10).
 */
export function holdFrame(src: string, video: HTMLVideoElement) {
  if (discard.has(src)) return;
  if (!frames.has(src) && video.currentTime < FIRST_FRAME_S) return;
  const { videoWidth, videoHeight } = video;
  if (video.readyState < 2 || !videoWidth || !videoHeight) return;
  // The video covers its box, so the frame needs the larger of the two ratios.
  const box = video.clientWidth > 0 && video.clientHeight > 0;
  const cover = box
    ? Math.max(video.clientWidth / videoWidth, video.clientHeight / videoHeight)
    : 1;
  const ratio = window.devicePixelRatio || 1;
  const scale = Math.min(1, cover * ratio, FRAME_MAX_WIDTH / videoWidth);
  const width = Math.max(1, Math.round(videoWidth * scale));
  const height = Math.max(1, Math.round(videoHeight * scale));
  let canvas = frames.get(src);
  if (!canvas) {
    canvas = document.createElement("canvas");
    frames.set(src, canvas);
  }
  canvas.width = width;
  canvas.height = height;
  try {
    canvas.getContext("2d")?.drawImage(video, 0, 0, width, height);
  } catch {
    // Nothing to hold: the poster stays.
    frames.delete(src);
  }
}

/** How far from the saved time still counts as having resumed there. */
const RESUME_TOLERANCE = 0.75;
/** A seek the browser ignored is retried this many times, then given up on. */
const RESUME_TRIES = 4;
/** A held frame stays over a resumed clip at most this long. */
const REVEAL_GIVE_UP_MS = 2000;
/** A clip playing this long has a frame on screen even without a frame callback. */
const PLAYING_SETTLE_MS = 120;
/** The events after which a browser may finally accept a seek. */
const SEEK_READY = ["loadedmetadata", "loadeddata", "canplay", "playing"];

/**
 * Resuming has to survive a browser that is not ready to seek when the element
 * mounts (pf-3x9.54). A clip from a remote host mounts with nothing loaded, and
 * a seek set in `loadedmetadata` can be dropped or reset to 0 by the engine
 * (WebKit and a clip whose index is at the end of the file do this), which read
 * as the clip restarting. So the start position travels with the URL as a media
 * fragment, which every engine applies as part of loading (and which also shows
 * the right frame first, not the poster's), and the seek is then checked on each
 * event that can make the clip seekable and repeated until it holds. The time is
 * also kept while the clip plays, so it is not read back from an element that is
 * already being torn down.
 */
const SHOW_CAP_MS = 1200;

/**
 * How many lines (1 or 2) the card title takes at its laid-out width, written
 * to the face as data-fc-lines so the caption strip grows for a long title
 * instead of cutting it with an ellipsis (pf-h2p.32). The face is laid out at
 * the wide card's width (--car-wide), so the count only changes on a resize or
 * a font swap, which the observer sees. Written to the DOM, not state, so a
 * resize does not re-render the carousel.
 */
function useTitleLines(
  faceRef: RefObject<HTMLSpanElement | null>,
  titleRef: RefObject<HTMLSpanElement | null>,
) {
  useLayoutEffect(() => {
    const face = faceRef.current;
    const text = titleRef.current;
    if (!face || !text) return;
    const measure = () => {
      const lineHeight = parseFloat(getComputedStyle(text).lineHeight);
      if (!(lineHeight > 0)) return;
      const lines = text.scrollHeight > lineHeight * 1.5 ? "2" : "1";
      if (face.dataset.fcLines !== lines) face.dataset.fcLines = lines;
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(text);
    void document.fonts?.ready.then(measure);
    return () => observer.disconnect();
  }, [faceRef, titleRef]);
}

function Video({
  src,
  poster,
  paused,
  onShown,
}: {
  src: string;
  poster: string;
  /**
   * The element stays mounted but stopped: the card left the main slot and is
   * kept for a moment (feature-cards.tsx HOLD_MS) so a card brought back plays
   * on with no remount. It stops on the frame it is showing.
   */
  paused: boolean;
  /** True once the clip has painted a frame at its resume time; false on unmount. */
  onShown: (shown: boolean) => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  // Frozen for this mount: a later re-render must not change the element's src.
  const [startAt] = useState(() => resumeTime(src));
  const source = startAt > 0 ? `${src}#t=${startAt.toFixed(2)}` : src;
  // A clip that resumes shows a frame other than the poster's, so it fades in
  // over the poster once that frame is drawn instead of cutting to it
  // (feature-cards.css). A clip from the start is the poster's own frame.
  const [shown, setShown] = useState(startAt <= 0);
  const landedRef = useRef(startAt <= 0);
  const pausedRef = useRef(paused);
  useEffect(() => {
    pausedRef.current = paused;
  });
  const shownRef = useRef(onShown);
  useEffect(() => {
    shownRef.current = onShown;
  });

  // Pause / resume in place (pf-3x9.62). A layout effect, so the pause is in the
  // commit that follows the step's slot change, ahead of the glide's first
  // paint. Mounted paused is not a state (a card is kept only after it played),
  // and the mount effect below starts a clip that is not paused.
  const firstRun = useRef(true);
  useLayoutEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (firstRun.current) {
      firstRun.current = false;
      if (!paused) return;
    }
    if (paused) {
      video.pause();
      if (landedRef.current) rememberTime(src, video.currentTime);
    } else if (video.paused) {
      video.play()?.catch(() => {});
    }
  }, [paused, src]);

  // Hold the frame the clip stops on (see `frames`). A layout cleanup runs while
  // the element is still attached, so its size is still known.
  useLayoutEffect(() => {
    const video = ref.current;
    return () => {
      if (video && landedRef.current) holdFrame(src, video);
    };
  }, [src]);

  useEffect(() => {
    // React does not reflect `muted` to the attribute; set it before play().
    const video = ref.current;
    if (!video) return;
    discard.delete(src);
    video.muted = true;

    // Whether the clip is at the saved time (or there was none to go to).
    let landed = startAt <= 0;
    let tries = 0;
    // The held frame hides only once a frame at the saved time has painted
    // (or after a moment, so a clip that never paints cannot hold it forever).
    let framed = false;
    let forced = false;
    let revealed = false;
    let waiting = false;
    // The held frame hides only once the clip is fully opaque (pf-3x9.62). The
    // clip fades in from 0 once it is shown (feature-cards.css), and the frame
    // is drawn over it, so hiding the frame at the first painted frame left the
    // bare poster (the clip's first frame, often grey) on show for the length
    // of that fade. A running opacity transition is the signal, not a timer.
    let frames: number[] = [];
    const settled = () => {
      // Only after reveal() has seen the saved-time frame: the opacity fade can
      // end earlier (the clip is shown at once when a frame is ready).
      if (revealed || !waiting) return;
      if (video.dataset.resume === "pending") return;
      const running = video
        .getAnimations?.()
        .some((animation) => animation.playState === "running");
      if (running) return;
      revealed = true;
      shownRef.current(true);
    };
    const reveal = () => {
      if (revealed || waiting || !framed || !(landed || forced)) return;
      waiting = true;
      setShown(true);
      // After React has committed the un-pending state, and after the fade ends.
      frames = [
        requestAnimationFrame(() => {
          frames = [requestAnimationFrame(settled)];
        }),
      ];
    };
    video.addEventListener("transitionend", settled);
    video.addEventListener("transitioncancel", settled);

    const seek = () => {
      if (landed) return;
      // Nothing is known about the clip until its length is; try again later.
      if (!Number.isFinite(video.duration) || video.duration <= 0) return;
      // A clip is a loop: a time at or past the end would wrap to the start.
      if (startAt >= video.duration) {
        landed = true;
      } else if (video.currentTime >= startAt - RESUME_TOLERANCE) {
        landed = true;
      } else if (tries++ < RESUME_TRIES) {
        video.currentTime = startAt;
      }
      landedRef.current = landed;
      reveal();
    };

    const onFrame = () => {
      framed = true;
      seek();
      reveal();
    };
    // `timeupdate` runs while the clip plays; before the seek holds it would
    // record the restart from 0 over the time that is still waiting to be used.
    const track = () => {
      if (landed) rememberTime(src, video.currentTime);
    };
    // Prefer the exact signal: a frame was handed to the compositor. A browser
    // can hold that callback back for a while when the page is busy (the
    // slide-in), long after the clip is playing, so a clip that has been
    // playing for PLAYING_SETTLE_MS counts as painted too.
    let frameCallback: number | undefined;
    let settle: number | undefined;
    const onPlaying = () => {
      window.clearTimeout(settle);
      settle = window.setTimeout(onFrame, PLAYING_SETTLE_MS);
    };
    if ("requestVideoFrameCallback" in video) {
      frameCallback = video.requestVideoFrameCallback(onFrame);
    }
    video.addEventListener("playing", onPlaying);
    const giveUp = window.setTimeout(() => {
      framed = true;
      forced = true;
      reveal();
    }, REVEAL_GIVE_UP_MS);

    for (const type of SEEK_READY) video.addEventListener(type, seek);
    video.addEventListener("timeupdate", track);
    seek();
    // A clip mounted paused (a warmed card) waits on its first frame.
    if (!pausedRef.current) video.play()?.catch(() => {});

    // Never leave the clip hidden: a frame ready before this effect (cached, or
    // loaded before hydration) already fired its events, an error has nothing
    // to wait for, and a cap covers a stalled load.
    const unhide = () => setShown(true);
    if (video.readyState >= 2) unhide();
    video.addEventListener("error", unhide);
    const cap = window.setTimeout(unhide, SHOW_CAP_MS);

    return () => {
      window.clearTimeout(giveUp);
      if (frameCallback !== undefined)
        video.cancelVideoFrameCallback(frameCallback);
      window.clearTimeout(settle);
      video.removeEventListener("playing", onPlaying);
      for (const type of SEEK_READY) video.removeEventListener(type, seek);
      video.removeEventListener("timeupdate", track);
      video.removeEventListener("error", unhide);
      video.removeEventListener("transitionend", settled);
      video.removeEventListener("transitioncancel", settled);
      for (const frame of frames) cancelAnimationFrame(frame);
      window.clearTimeout(cap);
      if (landed) rememberTime(src, video.currentTime);
      shownRef.current(false);
    };
  }, [src, startAt]);

  return (
    <video
      ref={ref}
      className="fc-media"
      src={source}
      poster={poster}
      muted
      loop
      playsInline
      preload="auto"
      data-resume={shown ? undefined : "pending"}
      onLoadedData={() => setShown(true)}
      onPlaying={() => setShown(true)}
    />
  );
}

/**
 * The clip's held frame, drawn over the poster and the video. It shows while the
 * clip is away, and keeps covering a resumed clip until that has painted a frame
 * at the saved time (`covered` false), so neither leaving nor returning shows
 * the poster. Empty (hidden) until the clip has played once.
 */
function HeldFrame({
  src,
  covered,
  playing,
}: {
  src: string;
  covered: boolean;
  playing: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  // Bumped when a clip was put back at its start, so the drawn copy is dropped.
  const [resets, bumpResets] = useReducer((n: number) => n + 1, 0);
  useEffect(() => {
    resetListeners.add(bumpResets);
    return () => void resetListeners.delete(bumpResets);
  }, []);

  useLayoutEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const held = frames.get(src);
    if (!held || !covered) {
      // Uncovered: the playing clip is the picture; drop the copy's pixels.
      canvas.hidden = true;
      if (!covered) canvas.width = canvas.height = 0;
      return;
    }
    canvas.width = held.width;
    canvas.height = held.height;
    canvas.getContext("2d")?.drawImage(held, 0, 0);
    canvas.hidden = false;
    // `playing` re-runs it when a clip stops, after its frame was just held.
  }, [src, covered, playing, resets]);

  return <canvas ref={ref} className="fc-media fc-held" hidden />;
}

export function Face({
  title,
  cover,
  playing,
  paused = false,
  main,
  enter = false,
  hold = false,
  near = true,
  ahead = false,
}: {
  title: string;
  cover: Cover;
  /** The clip's element is mounted: it plays, or is held paused (`paused`). */
  playing: boolean;
  /** Mounted but stopped (the card left the main slot a moment ago). */
  paused?: boolean;
  main: boolean;
  /**
   * Mounted mid-step (the carousel's seam copy). A face that appears already in
   * its main state would skip the 700 ms move into it, so this one draws its
   * non-main state first and flips to main once that has been computed, which
   * is what runs the transition on the card entering the main slot.
   */
  enter?: boolean;
  /** Keep the clip's last frame on show while it is not playing. */
  hold?: boolean;
  /** The poster is needed soon (posterNear); false defers its fetch. */
  near?: boolean;
  /** Within a step's reach (posterAhead): fetched outright, not lazily. */
  ahead?: boolean;
}) {
  // The clip has painted its first frame since it mounted.
  const [shown, setShown] = useState(false);
  const faceRef = useRef<HTMLSpanElement>(null);
  // Sticky: once the card has come near, its poster stays (no refetch, no
  // blank frame when it parks again).
  const [posterSeen, setPosterSeen] = useState(near);
  if (near && !posterSeen) setPosterSeen(true);
  const [entered, setEntered] = useState(!enter);
  useLayoutEffect(() => {
    if (entered) return;
    // Reading the style computes it, so the flip below is a change to animate.
    if (faceRef.current)
      getComputedStyle(faceRef.current).getPropertyValue("--fc-i");
    // A layout effect on purpose: the flip lands before the first paint, after
    // the style read above, so the browser sees non-main then main.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setEntered(true);
  }, [entered]);
  // A line never starts with the pipe: it stays with the word before it.
  const label = title.replaceAll(" |", " |");
  const titleRef = useRef<HTMLSpanElement>(null);
  useTitleLines(faceRef, titleRef);

  return (
    <span
      ref={faceRef}
      className="fc-face"
      aria-hidden="true"
      data-main={(main && entered) || undefined}
    >
      {/* The poster, the clip and the held frame share the one focal point. */}
      <span
        className="fc-frame media-tile"
        data-placeholder={cover.placeholder}
        style={
          cover.placeholder === undefined ? focalStyle(cover.focal) : undefined
        }
      >
        {cover.placeholder === undefined ? (
          <>
            <FallbackImg
              className="fc-media"
              src={posterSeen ? cover.poster : undefined}
              alt=""
              // Only the main card's poster is the first paint; the rest load
              // lazily, so the hidden orientation (the row on a phone, the
              // stack on a desktop) fetches nothing (pf-h2p.32.3).
              // A card within reach is mostly parked off screen, where lazy
              // waits until it shows: ask outright, behind everything else.
              loading={main || ahead ? "eager" : "lazy"}
              fetchPriority={ahead && !main ? "low" : undefined}
            />
            {playing && cover.video ? (
              <Video
                src={cover.video}
                poster={cover.poster}
                paused={paused}
                onShown={setShown}
              />
            ) : null}
            {hold && cover.video ? (
              <HeldFrame
                src={cover.video}
                // One rule: the held copy shows whenever no mounted clip is
                // showing its own frame. A clip that is not mounted (`playing`
                // false) always needs it, even when `paused` is set: a drawer
                // covering the cards sets `paused` on every face, and the
                // unmounted hover-paused ones read that as "my element holds
                // the frame", hid the copy and fell back to the poster
                // (pf-3x9.100).
                // A clip remounted paused at a saved time (a drawer closed
                // before it had landed, so nothing reset it) is covered the
                // same way until it has painted that frame (pf-3x9.101).
                covered={!playing || !shown}
                playing={playing}
              />
            ) : null}
          </>
        ) : null}
      </span>
      <span className="fc-title">
        <span ref={titleRef}>{label}</span>
      </span>
    </span>
  );
}
