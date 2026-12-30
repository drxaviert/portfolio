"use client";

import { type ReactNode, useState } from "react";
import { mq } from "@/lib/breakpoints";
import { focalStyle } from "@/lib/media-focal";
import type { ThumbFile } from "@/lib/media-types";
import type { Still } from "@/lib/thumb-phase";
import "./media-thumb.css";

/**
 * The decorative still of an index entry: beside a row's text on a phone, over
 * it as a grid tile on a desktop. The link already names the piece, so it is
 * hidden from assistive technology; an image that fails leaves the plain
 * surface. From 1024 the box is a tile, which draws the `large` or the `wide`
 * file at `tileSizes`; one that is missing falls back to the next smaller.
 * `children` sit over the still (a tile's clip).
 */
export function MediaThumb({
  still,
  tileSizes,
  children,
}: {
  still: Still | "orb";
  tileSizes?: string;
  children?: ReactNode;
}) {
  const [failed, setFailed] = useState<readonly string[]>([]);
  const files =
    still === "orb" || !tileSizes
      ? []
      : [still.large, still.wide].filter(
          (file): file is ThumbFile =>
            file !== undefined && !failed.includes(file.url),
        );
  const drop = (image: HTMLImageElement) => {
    const file = files.find(({ url }) => image.currentSrc.endsWith(url));
    if (file) setFailed([...failed, file.url]);
  };

  return (
    <span
      className="media-thumb"
      aria-hidden="true"
      data-whole={still !== "orb" && still.whole ? "" : undefined}
      style={still === "orb" ? undefined : focalStyle(still.focal)}
    >
      {/* The picture and what plays over it, one box: they scale as one. */}
      <span className="media-thumb-picture">
        {still === "orb" ? (
          <span className="media-thumb-orb" />
        ) : (
          <picture>
            {files.length > 0 ? (
              <source
                media={mq.lg}
                srcSet={files
                  .map(({ url, width }) => `${url} ${width}w`)
                  .join(", ")}
                sizes={tileSizes}
              />
            ) : null}
            {/* Already a small file: no optimiser request. */}
            <img
              src={still.url}
              // The ref covers a failure from before hydration.
              ref={(image) => {
                if (image?.complete && image.naturalWidth === 0) drop(image);
              }}
              onError={(event) => drop(event.currentTarget)}
              width={still.width}
              height={still.height}
              alt=""
              loading="lazy"
              decoding="async"
              draggable={false}
            />
          </picture>
        )}
        {children}
      </span>
      {/* The hairline, in two halves: a tile moves them apart (index-grid.css). */}
      <span className="media-thumb-edge" />
      <span className="media-thumb-edge" />
    </span>
  );
}
