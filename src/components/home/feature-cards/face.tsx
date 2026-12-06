"use client";

import { createContext, useContext, useEffect, useRef } from "react";
import "./feature-cards.css";

/**
 * A card's cover: a flat placeholder, or a poster with an optional video.
 * Ported from the approved feature-cards prototype (pf-3x9.44, since removed).
 */
export type Cover =
  | { placeholder: "bright" | "dark" }
  | { poster: string; video?: string; placeholder?: undefined };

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
  main,
}: {
  title: string;
  poster?: string;
  main: boolean;
}) {
  const ready = useContext(FeatureCardsReady);
  if (ready || !poster) return null;
  return <Face title={title} cover={{ poster }} playing={false} main={main} />;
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

function Video({ src, poster }: { src: string; poster: string }) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    // React does not reflect `muted` to the attribute; set it before play().
    const video = ref.current;
    if (!video) return;
    video.muted = true;

    const start = () => {
      const at = resumeTime(src);
      // A clip is a loop: a time at or past the end would wrap to the start.
      if (at > 0 && (!video.duration || at < video.duration)) {
        video.currentTime = at;
      }
      video.play()?.catch(() => {});
    };
    if (video.readyState >= 1) start();
    else video.addEventListener("loadedmetadata", start, { once: true });

    return () => {
      video.removeEventListener("loadedmetadata", start);
      rememberTime(src, video.currentTime);
    };
  }, [src]);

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

export function Face({
  title,
  cover,
  playing,
  main,
}: {
  title: string;
  cover: Cover;
  playing: boolean;
  main: boolean;
}) {
  // A line never starts with the pipe: it stays with the word before it.
  const label = title.replaceAll(" |", " |");

  return (
    <span className="fc-face" aria-hidden="true" data-main={main || undefined}>
      <span className="fc-frame" data-placeholder={cover.placeholder}>
        {cover.placeholder === undefined ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="fc-media" src={cover.poster} alt="" />
            {playing && cover.video ? (
              <Video src={cover.video} poster={cover.poster} />
            ) : null}
          </>
        ) : null}
      </span>
      <span className="fc-title">
        <span>{label}</span>
      </span>
    </span>
  );
}
