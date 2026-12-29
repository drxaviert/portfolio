"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { MediaImage } from "@/components/media/media-image";
import { MediaVideo } from "@/components/media/media-video";
import type { CanvasStill } from "./infinite-canvas";
import type { MediaManifest } from "@/lib/media-types";

/**
 * One item on the focus viewer's strip. A neighbour is only a picture: the image
 * at the size it is drawn, or a clip's poster. One that is stepped to by key is
 * `full`: its largest image. A clip's file is
 * fetched when the item becomes the current one and the strip has stopped, and
 * its picture stays on top until the first frame is on screen.
 *
 * `still` is the opened piece as the WebGL plane showed it: it covers the slide
 * while the DOM loads the same media, so the take-over changes no pixel.
 */
export function StripMedia({
  media,
  width,
  full = false,
  active,
  still,
}: {
  media: MediaManifest;
  /** Drawn width, for the image's `sizes`. */
  width: number;
  full?: boolean;
  /** The current item, at rest: its clip plays. */
  active: boolean;
  still: CanvasStill | null;
}) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const [begun, setBegun] = useState(active);
  const [painted, setPainted] = useState(false);
  const isVideo = media.kind === "video";
  const startAt = still?.time;

  if (active && !begun) setBegun(true);

  const mountStill = useCallback(
    (host: HTMLDivElement | null) => {
      if (host && still) host.replaceChildren(still.element);
    },
    [still],
  );

  // The image under a still: drop the still once it has decoded.
  useEffect(() => {
    if (isVideo || !still || painted) return;
    const image = rootRef.current?.querySelector("img");
    if (!image) return;

    let cancelled = false;
    image.decode().then(
      () => {
        if (!cancelled) setPainted(true);
      },
      // A file that never loads keeps the still.
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [isVideo, painted, still]);

  // The clip under its picture: drop the picture on the first presented frame,
  // from the canvas's time when the still has one.
  useEffect(() => {
    if (!isVideo || !begun || painted) return;
    const video = rootRef.current?.querySelector("video");
    if (!video) return;

    let cancelled = false;
    let request = 0;
    let timer = 0;

    const reveal = () => {
      if (!cancelled) setPainted(true);
    };
    const awaitFrame = () => {
      if (typeof video.requestVideoFrameCallback === "function") {
        request = video.requestVideoFrameCallback(reveal);
      } else if (video.readyState >= 2) {
        timer = window.setTimeout(reveal, 180);
      } else {
        video.addEventListener("loadeddata", reveal, { once: true });
      }
    };
    const seek = () => {
      video.addEventListener("seeked", awaitFrame, { once: true });
      video.currentTime = startAt ?? 0;
    };

    if (!startAt) awaitFrame();
    else if (video.readyState >= 1) seek();
    else video.addEventListener("loadedmetadata", seek, { once: true });

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      if (request) video.cancelVideoFrameCallback?.(request);
      video.removeEventListener("loadedmetadata", seek);
      video.removeEventListener("seeked", awaitFrame);
      video.removeEventListener("loadeddata", reveal);
    };
  }, [begun, isVideo, painted, startAt]);

  return (
    <div ref={rootRef} className="cv-viewer__strip-media">
      {media.kind === "image" ? (
        <MediaImage
          media={media}
          alt={media.alt}
          priority
          fullRes={full}
          sizes={`${width}px`}
          className="cv-viewer__media"
        />
      ) : begun ? (
        <MediaVideo
          media={media}
          alt={media.alt}
          className="cv-viewer__media"
          viewerOwned
          loopMuted
          deferPlayback={!active}
        />
      ) : null}

      {painted ? null : still ? (
        <div ref={mountStill} className="cv-viewer__still" aria-hidden="true" />
      ) : media.kind === "video" ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          className="cv-viewer__still"
          src={media.poster.jpg}
          // The mode the clip's own poster and the canvas fetch it in, so all
          // three share one download.
          crossOrigin="anonymous"
          alt=""
          decoding="async"
          draggable={false}
        />
      ) : null}
    </div>
  );
}
