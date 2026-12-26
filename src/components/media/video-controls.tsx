"use client";

import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, PointerEvent, RefObject } from "react";
import { useControlsIntro } from "./controls-intro";
import "./video-controls.css";

/**
 * What the controls and the owner of the autoplay logic have to agree on. A
 * ref, not state: the observer reads it from an event callback, and writing it
 * must never re-render the clip.
 */
export type PlaybackHold = {
  /** The reader paused it. The observer does not resume it. */
  userPaused: boolean;
  /** A scrub drag is under way; the observer stays out of the way. */
  scrubbing: boolean;
};

const KEY_STEP = 5;

function clock(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return "0:00";
  const whole = Math.floor(seconds);
  const m = Math.floor(whole / 60);
  const s = whole % 60;
  return `${m}:${s < 10 ? "0" : ""}${s}`;
}

/**
 * Progress is two compositor-only writes: the fill scales from its left edge
 * and the thumb (as wide as the track, dot at its right end) slides by a
 * percentage of itself. No `left`, `width` or inherited custom property, so
 * a frame of playback never touches layout.
 */
function paintFraction(
  fill: HTMLElement | null,
  thumb: HTMLElement | null,
  fraction: number,
) {
  if (fill) fill.style.transform = `scaleX(${fraction})`;
  if (thumb) thumb.style.transform = `translateX(${(fraction - 1) * 100}%)`;
}

const stop = (event: { stopPropagation: () => void }) =>
  event.stopPropagation();

/**
 * The transport for a case-study clip: play and pause, a scrubber with the
 * time, and mute when the clip has sound. It arrives with the clip, stays for
 * a few seconds of playback, then is hidden until the frame is hovered or
 * focused (always shown where there is no hover, and under reduced motion
 * where nothing autoplays).
 *
 * Progress is written straight to two transforms and a text node from a rAF
 * loop that runs only while the clip plays, is on screen and the bar is shown
 * (or scrubbed); timeupdate/seeked keep it right otherwise. A playing clip
 * never re-renders React.
 */
