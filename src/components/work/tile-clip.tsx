"use client";

import {
  type RefObject,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import type { ThumbVideo } from "@/lib/media";
import { readMs } from "@/lib/motion-tokens";
import { prefersReducedMotion } from "@/lib/reduced-motion";
import {
  clipForFps,
  DROP_CHECK_MS,
  lowFpsNow,
  markDowngraded,
  readFpsSignals,
  shouldDowngrade,
} from "@/lib/thumb-fps";

/**
 * How long a tile stays the open one before its clip is asked for: until its
 * window is open (`--duration-medium-5`, as `--wd-wall-open` is). A sweep across the grid opens
 * tile after tile and requests nothing.
 */
export const CLIP_INTENT_MS = 300;
/** `--duration-short-1`: a clip already here in full costs nothing to start. */
export const CLIP_AGAIN_MS = 100;
/** --duration-short-9, the fade between the still and the clip (index-grid.css). */
const FADE_MS = 200;

/** Reduced motion and data saver keep the still. */
function keepsStill(): boolean {
  const { saveData, reducedData } = readFpsSignals();

  return prefersReducedMotion() || Boolean(saveData || reducedData);
}

/** Clips this page has loaded to the end: the browser's cache has them. */
const loaded = new Set<string>();

/** Every second of it has arrived. */
function isWhole({ buffered, duration }: HTMLVideoElement) {
  return (
    buffered.length === 1 &&
    buffered.start(0) < 0.1 &&
    buffered.end(0) > duration - 0.1
  );
}

/**
 * Where each clip was left, by `src`: the second, and the canvas its frame is on.
 * It outlives the tile, so a filter, the way back from a study and a tile
 * mounted again for any other reason find it as it was. At most a canvas a
 * clip, 1.6MB at the row encode's 480 lines.
 */
const left = new Map<string, { at: number; canvas: HTMLCanvasElement }>();

/** Test seam: every tile shows its still again. */
export function forgetClips(): void {
  left.clear();
  loaded.clear();
}

/** Copies a picture onto `canvas` in its own size. */
function draw(
  picture: HTMLVideoElement | HTMLCanvasElement,
  canvas: HTMLCanvasElement,
) {
  const isVideo = picture instanceof HTMLVideoElement;
  canvas.width = isVideo ? picture.videoWidth : picture.width;
  canvas.height = isVideo ? picture.videoHeight : picture.height;
  // Another origin's clip taints the canvas, which still shows it.
  canvas.getContext("2d")?.drawImage(picture, 0, 0);
}

/**
 * The clip a grid tile plays while it is the current one. Nothing is mounted or
 * requested until the tile has been that for a while; its window never waits for
 * the clip.
 *
 * One rule: a clip goes on from the picture the tile shows. The first time that
 * is the still, so it starts on the still's own second (`thumb.at`; a clip's
 * first frame is often blank) and fades in on its first painted frame. Left, it
 * stops on the frame it is on. That frame is kept on a canvas and the video is
 * dropped, so there is one video at a time and leaving ends its download; a
 * paused video would go on loading and hold its connection. The next hover
 * starts a video at that second, under the canvas's cover until it has painted.
 *
 * A piece that fades in or out has blank frames where its loop meets: the still
 * is back up over those (`thumb.loop`), and a clip left there starts from the
 * still again. One that fails or is refused never shows: the picture stays.
 */
export function TileClip({
  video,
  active,
}: {
  video: ThumbVideo;
  active: boolean;
}) {
  const [mounted, setMounted] = useState(false);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  /** The mounted clip has been on screen. */
  const seen = useRef(false);

  useLayoutEffect(() => {
    const element = canvas.current;
    const was = left.get(video.src);
    if (!element || !was || was.canvas === element) return;

    draw(was.canvas, element);
    element.toggleAttribute("data-held", true);
    left.set(video.src, { at: was.at, canvas: element });
  }, [video.src]);

  useEffect(() => {
    if (active && keepsStill()) return;

    let wait = 0;
    if (active) {
      wait = loaded.has(video.src)
        ? (readMs("--duration-short-1") ?? CLIP_AGAIN_MS)
        : (readMs("--duration-medium-5") ?? CLIP_INTENT_MS);
      // Left half faded in, it finishes: the canvas shows the frame in full.
    } else if (seen.current) wait = readMs("--duration-short-9") ?? FADE_MS;
    const timer = window.setTimeout(() => setMounted(active), wait);

    return () => window.clearTimeout(timer);
  }, [active, video.src]);

  return (
    <>
      <canvas ref={canvas} className="wd-tile-clip" />
      {mounted ? (
        <Clip video={video} active={active} canvas={canvas} seen={seen} />
      ) : null}
    </>
  );
}

function Clip({
  video,
  active,
  canvas,
  seen,
}: {
  video: ThumbVideo;
  active: boolean;
  /** Shows the frame the clip was left on while it has `data-held`. */
  canvas: RefObject<HTMLCanvasElement | null>;
  seen: RefObject<boolean>;
}) {
  const ref = useRef<HTMLVideoElement | null>(null);
  /** On screen, and how it came: over the still, or over its own held frame. */
  const [shown, setShown] = useState<"fade" | "cut" | null>(null);
  /** The second of the last frame seen on screen, for a clip with blank ends. */
  const lastSeen = useRef<number | null>(null);
  // One file for this hover: a swap mid-play would show the still again.
  const [file] = useState(() => clipForFps(video, lowFpsNow()).src);
  const stillAt = video.thumb?.at;
  const { from = 0, to = Infinity } = video.thumb?.loop ?? {};
  const seamless = from === 0 && to === Infinity;

  // The source is set here, not in the markup, so leaving can drop it and stop
  // the download with it. A layout effect: the frame is on the canvas in the
  // same paint the video goes.
  useLayoutEffect(() => {
    const element = ref.current;
    const cover = canvas.current;
    if (!element || !cover) return;

    const start = left.get(video.src)?.at ?? stillAt;
    element.src = start ? `${file}#t=${start}` : file;

    return () => {
      if (isWhole(element)) loaded.add(video.src);
      element.pause();
      // Never on screen: what the tile shows has not changed.
      if (seen.current) {
        const at = seamless ? element.currentTime : lastSeen.current;
        const holds =
          at !== null && element.readyState >= 2 && element.videoWidth > 0;
        if (holds) {
          draw(element, cover);
          left.set(video.src, { at, canvas: cover });
        } else left.delete(video.src);
        cover.toggleAttribute("data-held", holds);
      }
      seen.current = false;
      lastSeen.current = null;
      setShown(null);
      element.removeAttribute("src");
      element.load();
    };
  }, [file, stillAt, seamless, video.src, canvas, seen]);

  // The clip is up: the held frame under it goes in the same paint.
  useLayoutEffect(() => {
    if (shown && seen.current) canvas.current?.removeAttribute("data-held");
  }, [shown, canvas, seen]);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    if (!active) {
      element.pause();
      return;
    }

    let live = true;
    let frame = 0;
    const show = (_now?: unknown, meta?: { mediaTime: number }) => {
      if (!live) return;
      const time = meta?.mediaTime ?? element.currentTime;
      const visible = time >= from && time < to - FADE_MS / 1000;
      lastSeen.current = visible ? time : null;
      if (visible) seen.current = true;
      const next = canvas.current?.hasAttribute("data-held") ? "cut" : "fade";
      setShown((was) => (visible ? (was ?? next) : null));
      if (!seamless && meta) frame = element.requestVideoFrameCallback(show);
    };

    // The picture stays over a play() the browser refuses.
    Promise.resolve(element.play()).catch(() => {});
    if (typeof element.requestVideoFrameCallback === "function") {
      frame = element.requestVideoFrameCallback(show);
    } else {
      element.addEventListener("timeupdate", show, { once: seamless });
    }

    const check = window.setTimeout(() => {
      const quality = element.getVideoPlaybackQuality?.();
      if (video.fallback && quality && shouldDowngrade(quality)) {
        markDowngraded();
      }
    }, DROP_CHECK_MS);

    return () => {
      live = false;
      window.clearTimeout(check);
      element.removeEventListener("timeupdate", show);
      if (frame) element.cancelVideoFrameCallback(frame);
    };
  }, [active, from, to, seamless, video.fallback, canvas, seen]);

  return (
    <video
      ref={ref}
      className="wd-tile-clip"
      data-shown={shown ?? undefined}
      width={video.width}
      height={video.height}
      muted
      loop
      playsInline
      preload="auto"
      tabIndex={-1}
    />
  );
}
