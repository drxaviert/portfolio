"use client";

import { createContext, useContext, useEffect, useRef, useState } from "react";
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

/** How far from the saved time still counts as having resumed there. */
const RESUME_TOLERANCE = 0.75;
/** A seek the browser ignored is retried this many times, then given up on. */
const RESUME_TRIES = 4;
/** The events after which a browser may finally accept a seek. */
const SEEK_READY = ["loadedmetadata", "loadeddata", "canplay", "playing"];

/**
 * Resuming has to survive a browser that is not ready to seek when the element
 * mounts (pf-3x9.54). A clip from a remote host mounts with nothing loaded, and
 * a seek set in `loadedmetadata` can be dropped or reset to 0 by the engine
 * (WebKit and a clip whose index is at the end of the file do this), which read
 * as the clip restarting. So the start position travels with the URL as a media
 * fragment, which every engine applies as part of loading (and which also shows
 * the right frame first, not the poster's), and the seek is then checked on each
 * event that can make the clip seekable and repeated until it holds. The time is
 * also kept while the clip plays, so it is not read back from an element that is
 * already being torn down.
 */
const SHOW_CAP_MS = 1200;

function Video({ src, poster }: { src: string; poster: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  // Frozen for this mount: a later re-render must not change the element's src.
  const [startAt] = useState(() => resumeTime(src));
  const source = startAt > 0 ? `${src}#t=${startAt.toFixed(2)}` : src;
  // A clip that resumes shows a frame other than the poster's, so it fades in
  // over the poster once that frame is drawn instead of cutting to it
  // (feature-cards.css). A clip from the start is the poster's own frame.
  const [shown, setShown] = useState(startAt <= 0);

  useEffect(() => {
    // React does not reflect `muted` to the attribute; set it before play().
    const video = ref.current;
    if (!video) return;
    video.muted = true;

    // Whether the clip is at the saved time (or there was none to go to).
    let landed = startAt <= 0;
    let tries = 0;

    const seek = () => {
      if (landed) return;
      // Nothing is known about the clip until its length is; try again later.
      if (!Number.isFinite(video.duration) || video.duration <= 0) return;
      // A clip is a loop: a time at or past the end would wrap to the start.
      if (startAt >= video.duration) {
        landed = true;
        return;
      }
      if (video.currentTime >= startAt - RESUME_TOLERANCE) {
        landed = true;
        return;
      }
      if (tries++ < RESUME_TRIES) video.currentTime = startAt;
    };

    // `timeupdate` runs while the clip plays; before the seek holds it would
    // record the restart from 0 over the time that is still waiting to be used.
    const track = () => {
      if (landed) rememberTime(src, video.currentTime);
    };

    for (const type of SEEK_READY) video.addEventListener(type, seek);
    video.addEventListener("timeupdate", track);
    seek();
    video.play()?.catch(() => {});

    // Never leave the clip hidden: a frame ready before this effect (cached, or
    // loaded before hydration) already fired its events, an error has nothing
    // to wait for, and a cap covers a stalled load.
    const reveal = () => setShown(true);
    if (video.readyState >= 2) reveal();
    video.addEventListener("error", reveal);
    const cap = window.setTimeout(reveal, SHOW_CAP_MS);

    return () => {
      for (const type of SEEK_READY) video.removeEventListener(type, seek);
      video.removeEventListener("timeupdate", track);
      video.removeEventListener("error", reveal);
      window.clearTimeout(cap);
      if (landed) rememberTime(src, video.currentTime);
    };
  }, [src, startAt]);

  return (
    <video
      ref={ref}
      className="fc-media"
      src={source}
      poster={poster}
      muted
      loop
      playsInline
      preload="metadata"
      data-resume={shown ? undefined : "pending"}
      onLoadedData={() => setShown(true)}
      onPlaying={() => setShown(true)}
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