export function VideoControls({
  videoRef,
  onHold,
  duration: fallbackDuration,
  hasAudio,
  label,
}: {
  videoRef: RefObject<HTMLVideoElement | null>;
  /** Reports the reader's pause and scrub state to the autoplay logic. */
  onHold: (patch: Partial<PlaybackHold>) => void;
  /** The manifest's duration, until the element knows its own. */
  duration: number;
  hasAudio: boolean;
  label: string;
}) {
  const barRef = useRef<HTMLDivElement | null>(null);
  const trackRef = useRef<HTMLDivElement | null>(null);
  const sliderRef = useRef<HTMLDivElement | null>(null);
  const nowRef = useRef<HTMLSpanElement | null>(null);
  const totalRef = useRef<HTMLSpanElement | null>(null);
  const resumeRef = useRef(false);
  const scrubRef = useRef(false);
  const userPausedRef = useRef(false);
  const fillRef = useRef<HTMLDivElement | null>(null);
  const thumbRef = useRef<HTMLDivElement | null>(null);
  /** Re-evaluates whether the progress loop should run. */
  const syncRef = useRef<(() => void) | null>(null);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(true);
  const [volume, setVolume] = useState(1);
  const volumeRef = useRef<HTMLDivElement | null>(null);
  const volTrackRef = useRef<HTMLDivElement | null>(null);
  const lastVolume = useRef(1);
  const volDrag = useRef(false);

  useControlsIntro(videoRef, barRef);

  useEffect(() => {
    const video = videoRef.current;
    const bar = barRef.current;
    if (!video || !bar) return;

    let raf = 0;
    let lastShown = -1;
    let lastFraction = -1;
    let onScreen = true;

    const length = () =>
      Number.isFinite(video.duration) && video.duration > 0
        ? video.duration
        : fallbackDuration;

    const paint = () => {
      const total = length();
      const now = Math.min(video.currentTime, total);
      const fraction = total > 0 ? now / total : 0;
      if (fraction !== lastFraction) {
        lastFraction = fraction;
        paintFraction(fillRef.current, thumbRef.current, fraction);
      }
      const whole = Math.floor(now);
      if (whole !== lastShown) {
        lastShown = whole;
        if (nowRef.current) nowRef.current.textContent = clock(now);
        const slider = sliderRef.current;
        if (slider) {
          slider.setAttribute("aria-valuenow", String(whole));
          slider.setAttribute(
            "aria-valuetext",
            `${clock(now)} of ${clock(total)}`,
          );
        }
      }
    };

    /**
     * The bar is visible to the reader. `pointer-events` flips with the
     * opacity at the start of every show/hide (hover, focus, intro), so one
     * computed read, taken only when such a transition starts, answers for
     * every rule in the stylesheet.
     */
    const shown = () =>
      scrubRef.current || getComputedStyle(bar).pointerEvents !== "none";

    const wanted = () => !video.paused && onScreen && shown();

    const frame = () => {
      paint();
      raf = wanted() ? requestAnimationFrame(frame) : 0;
    };

    /** Start or stop the per-frame loop; timeupdate/seeked cover the gaps. */
    const sync = () => {
      if (wanted()) {
        if (!raf) {
          paint();
          raf = requestAnimationFrame(frame);
        }
      } else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
        paint();
      }
    };

    const onPlay = () => {
      setPlaying(true);
      sync();
    };
    const onPause = () => {
      setPlaying(false);
      sync();
      paint();
    };
    const onMeta = () => {
      if (totalRef.current) totalRef.current.textContent = clock(length());
      sliderRef.current?.setAttribute(
        "aria-valuemax",
        String(Math.floor(length())),
      );
      paint();
    };
    const onVolume = () => {
      setMuted(video.muted);
      setVolume(video.volume);
      if (video.volume > 0) lastVolume.current = video.volume;
    };
    const onFade = (event: TransitionEvent) => {
      if (event.target === bar && event.propertyName === "opacity") sync();
    };

    const observer = new IntersectionObserver((entries) => {
      onScreen = entries[entries.length - 1].isIntersecting;
      sync();
    });
    observer.observe(bar);
    syncRef.current = sync;

    video.addEventListener("play", onPlay);
    video.addEventListener("playing", onPlay);
    video.addEventListener("pause", onPause);
    video.addEventListener("seeked", paint);
    video.addEventListener("timeupdate", paint);
    video.addEventListener("loadedmetadata", onMeta);
    video.addEventListener("durationchange", onMeta);
    video.addEventListener("volumechange", onVolume);
    bar.addEventListener("transitionrun", onFade);

    setPlaying(!video.paused);
    onVolume();
    onMeta();
    sync();

    return () => {
      cancelAnimationFrame(raf);
      observer.disconnect();
      syncRef.current = null;
      video.removeEventListener("play", onPlay);
      video.removeEventListener("playing", onPlay);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("seeked", paint);
      video.removeEventListener("timeupdate", paint);
      video.removeEventListener("loadedmetadata", onMeta);
      video.removeEventListener("durationchange", onMeta);
      video.removeEventListener("volumechange", onVolume);
      bar.removeEventListener("transitionrun", onFade);
    };
  }, [videoRef, fallbackDuration]);

  function total(video: HTMLVideoElement) {
    return Number.isFinite(video.duration) && video.duration > 0
      ? video.duration
      : fallbackDuration;
  }

  function toggle() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      userPausedRef.current = false;
      onHold({ userPaused: false });
      void video.play().catch(() => {});
    } else {
      userPausedRef.current = true;
      onHold({ userPaused: true });
      video.pause();
    }
  }

  function toggleMute() {
    const video = videoRef.current;
    if (!video) return;
    if (video.muted || video.volume === 0) {
      // Unmuting from zero restores the last audible level.
      if (video.volume === 0) video.volume = lastVolume.current || 1;
      video.muted = false;
    } else {
      video.muted = true;
    }
  }

  /** Dragging to 0 mutes; raising from 0 unmutes. */
  function setLevel(next: number) {
    const video = videoRef.current;
    if (!video) return;
    const level = Math.min(1, Math.max(0, next));
    if (level > 0) lastVolume.current = level;
    video.volume = level;
    video.muted = level === 0;
  }

  function volFraction(event: PointerEvent<HTMLDivElement>) {
    const rect = volTrackRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return 0;
    return (event.clientX - rect.left) / rect.width;
  }

  function onVolDown(event: PointerEvent<HTMLDivElement>) {
    stop(event);
    if (event.button !== 0 && event.pointerType === "mouse") return;
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.focus({ preventScroll: true });
    volDrag.current = true;
    volumeRef.current?.setAttribute("data-dragging", "true");
    setLevel(volFraction(event));
  }

  function onVolMove(event: PointerEvent<HTMLDivElement>) {
    if (volDrag.current) setLevel(volFraction(event));
  }

  function onVolEnd(event: PointerEvent<HTMLDivElement>) {
    if (!volDrag.current) return;
    volDrag.current = false;
    volumeRef.current?.removeAttribute("data-dragging");
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
  }

  function onVolKey(event: KeyboardEvent<HTMLDivElement>) {
    const video = videoRef.current;
    if (!video) return;
    const now = video.muted ? 0 : video.volume;
    let next: number;
    switch (event.key) {
      case "ArrowRight":
      case "ArrowUp":
        next = now + 0.05;
        break;
      case "ArrowLeft":
      case "ArrowDown":
        next = now - 0.05;
        break;
      case "PageUp":
        next = now + 0.1;
        break;
      case "PageDown":
        next = now - 0.1;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
    setLevel(next);
  }

  function seekTo(fraction: number) {
    const video = videoRef.current;
    if (!video) return;
    const clamped = Math.min(1, Math.max(0, fraction));
    video.currentTime = clamped * total(video);
    paintFraction(fillRef.current, thumbRef.current, clamped);
    if (nowRef.current) nowRef.current.textContent = clock(video.currentTime);
  }

  function fractionAt(event: PointerEvent<HTMLDivElement>) {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0) return 0;
    return (event.clientX - rect.left) / rect.width;
  }

  function onPointerDown(event: PointerEvent<HTMLDivElement>) {
    stop(event);
    if (event.button !== 0 && event.pointerType === "mouse") return;
    const video = videoRef.current;
    if (!video) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    event.currentTarget.focus({ preventScroll: true });
    resumeRef.current = !video.paused;
    scrubRef.current = true;
    onHold({ scrubbing: true });
    barRef.current?.setAttribute("data-scrubbing", "true");
    syncRef.current?.();
    if (resumeRef.current) video.pause();
    seekTo(fractionAt(event));
  }

  function onPointerMove(event: PointerEvent<HTMLDivElement>) {
    if (!scrubRef.current) return;
    seekTo(fractionAt(event));
  }

  function endScrub(event: PointerEvent<HTMLDivElement>) {
    if (!scrubRef.current) return;
    scrubRef.current = false;
    onHold({ scrubbing: false });
    barRef.current?.removeAttribute("data-scrubbing");
    syncRef.current?.();
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    const video = videoRef.current;
    if (video && resumeRef.current && !userPausedRef.current) {
      void video.play().catch(() => {});
    }
    resumeRef.current = false;
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    // The lightbox steps its gallery on the arrows and closes on Escape from a
    // document listener; the slider owns its own keys.
    const video = videoRef.current;
    if (!video) return;
    const length = total(video);
    let next: number | null = null;
    switch (event.key) {
      case "ArrowRight":
      case "ArrowUp":
        next = video.currentTime + KEY_STEP;
        break;
      case "ArrowLeft":
      case "ArrowDown":
        next = video.currentTime - KEY_STEP;
        break;
      case "PageUp":
        next = video.currentTime + length * 0.1;
        break;
      case "PageDown":
        next = video.currentTime - length * 0.1;
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = length;
        break;
      default:
        return;
    }
    event.preventDefault();
    event.stopPropagation();
    seekTo(next / length);
  }

  const silent = muted || volume === 0;
  const shown = silent ? 0 : volume;
  const percent = Math.round(shown * 100);
  const noun = label ? ` ${label}` : "";

  return (
    <div
      ref={barRef}
      className="video-controls"
      role="group"
      aria-label="Video controls"
      // A finger on the bar works the bar, whatever holds the clip.
      data-no-swipe=""
      // Up from the first frame; `useControlsIntro` takes it down.
      data-intro="true"
      onClick={stop}
      onDoubleClick={stop}
      onPointerDown={stop}
      onPointerUp={stop}
      onKeyDown={(event) => {
        // Space and Enter on a button must not bubble to a dialog or trigger.
        if (event.key === " " || event.key === "Enter") event.stopPropagation();
      }}
    >
      <button
        type="button"
        className="video-controls-button"
        aria-label={playing ? `Pause video${noun}` : `Play video${noun}`}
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

      <span className="video-controls-time" aria-hidden="true">
        <span ref={nowRef}>0:00</span>
      </span>

      <div
        ref={sliderRef}
        className="video-controls-slider"
        role="slider"
        tabIndex={0}
        aria-label="Seek"
        aria-valuemin={0}
        aria-valuemax={Math.floor(fallbackDuration)}
        aria-valuenow={0}
        aria-valuetext={`0:00 of ${clock(fallbackDuration)}`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endScrub}
        onPointerCancel={endScrub}
        onLostPointerCapture={endScrub}
        onKeyDown={onKeyDown}
      >
        <div ref={trackRef} className="video-controls-track">
          <div ref={fillRef} className="video-controls-fill" />
          <div ref={thumbRef} className="video-controls-thumb" />
        </div>
      </div>

      <span
        className="video-controls-time video-controls-total"
        aria-hidden="true"
      >
        <span ref={totalRef}>{clock(fallbackDuration)}</span>
      </span>

      {hasAudio ? (
        <div ref={volumeRef} className="video-controls-volume">
          <button
            type="button"
            className="video-controls-button"
            aria-label={silent ? "Unmute" : "Mute"}
            onClick={toggleMute}
          >
            <svg
              viewBox="0 0 20 20"
              width="16"
              height="16"
              fill="currentColor"
              aria-hidden="true"
              focusable="false"
            >
              <path d="M3 7.5h3L10 4v12l-4-3.5H3z" />
              {silent ? (
                <path
                  d="M13 7.5l4 5M17 7.5l-4 5"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  fill="none"
                />
              ) : (
                <path
                  d={
                    shown < 0.5
                      ? "M13 7.5a3.5 3.5 0 010 5"
                      : "M13 7a4 4 0 010 6M15 5a7 7 0 010 10"
                  }
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  fill="none"
                />
              )}
            </svg>
          </button>
          <div
            className="video-controls-volume-slider"
            role="slider"
            tabIndex={0}
            aria-label="Volume"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            aria-valuetext={`${percent}%`}
            onPointerDown={onVolDown}
            onPointerMove={onVolMove}
            onPointerUp={onVolEnd}
            onPointerCancel={onVolEnd}
            onLostPointerCapture={onVolEnd}
            onKeyDown={onVolKey}
          >
            <div ref={volTrackRef} className="video-controls-track">
              <div
                className="video-controls-fill"
                style={{ transform: `scaleX(${shown})` }}
              />
              <div
                className="video-controls-thumb"
                style={{ transform: `translateX(${(shown - 1) * 100}%)` }}
              />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
