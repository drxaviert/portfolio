import type { ThumbVideo } from "./media";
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
