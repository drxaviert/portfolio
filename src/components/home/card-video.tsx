"use client";

import { useEffect, useRef } from "react";
import { useReducedMotion } from "./use-reduced-motion";

/**
 * The main card's looping cover. The poster is already drawn by the server, so
 * the video only ever replaces a picture of its own first frame. It never
 * mounts under reduced motion, and it plays only while on screen.
 */
export function CardVideo({ src, poster }: { src: string; poster: string }) {
  const reduced = useReducedMotion();
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    // React does not reflect `muted` to the attribute; set it before play().
    video.muted = true;

    // Play only while the frame is on screen and the tab is visible. The
    // stacked (below md) card is mounted but display:none at desktop widths;
    // it never intersects, so it never decodes.
    let visible = false;
    const sync = () => {
      if (visible && !document.hidden) video.play().catch(() => {});
      else video.pause();
    };
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        sync();
      },
      { threshold: 0.25 },
    );
    observer.observe(video);
    document.addEventListener("visibilitychange", sync);

    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", sync);
    };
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
