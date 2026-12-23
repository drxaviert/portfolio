"use client";

import { useState, type ComponentPropsWithoutRef } from "react";
import "./media-tile.css";

/**
 * An `<img>` that leaves a flat tile, not the browser's broken-image icon, when
 * it fails (pf-h2p.60). Give its parent the `media-tile` class: the parent
 * paints the grey the case studies show behind unloaded media (media-tile.css).
 *
 * The failure is keyed to the src, so a new src starts clean and a later load
 * clears it. The ref covers an image that failed before hydration, whose error
 * event nothing was listening for; an image with no src yet, or a lazy one not
 * yet fetched, is not `complete` with a zero width and is left alone.
 */
export function FallbackImg({
  src,
  alt,
  ...rest
}: Omit<ComponentPropsWithoutRef<"img">, "src" | "onError" | "onLoad"> & {
  src?: string;
  alt: string;
}) {
  const [failedSrc, setFailedSrc] = useState<string>();

  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      {...rest}
      src={src}
      alt={alt}
      ref={(image) => {
        if (src && image?.complete && image.naturalWidth === 0) {
          setFailedSrc(src);
        }
      }}
      data-failed={src && failedSrc === src ? "" : undefined}
      onError={() => setFailedSrc(src)}
      onLoad={() => setFailedSrc(undefined)}
    />
  );
}
