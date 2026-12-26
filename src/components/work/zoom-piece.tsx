"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { MediaImage } from "@/components/media/media-image";
import { MediaVideo } from "@/components/media/media-video";
import type { ImageMedia, MediaManifest, VideoMedia } from "@/lib/media-types";

const CLASS = "wd-lightbox-media";

type Piece<Media> = {
  media: Media;
  alt: string;
  /** The current piece, at rest: the full image, the clip playing. */
  active: boolean;
};

/**
 * One piece in the lightbox. Opened or stepped to, it is `active` from the
 * start. Beside the current one, waiting for a swipe, it is only a picture and
 * costs little: an image in the size it is drawn (as a rule the file the page
 * already has), a clip's poster. When it becomes the current one that picture
 * stays until the real thing can be shown, so nothing blanks on the way.
 */
export function ZoomPiece({ media, alt, active }: Piece<MediaManifest>) {
  return media.kind === "image" ? (
    <ZoomImage media={media} alt={alt} active={active} />
  ) : (
    <ZoomClip media={media} alt={alt} active={active} />
  );
}

/** What has been active stays mounted as it was. */
function useBegun(active: boolean) {
  const [begun, setBegun] = useState(active);
  if (active && !begun) setBegun(true);
  return begun;
}

/**
 * Two elements, not one with a new source: Chrome drops the old picture as soon
 * as the source changes, and shows the blur until the new file is in.
 */
function ZoomImage({ media, alt, active }: Piece<ImageMedia>) {
  const rootRef = useRef<HTMLDivElement>(null);
  const begun = useBegun(active);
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

function ZoomClip({ media, alt, active }: Piece<VideoMedia>) {
  const rootRef = useRef<HTMLDivElement>(null);
  const begun = useBegun(active);
  const [poster, setPoster] = useState(!active);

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
          deferPlayback={!active}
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
