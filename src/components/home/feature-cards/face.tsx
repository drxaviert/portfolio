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

function Video({ src, poster }: { src: string; poster: string }) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    // React does not reflect `muted` to the attribute; set it before play().
    const video = ref.current;
    if (!video) return;
    video.muted = true;
    video.play()?.catch(() => {});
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
