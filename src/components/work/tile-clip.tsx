"use client";

import { type RefObject, useEffect, useRef, useState } from "react";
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
/** --duration-short-9, the fade to and from the still (index-grid.css). */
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
 * The clip a grid tile plays while it is the current one. Nothing is mounted or
 * requested until the tile has been that for a while; its window never waits for
 * the clip. It starts on the still's
 * own second (`thumb.at`; a clip's first frame is often blank) and fades in on
 * its first painted frame, so the picture comes alive in place. A piece that
 * fades in or out has blank frames where its loop meets: the still is back up
 * over those (`thumb.loop`). The clip stops the moment it is left, fades back to
 * the still and is dropped, so the next hover starts over. One that fails or is
 * refused never shows and the still stays.
 */
export function TileClip({
  video,
  active,
}: {
  video: ThumbVideo;
  active: boolean;
}) {
  const [mounted, setMounted] = useState(false);
  /** The clip is on screen, so leaving fades it out. */
  const shown = useRef(false);

  useEffect(() => {
    if (active && keepsStill()) return;

    let wait = 0;
    if (active) {
      wait = loaded.has(video.src)
        ? (readMs("--duration-short-1") ?? CLIP_AGAIN_MS)
        : (readMs("--duration-medium-5") ?? CLIP_INTENT_MS);
    } else if (shown.current) wait = readMs("--duration-short-9") ?? FADE_MS;
    const timer = window.setTimeout(() => setMounted(active), wait);

    return () => window.clearTimeout(timer);
  }, [active, video.src]);

  return mounted ? <Clip video={video} active={active} shown={shown} /> : null;
}

function Clip({
  video,
  active,
  shown,
}: {
  video: ThumbVideo;
  active: boolean;
  shown: RefObject<boolean>;
}) {
  const ref = useRef<HTMLVideoElement | null>(null);
  const [painted, setPainted] = useState(false);
  // One file for this hover: a swap mid-play would show the still again.
  const [src] = useState(() => {
    const { src: file } = clipForFps(video, lowFpsNow());

    return video.thumb?.at ? `${file}#t=${video.thumb.at}` : file;
  });
  const { from = 0, to = Infinity } = video.thumb?.loop ?? {};
  const seamless = from === 0 && to === Infinity;

  // The source is set here, not in the markup, so leaving can drop it and stop
  // the download with it.
  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    element.src = src;

    return () => {
      if (isWhole(element)) loaded.add(video.src);
      shown.current = false;
      element.pause();
      element.removeAttribute("src");
      element.load();
    };
  }, [src, video.src, shown]);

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
      const at = meta?.mediaTime ?? element.currentTime;
      const visible = at >= from && at < to - FADE_MS / 1000;
      shown.current = visible;
      setPainted(visible);
      if (!seamless && meta) frame = element.requestVideoFrameCallback(show);
    };

    // The still covers a play() the browser refuses.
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
  }, [active, from, to, seamless, video.fallback, shown]);

  return (
    <video
      ref={ref}
      className="wd-tile-clip"
      data-shown={active && painted ? "" : undefined}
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
