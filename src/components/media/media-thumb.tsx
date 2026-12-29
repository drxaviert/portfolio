"use client";

import { useState, type ReactNode } from "react";
import { focalStyle } from "@/lib/media-focal";
import type { Still } from "@/lib/thumb-phase";
import "./media-thumb.css";

/** The box's two widths: a grid tile (index-grid.css) and a phone's row. */
const SIZES = "(min-width: 1024px) 326px, 72px";

/**
 * The decorative still of an index entry: beside a row's text on a phone, over
 * it as a grid tile on a desktop. The link already names the piece, so it is
 * hidden from assistive technology; an image that fails leaves the plain
 * surface. A dense screen's tile draws the still's `large` file, and the small
 * one when that file is missing. `children` sit over the still (a tile's clip).
 */
export function MediaThumb({
  still,
  children,
}: {
  still: Still | "orb";
  children?: ReactNode;
}) {
  const [smallOnly, setSmallOnly] = useState(false);
  const large = still === "orb" || smallOnly ? undefined : still.large;

  return (
    <span
      className="media-thumb"
      aria-hidden="true"
      style={still === "orb" ? undefined : focalStyle(still.focal)}
    >
      {still === "orb" ? (
        <span className="media-thumb-orb" />
      ) : (
        // Already a small file: no optimiser request.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          srcSet={
            large
              ? `${still.url} ${still.width}w, ${large.url} ${large.width}w`
              : undefined
          }
          sizes={large ? SIZES : undefined}
          src={still.url}
          // The ref covers a failure from before hydration.
          ref={(image) => {
            if (large && image?.complete && image.naturalWidth === 0) {
              setSmallOnly(true);
            }
          }}
          onError={() => setSmallOnly(true)}
          width={still.width}
          height={still.height}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
        />
      )}
      {children}
    </span>
  );
}
