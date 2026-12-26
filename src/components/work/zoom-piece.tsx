"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { MediaImage } from "@/components/media/media-image";
import { MediaVideo } from "@/components/media/media-video";
import type { ImageMedia, MediaManifest, VideoMedia } from "@/lib/media-types";

const CLASS = "wd-lightbox-media";

type Piece<Media> = {
  media: Media;
  alt: string;
  /** The current piece, not on its way across the screen. */
  active: boolean;
  /** A step in place is under way: nothing starts or changes until it is over. */
  still: boolean;
};

/**
 * One piece in the lightbox. Opened or stepped to, it is `active` from the
 * start. Beside the current one, waiting for a swipe, it is only a picture and
 * costs little: an image in the size it is drawn (as a rule the file the page
 * already has), a clip's poster. When it becomes the current one that picture
 * stays until the real thing can be shown, so nothing blanks on the way.
 *
 * In a step in place a clip shows its poster and plays once the step is over;
 * the one that leaves stops where it is, at once.
 */
export function ZoomPiece({ media, ...piece }: Piece<MediaManifest>) {
  return media.kind === "image" ? (
    <ZoomImage media={media} {...piece} />
  ) : (
    <ZoomClip media={media} {...piece} />
  );
}

/** What has begun stays mounted as it was. */
function useBegun(first: boolean, now: boolean) {
  const [begun, setBegun] = useState(first);
  if (now && !begun) setBegun(true);
  return begun;
}

/**
 * Two elements, not one with a new source: Chrome drops the old picture as soon
 * as the source changes, and shows the blur until the new file is in.
 */
function ZoomImage({ media, alt, active, still }: Piece<ImageMedia>) {
  const rootRef = useRef<HTMLDivElement>(null);
  const begun = useBegun(active, active && !still);
  const [full, setFull] = useState(active);

  useEffect(() => {
    if (!begun || full) return;
    const image = rootRef.current?.querySelector<HTMLImageElement>(
      ".wd-lightbox-late img",
    );
    if (!image) return;

    let cancelled = false;
    image.decode().then(
      () => {
        if (!cancelled) setFull(true);
      },
      // A file that never loads leaves the small one up.
      () => undefined,
    );
    return () => {
      cancelled = true;
    };
  }, [begun, full]);

  return (
    <div ref={rootRef}>
      {full ? null : (
        <MediaImage
          key="small"
          media={media}
          alt={alt}
          className={CLASS}
          sizes="92vw"
          priority
        />
      )}
      {begun ? (
        <MediaImage
          key="full"
          media={media}
          alt={full ? alt : ""}
          className={full ? CLASS : `${CLASS} wd-lightbox-late`}
          sizes="92vw"
          fullRes
          priority
        />
      ) : null}
    </div>
  );
}

function ZoomClip({ media, alt, active, still }: Piece<VideoMedia>) {
  const rootRef = useRef<HTMLDivElement>(null);
  const plays = active && !still;
  // Mounted from the start of a step, paused under its poster, so it loads
  // meanwhile and its transport bar comes in with it.
  const begun = useBegun(active, active);
  const [poster, setPoster] = useState(!plays);

  useEffect(() => {
    if (!begun || !poster) return;
    const video = rootRef.current?.querySelector("video");
    if (!video) return;

    const reveal = () => setPoster(false);
    video.addEventListener("playing", reveal, { once: true });
    return () => video.removeEventListener("playing", reveal);
  }, [begun, poster]);

  return (
    <div ref={rootRef}>
      {begun ? (
        <MediaVideo
          media={media}
          alt={alt}
          className={CLASS}
          loopMuted
          deferPlayback={!plays}
          corsMedia={false}
          controls={media.controls === true}
        />
      ) : (
        <div
          className={`media ${CLASS}`}
          style={
            {
              "--media-aspect": `${media.width} / ${media.height}`,
            } as CSSProperties
          }
        />
      )}
      {poster ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          className="wd-lightbox-poster"
          src={media.poster.jpg}
          alt=""
          decoding="async"
          draggable={false}
        />
      ) : null}
    </div>
  );
}
