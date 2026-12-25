"use client";

import { useEffect, useRef, useState } from "react";
import type { CSSProperties } from "react";
import { focalStyle } from "@/lib/media-focal";
import type { VideoMedia } from "@/lib/media-types";
import { useReducedMotion } from "@/components/home/use-reduced-motion";
import { beginPerf, perfEnabled } from "@/components/canvas/perf";
import {
  claimSound,
  joinAudio,
  lightboxOpen,
  onLightboxClosed,
  openLightbox,
  readAudio,
} from "./audio-state";
import { PARALLAX_FRAME, PARALLAX_LAYER } from "./parallax";
import { VideoControls } from "./video-controls";
import type { PlaybackHold } from "./video-controls";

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
  corsMedia = true,
  controls = false,
  parallax = false,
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
  /**
   * Fetch the clip and its poster in CORS mode (`loopMuted` only), which the
   * canvas viewer needs to upload frames to WebGL. A viewer that only plays the
   * clip passes false: a CORS fetch of the poster replaces the page's no-cors
   * copy in the browser's memory cache, so the next copy of the thumbnail (the
   * drawer's swap snapshot) re-fetches it and paints grey until it lands.
   */
  corsMedia?: boolean;
  /**
   * Draw the case-study transport (play, scrubber with time, mute when the
   * clip has sound) over the frame. An HLS clip outside `loopMuted` keeps its
   * native controls. With `loopMuted` the clip still loops and starts muted,
   * but the reader may unmute it.
   */
  controls?: boolean;
  /**
   * Drift inside the frame as the page scrolls (parallax.css). The transport bar
   * and the play button are the picture's siblings, so they stay put.
   */
  parallax?: boolean;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const reduce = useReducedMotion();
  const [playing, setPlaying] = useState(false);
  const hold = useRef<PlaybackHold>({ userPaused: false, scrubbing: false });

  const hlsUrl = media.hls?.url;
  const streaming = Boolean(hlsUrl) && !loopMuted;
  /**
   * A clip opted in with `controls` that has an audio track can be heard: it
   * shares mute and volume through `audio-state.ts`, which starts it muted.
   * A refused play() leaves it paused on its poster with the play button up.
   */
  const sound = controls && media.hasAudio && !streaming;
  const [blocked, setBlocked] = useState(false);

  useEffect(() => {
    if (streaming || viewerOwned || loopMuted) return;
    const video = videoRef.current;
    if (!video) return;

    let onScreen = false;
    let visible = !document.hidden;
    const leave: (() => void)[] = [];

    if (sound) {
      leave.push(
        joinAudio(video),
        claimSound(video),
        onLightboxClosed(() => sync()),
      );
    }

    const sync = () => {
      // The lightbox copy owns the sound; the thumbnail stays where the
      // zoom hand-off left it until the lightbox closes.
      if (sound && lightboxOpen()) return;
      if (
        onScreen &&
        visible &&
        !reduce &&
        !hold.current.userPaused &&
        !hold.current.scrubbing
      ) {
        void video.play().then(
          () => setBlocked(false),
          (error: unknown) => {
            // A browser that refuses autoplay keeps the poster, which is the
            // same still the reduced-motion path shows. A sound clip also
            // raises the bar so the reader can start it.
            if (sound && (error as DOMException)?.name === "NotAllowedError") {
              setBlocked(true);
            }
          },
        );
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

    // The first gesture on the page lifts a browser's autoplay block.
    // A gesture on the clip itself is the reader operating its own controls
    // (play, pause, enlarge): leave it to them.
    const onGesture = (event: Event) => {
      const frame = video.closest(".wd-zoom, .media");
      if (event.target instanceof Node && frame?.contains(event.target)) return;
      if (lightboxOpen()) return;
      if (video.paused) sync();
    };

    document.addEventListener("visibilitychange", onVisibilityChange);
    if (sound) {
      document.addEventListener("pointerdown", onGesture);
      document.addEventListener("keydown", onGesture);
    }
    sync();

    return () => {
      for (const fn of leave) fn();
      document.removeEventListener("pointerdown", onGesture);
      document.removeEventListener("keydown", onGesture);
      observer.disconnect();
      document.removeEventListener("visibilitychange", onVisibilityChange);
    };
  }, [reduce, streaming, viewerOwned, loopMuted, sound]);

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

    let started = false;
    const leaveAudio = sound ? joinAudio(video) : undefined;
    const leaveBox = sound ? openLightbox() : undefined;
    const start = () => {
      // The lightbox of a sound clip opens as the inline clip sounds; any other
      // lightbox clip is a silent loop.
      if (!sound && (!controls || !started)) video.muted = true;
      started = true;
      video.loop = true;
      if (hold.current.userPaused || hold.current.scrubbing) return;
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
      leaveAudio?.();
      leaveBox?.();
      video.pause();
    };
  }, [controls, deferPlayback, loopMuted, media.id, sound]);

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

  const showBar = controls && (!streaming || loopMuted);

  return (
    <div
      className={["media", parallax && PARALLAX_FRAME, className]
        .filter(Boolean)
        .join(" ")}
      data-media-kind="video"
      data-needs-gesture={blocked ? "true" : undefined}
      style={
        {
          "--media-aspect": `${media.width} / ${media.height}`,
          ...focalStyle(media.focal),
        } as CSSProperties
      }
    >
      <video
        ref={videoRef}
        className={parallax ? `media-asset ${PARALLAX_LAYER}` : "media-asset"}
        width={media.width}
        height={media.height}
        poster={media.poster.jpg}
        crossOrigin={loopMuted && corsMedia ? "anonymous" : undefined}
        // Every clip starts muted, native controls included. Only a sound
        // clip can carry the reader's unmute over from its other copy.
        muted={sound ? readAudio().muted : true}
        loop={loopMuted || !streaming}
        playsInline
        preload={loopMuted ? "auto" : "none"}
        controls={streaming && !loopMuted}
        autoPlay={loopMuted && !deferPlayback}
        aria-label={alt || undefined}
        onPlay={() => {
          setPlaying(true);
          setBlocked(false);
        }}
        onPause={() => setPlaying(false)}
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

      {showBar ? (
        <VideoControls
          videoRef={videoRef}
          onHold={(patch) => {
            Object.assign(hold.current, patch);
          }}
          duration={media.duration}
          hasAudio={media.hasAudio}
          label={alt}
        />
      ) : null}

      {!showBar && reduce && !streaming && !loopMuted ? (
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
