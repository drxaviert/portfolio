"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "./use-reduced-motion";

/**
 * The main card's looping cover. The poster is already drawn by the server, so
 * the video only ever replaces a picture of its own first frame. It never
 * mounts under reduced motion.
 */
export function CardVideo({ src, poster }: { src: string; poster: string }) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    // React does not reflect `muted` to the attribute; set it before play().
    video.muted = true;
    video.play().catch(() => {});
  }, [src, reduced]);

  if (reduced) return null;

  return (
    <video
      ref={ref}
      className="fc-media"
      src={src}
      poster={poster}
      muted
      loop
      playsInline
      preload="metadata"
    />
  );
}
