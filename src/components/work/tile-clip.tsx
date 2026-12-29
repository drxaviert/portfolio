"use client";

import { useEffect, useRef, useState } from "react";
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

/** A pointer crossing the grid passes a tile faster than this: no request. */
export const CLIP_INTENT_MS = 100;
/** --duration-short-9, the fade back to the still (index-grid.css). */
const FADE_MS = 200;

/** Reduced motion and data saver keep the still. */
function keepsStill(): boolean {
  const { saveData, reducedData } = readFpsSignals();

  return prefersReducedMotion() || Boolean(saveData || reducedData);
}

/**
 * The clip a grid tile plays while it is the current one. Nothing is mounted or
 * requested until the pointer has rested on the tile. The still underneath is
 * not the clip's first frame (which is often blank), so the clip fades in on
 * its first painted frame; it stops the moment it is left, fades back to the
 * still and is dropped, so the next hover starts from the top. A clip that
 * fails or is refused never shows and the still stays.
 */
export function TileClip({
  video,
  active,
}: {
  video: ThumbVideo;
  active: boolean;
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    if (active && keepsStill()) return;

    const wait = active
      ? CLIP_INTENT_MS
      : (readMs("--duration-short-9") ?? FADE_MS);
    const timer = window.setTimeout(() => setMounted(active), wait);

    return () => window.clearTimeout(timer);
  }, [active]);

  return mounted ? <Clip video={video} active={active} /> : null;
}

function Clip({ video, active }: { video: ThumbVideo; active: boolean }) {
  const ref = useRef<HTMLVideoElement | null>(null);
  const [painted, setPainted] = useState(false);
  // One file for this hover: a swap mid-play would show the still again.
  const [src] = useState(() => clipForFps(video, lowFpsNow()).src);

  // The source is set here, not in the markup, so leaving can drop it and stop
  // the download with it.
  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    element.src = src;

    return () => {
      element.pause();
      element.removeAttribute("src");
      element.load();
    };
  }, [src]);

  useEffect(() => {
    const element = ref.current;
    if (!element) return;

    if (!active) {
      element.pause();
      return;
    }

    let live = true;
    const show = () => {
      if (live) setPainted(true);
    };

    // The still covers a play() the browser refuses.
    Promise.resolve(element.play()).catch(() => {});
    if (typeof element.requestVideoFrameCallback === "function") {
      element.requestVideoFrameCallback(show);
    } else {
      element.addEventListener("timeupdate", show, { once: true });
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
    };
  }, [active, video.fallback]);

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
