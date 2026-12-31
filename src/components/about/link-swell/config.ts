import type { GlideSpring } from "@/components/home/glide-spring";

/**
 * Every number of the link swell (pf-3x9.192), in one place. Lengths are in em
 * of the paragraph, so they hold at any text size and page zoom.
 */
export type LinkSwellConfig = {
  /** Scale of a whole link once it is open; less where the line has no room. */
  size: number;
  /** Its weight then (wght), room or not: a full line costs size, not weight. */
  weight: number;
  /**
   * Its letter-spacing then (em of the open size), from the font's own setting with
   * its kerning. Large text is set tighter than text; and whatever spacing the line
   * was given to even its edge is let go of on the way.
   */
  tracking: number;
  /** Seconds the wave takes to cross a link whose far end is `REACH` away. */
  spread: number;
  /** Length of the wave's edge (em): how many letters are part-way at once. */
  softness: number;
  /** Each letter following the wave. */
  spring: GlideSpring;
  /** How open a link is, 0 to 1, when its underline has faded right out. */
  underline: number;
  /** A line out of room tightens its spaces, never below this share of one. */
  minGap: number;
};

export const LINK_SWELL: LinkSwellConfig = {
  size: 1.35,
  weight: 500,
  tracking: -0.02,
  spread: 0.2,
  softness: 2.5,
  // About 150ms behind the wave, with no overshoot to shake the line.
  spring: { stiffness: 900, dampingRatio: 1 },
  underline: 0.8,
  minGap: 0.7,
};

/** The far end `spread` is timed for (em): a typical link, entered mid-word. */
export const REACH = 6;

/**
 * Weights are drawn in steps this wide. Each distinct weight is its own glyph
 * raster, so a continuous value would never hit the browser's glyph cache.
 */
export const WEIGHT_STEP = 20;

/** Where the effect runs at all; elsewhere links only change colour. */
export const LINK_SWELL_QUERY =
  "(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) and (forced-colors: none)";
