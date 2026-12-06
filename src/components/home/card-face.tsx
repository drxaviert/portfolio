import { memo } from "react";
import type { HomeCover } from "@/lib/home-cover";
import { Cover } from "@/components/work/cover";
import { CardVideo } from "./card-video";
import "./card-face.css";

/**
 * A work card's content: the cover, cropped by `.fc-frame`, and the title.
 *
 * Server-rendered as real children of the card, so a slow load shows the cover
 * before hydration. The face is decorative (the link carries the study's name).
 * Only the main card (`main`) is inset with the caption strip and shows its
 * title; every other card is full-bleed with no title. The clip, strip and
 * title animate between the two (card-face.css).
 *
 * `copy` marks the plain stand-ins (edge-blur layers): a still, never a video.
 */
export const CardFace = memo(function CardFace({
  cover,
  title,
  main = false,
  copy = false,
}: {
  cover?: HomeCover;
  title: string;
  main?: boolean;
  copy?: boolean;
}) {
  return (
    <span className="fc-face" aria-hidden="true" data-main={main || undefined}>
      <span className="fc-frame" data-cover={cover?.kind ?? "neutral"}>
        {cover?.kind === "media" ? (
          <>
            <picture>
              {cover.avif ? (
                <source type="image/avif" srcSet={cover.avif} />
              ) : null}
              <img className="fc-media" src={cover.poster} alt="" />
            </picture>
            {main && !copy && cover.video ? (
              <CardVideo src={cover.video} poster={cover.poster} />
            ) : null}
          </>
        ) : cover?.kind === "scene" ? (
          <Cover scene={cover.scene} fit="cover" />
        ) : null}
      </span>
      <span className="fc-title">
        <span>{title.replaceAll(" |", " |")}</span>
      </span>
    </span>
  );
});
