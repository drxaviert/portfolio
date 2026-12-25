import { getMedia } from "@/lib/media";
import { MediaImage } from "./media-image";
import { MediaVideo } from "./media-video";
import { canDrift } from "./parallax";
import "./media.css";

/**
 * One manifest, drawn by kind. Server-side: `getMedia` reads and validates the
 * committed JSON, so a bad id fails the build instead of shipping a broken
 * frame. The video hands its manifest to a client child; the image is static.
 */
export function Media({
  id,
  alt,
  className = "",
  priority = false,
  sizes,
  controls = false,
  parallax = false,
}: {
  id: string;
  /** Overrides the manifest's alt text. An empty string marks it decorative. */
  alt?: string;
  className?: string;
  priority?: boolean;
  sizes?: string;
  /** A video draws the hover transport (scrubber, time, mute). */
  controls?: boolean;
  /** Drift inside the frame on scroll, unless the piece opts out (`canDrift`). */
  parallax?: boolean;
}) {
  const media = getMedia(id);
  const label = alt ?? media.alt;
  const drifts = parallax && canDrift(media);

  if (media.kind === "image") {
    return (
      <MediaImage
        media={media}
        alt={label}
        className={className}
        priority={priority}
        parallax={drifts}
        sizes={sizes}
      />
    );
  }

  return (
    <MediaVideo
      media={media}
      alt={label}
      className={className}
      controls={controls}
      parallax={drifts}
    />
  );
}
