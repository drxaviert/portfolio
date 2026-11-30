"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import type { VideoMedia } from "@/lib/media-types";
import { useReducedMotion } from "@/components/home/use-reduced-motion";
import { beginPerf, perfEnabled } from "@/components/canvas/perf";

import { FadeInImg } from "./fade-in-img";

/**
 * A looping clip that costs nothing while it is off screen, or an adaptive
 * stream that the reader starts themselves.
 *
 * A short loop: the observer plays it as it enters and pauses it on the way out;
 * a hidden tab counts as out. Under `prefers-reduced-motion: reduce` it never
 * starts itself: the poster stays up and a real 44px button, with a visible
 * focus ring, is the only way in.
 *
 * A clip with an `hls` ladder is a different contract. It never autoplays and
 * never loops, it keeps native controls (keyboard reachable, no custom motion),
 * and the library is fetched only once the frame is near the viewport. Safari
 * and iOS take the native HLS path; everyone else gets hls.js over MSE, and a
 * browser with neither keeps the progressive MP4 source.
 *
 * `preload="none"` keeps the bytes for a clip the reader has not scrolled to.
 */
export function MediaVideo({
  media,
  alt,
  className = "",
  viewerOwned = false,
  loopMuted = false,
  deferPlayback = false,
}: {
  media: VideoMedia;
  alt: string;
  className?: string;
  /**
   * The focus viewer owns playback. It disables the IntersectionObserver
   * autoplay and, for an HLS piece, keeps the progressive MP4 fallback out of
   * the element until hls.js has attached, so the viewer never starts the MP4
   * and then gets an emptied source when the ladder arrives.
   */
  viewerOwned?: boolean;
  /**
   * The canvas viewer contract: use the progressive MP4, loop it, keep it
   * muted, hide controls and start it as soon as a frame is available.
   */
  loopMuted?: boolean;
  /**
   * Keep the canvas viewer's clip paused until the open flight has landed.
   * A playing 1080p layer is re-rastered every frame while it is transformed,
   * which stalls the opening frames; a paused first frame does not.
   */
  deferPlayback?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const reduce = useReducedMotion();
  const [playing, setPlaying] = useState(false);
  // The first drawn frame, which retires the poster overlay for good.
  const [framed, setFramed] = useState(false);

  const hlsUrl = media.hls?.url;
  const streaming = Boolean(hlsUrl) && !loopMuted;
  // A short loop draws its poster as an overlay so it can fade in over the
  // blur and out to the first frame. HLS keeps the native poster (its controls
  // must stay clickable); loopMuted sits under the viewer's own poster.
  const posterOverlay = !streaming && !loopMuted;

  useEffect(() => {
    if (streaming || viewerOwned || loopMuted) return;
    const video = videoRef.current;
    if (!video) return;

    let onScreen = false;
    let visible = !document.hidden;

    const sync = () => {
      if (onScreen && visible && !reduce) {
        void video.play().catch(() => {
          // A browser that refuses autoplay keeps the poster, which is the
          // same still the reduced-motion path shows.
        });
        return;
      }

      video.pause();
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        onScreen = entry.isIntersecting;
        sync();
      },
      { threshold: 0.25 },
    );

    observer.observe(video);

    const onVisibilityChange = () => {
      visible = !document.hidden;
      sync();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    sync();

    return () => {
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [reduce, streaming, viewerOwned, loopMuted]);

  // The canvas viewer wants a silent loop, not the reader's adaptive player.
  // Start on the first available frame and retry until the element actually
  // plays; no controls and no audio path exist in this mode.
  useEffect(() => {
    if (!loopMuted) return;

    const video = videoRef.current;
    if (!video) return;

    if (deferPlayback) {
      video.pause();
      return;
    }

    const start = () => {
      video.muted = true;
      video.loop = true;
      if (perfEnabled) {
        const endPlay = beginPerf("video-play", {
          id: media.id,
          viewer: true,
        });
        void video.play().then(
          () => endPlay({ ok: true }),
          () => endPlay({ ok: false }),
        );
        return;
      }
      void video.play().catch(() => {
        // A later canplay retries.
      });
    };

    video.addEventListener("canplay", start);
    video.addEventListener("loadeddata", start);
    start();

    return () => {
      video.removeEventListener("canplay", start);
      video.removeEventListener("loadeddata", start);
      video.pause();
    };
  }, [deferPlayback, loopMuted, media.id]);

  useEffect(() => {
    if (!hlsUrl || loopMuted) return;
    const video = videoRef.current;
    if (!video) return;

    let hls: { destroy: () => void } | null = null;
    let started = false;
    let cancelled = false;

    const attach = async () => {
      if (started || cancelled) return;
      started = true;

      // The order hls.js recommends: its own path first, native second, the mp4
      // <source> last. `canPlayType` is not a reliable native test — Safari
      // reports "maybe" and Chrome reports "maybe" for HLS it cannot demux — so
      // it only gets a say when there is no MediaSource to use.
      //
      // hls.js has to be imported to ask `Hls.isSupported()`, so probe the
      // capability it depends on first: no MSE and no ManagedMediaSource means
      // the library cannot work and the bytes are not worth fetching.
      const hasMediaSource =
        typeof MediaSource !== "undefined" || "ManagedMediaSource" in window;
      const nativeHls =
        video.canPlayType("application/vnd.apple.mpegurl") !== "";

      if (hasMediaSource) {
        // hls.js ships no .d.mts beside the light build; the full build's types
        // describe the same API, so cast to them rather than to `any`.
        const light = (await import(
          // @ts-expect-error TS7016: the light build has no declaration file.
          "hls.js/dist/hls.light.mjs"
        )) as typeof import("hls.js");
        const Hls = light.default;
        if (cancelled) return;

        if (Hls.isSupported()) {
          const instance = new Hls();
          instance.loadSource(hlsUrl);
          instance.attachMedia(video);
          hls = instance;
          return;
        }
      }

      // Older iOS: the element plays HLS itself. Everything else keeps the mp4.
      if (nativeHls) video.src = hlsUrl;
      else if (viewerOwned) video.src = media.mp4.url;
    };

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;
        observer.disconnect();
        void attach();
      },
      { threshold: 0.25 },
    );

    observer.observe(video);

    return () => {
      cancelled = true;
      observer.disconnect();
      hls?.destroy();
    };
  }, [hlsUrl, media.mp4.url, viewerOwned, loopMuted]);

  function toggle() {
    const video = videoRef.current;
    if (!video) return;

    if (video.paused) {
      if (perfEnabled) {
        const endPlay = beginPerf("video-play", { id: media.id, manual: true });
        void video.play().then(
          () => endPlay({ ok: true }),
          () => endPlay({ ok: false }),
        );
      } else {
        void video.play().catch(() => {});
      }
    } else {
      video.pause();
    }
  }

  return (
    <div
      className={["media", className].filter(Boolean).join(" ")}
      data-media-kind="video"
      style={
        {
          "--media-aspect": `${media.width} / ${media.height}`,
          ...(media.lqip ? { backgroundImage: `url("${media.lqip}")` } : {}),
        } as CSSProperties
      }
    >
      <video
        ref={videoRef}
        className="media-asset"
        width={media.width}
        height={media.height}
        poster={posterOverlay ? undefined : media.poster.jpg}
        crossOrigin={loopMuted ? "anonymous" : undefined}
        muted={loopMuted ? true : streaming ? !media.hasAudio : true}
        loop={loopMuted || !streaming}
        playsInline
        preload={loopMuted ? "auto" : "none"}
        controls={streaming && !loopMuted}
        autoPlay={loopMuted && !deferPlayback}
        aria-label={alt || undefined}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onPlaying={() => setFramed(true)}
      >
        {loopMuted ? (
          <source src={media.mp4.url} type="video/mp4" />
        ) : !streaming || !viewerOwned ? (
          <>
            {media.webm ? (
              <source src={media.webm.url} type="video/webm" />
            ) : null}
            <source src={media.mp4.url} type="video/mp4" />
          </>
        ) : null}
      </video>

      {posterOverlay ? (
        <picture
          className="media-poster"
          data-framed={framed ? "true" : undefined}
        >
          <source type="image/avif" srcSet={media.poster.avif} />
          <FadeInImg
            className="media-asset"
            src={media.poster.jpg}
            width={media.width}
            height={media.height}
            alt=""
            decoding="async"
          />
        </picture>
      ) : null}

      {reduce && !streaming && !loopMuted ? (
        <button
          type="button"
          className="media-play"
          aria-label={playing ? "Pause video" : "Play video"}
          onClick={toggle}
        >
          <svg
            viewBox="0 0 20 20"
            width="16"
            height="16"
            fill="currentColor"
            aria-hidden="true"
            focusable="false"
          >
            {playing ? (
              <path d="M6 4h3v12H6zM11 4h3v12h-3z" />
            ) : (
              <path d="M6 4.2v11.6L16 10z" />
            )}
          </svg>
        </button>
      ) : null}
    </div>
  );
}
