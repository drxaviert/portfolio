"use client";

import { useEffect, useRef, useState } from "react";
import type {
  CSSProperties,
  KeyboardEvent,
  PointerEvent,
  RefObject,
} from "react";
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
};

const stop = (event: { stopPropagation: () => void }) =>
  event.stopPropagation();

/**
 * The transport for a case-study clip: play and pause, and mute plus a volume
 * slider when the clip has sound. It arrives with the clip, stays for
 * a few seconds of playback, then is hidden until the frame is hovered or
 * focused (always shown where there is no hover, and under reduced motion
 * where nothing autoplays).
 *
 * No progress bar or clock (pf-3x9.115.2): nothing here runs per frame.
 */
export function VideoControls({
  videoRef,
  onHold,
  hasAudio,
  label,
}: {
  videoRef: RefObject<HTMLVideoElement | null>;
  /** Reports the reader's pause state to the autoplay logic. */
  onHold: (patch: Partial<PlaybackHold>) => void;
  hasAudio: boolean;
  label: string;
}) {
  const barRef = useRef<HTMLDivElement | null>(null);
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

    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);
    const onVolume = () => {
      setMuted(video.muted);
      setVolume(video.volume);
      if (video.volume > 0) lastVolume.current = video.volume;
    };

    video.addEventListener("play", onPlay);
    video.addEventListener("playing", onPlay);
    video.addEventListener("pause", onPause);
    video.addEventListener("volumechange", onVolume);

    setPlaying(!video.paused);
    onVolume();

    return () => {
      video.removeEventListener("play", onPlay);
      video.removeEventListener("playing", onPlay);
      video.removeEventListener("pause", onPause);
      video.removeEventListener("volumechange", onVolume);
    };
  }, [videoRef]);

  function toggle() {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      onHold({ userPaused: false });
      void video.play().catch(() => {});
    } else {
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
            style={{ "--vc-volume": shown } as CSSProperties}
            onPointerDown={onVolDown}
            onPointerMove={onVolMove}
            onPointerUp={onVolEnd}
            onPointerCancel={onVolEnd}
            onLostPointerCapture={onVolEnd}
            onKeyDown={onVolKey}
          >
            <div ref={volTrackRef} className="video-controls-track">
              <div className="video-controls-fill" />
              <div className="video-controls-thumb" />
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
