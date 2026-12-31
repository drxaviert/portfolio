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
  /** Below this size a link has too little room (tight-links.ts). */
  minSize: number;
  /**
   * Whether such a link starts a new line instead. To compare by in the panel, not to
   * turn on as it is: the break needs measured text, so it comes too late for a
   * reader who already sees the page, and a late font can move it.
   */
  newLine: boolean;
};

export const LINK_SWELL: LinkSwellConfig = {
  size: 1.35,
  weight: 500,
  spread: 0.2,
  softness: 2.5,
  // About 150ms behind the wave, with no overshoot to shake the line.
  spring: { stiffness: 900, dampingRatio: 1 },
  underline: 0.8,
  minGap: 0.7,
  minSize: 1.15,
  newLine: false,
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
