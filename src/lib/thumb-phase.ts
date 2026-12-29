import type { CoverImage, ThumbVideo } from "./media";
import type { MediaFocal, MediaThumb } from "./media-types";
import type { Phase } from "./theme";

/** One hover clip per site phase. */
export type ThumbVideoByPhase = Record<Phase, ThumbVideo>;

/**
 * The hover clip for the current phase. A study with a per-phase set picks its
 * phase; every other study keeps its single `thumbVideo` at every phase.
 */
export function pickThumbVideo(
  work: { thumbVideo?: ThumbVideo; thumbVideoByPhase?: ThumbVideoByPhase },
  phase: Phase,
): ThumbVideo | undefined {
  return work.thumbVideoByPhase?.[phase] ?? work.thumbVideo;
}

/** A still image with the size it was encoded at and the part a crop keeps. */
export type Still = MediaThumb & {
  focal?: MediaFocal;
  /** A grid tile shows it whole, as an object on the plain surface. */
  whole?: boolean;
};

/**
 * The still a study shows in a phone's index row. It is
 * the same piece the desktop hover plays (the thumb clip, else the thumb still,
 * else the cover), drawn from its small `thumb` file. A manifest without one
 * falls back to its poster or cover, which works but costs far more bytes
 * (docs/design-system/media.md, Thumbnails). Null for a drawn-scene cover.
 */
export function rowStill(
  work: {
    thumbVideo?: ThumbVideo;
    thumbVideoByPhase?: ThumbVideoByPhase;
    thumbImage?: CoverImage;
    coverImage?: CoverImage;
  },
  phase: Phase = "day",
): Still | null {
  const media =
    pickThumbVideo(work, phase) ?? work.thumbImage ?? work.coverImage;
  if (!media) return null;

  const { width, height } = media;
  return {
    ...(media.thumb ?? {
      url: "poster" in media ? media.poster : media.fallback,
      width,
      height,
    }),
    ...(media.focal ? { focal: media.focal } : {}),
  };
}
